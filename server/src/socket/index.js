import { Server } from 'socket.io';
import { env } from '../config/env.js';
import { User } from '../models/index.js';
import { findTicketForUser, isStaff } from '../services/ticketAccess.js';
import { verifyToken } from '../utils/jwt.js';
import { rooms } from './rooms.js';

let io;

const OBJECT_ID = /^[a-f\d]{24}$/i;

/**
 * Charge l'utilisateur d'un JWT : mêmes règles que le middleware REST `authenticate`
 * (token valide, compte existant et actif — RG8).
 */
async function userFromToken(token) {
  if (typeof token !== 'string' || !token) return { error: 'Authentification requise' };
  let payload;
  try {
    payload = verifyToken(token);
  } catch (err) {
    return { error: err.name === 'TokenExpiredError' ? 'Session expirée' : 'Token invalide' };
  }
  const user = await User.findById(payload.sub).select('+passwordChangedAt');
  if (!user || !user.isActive) return { error: 'Compte introuvable ou désactivé' };
  if (user.passwordChangedAt && payload.iat < Math.floor(user.passwordChangedAt / 1000)) {
    return { error: 'Session expirée' }; // mot de passe réinitialisé depuis
  }
  return { user, expiresAt: payload.exp * 1000 };
}

/**
 * Socket.io partage le serveur HTTP de l'API (même port).
 *
 * Authentification au handshake : le client envoie son JWT dans `auth.token` ; sans token valide,
 * la connexion est refusée (événement `connect_error` côté client).
 *
 * Rooms :
 *  - user:<id>          rejointe automatiquement — notifications personnelles, « Mes tickets »
 *  - staff              rejointe automatiquement par le support — nouveaux tickets, file
 *  - ticket:<id>        rejointe à l'ouverture d'un ticket (`ticket:join`), droits vérifiés (RG1)
 *  - ticket:<id>:staff  idem pour le support uniquement — notes internes (RG6)
 *
 * Le client n'émet que `ticket:join` / `ticket:leave` / `ticket:typing` : toute écriture passe par
 * l'API REST, qui valide puis diffuse (cf. emitters.js). `ticket:typing` (US16) n'écrit rien : c'est
 * un signal éphémère, relayé sans être enregistré.
 */
/** US16 — intervalle minimal entre deux signaux « en train d'écrire » relayés. */
const TYPING_INTERVAL = 1000;

export function initSocket(httpServer) {
  io = new Server(httpServer, { cors: { origin: env.clientUrl } });

  io.use(async (socket, next) => {
    try {
      const { user, expiresAt, error } = await userFromToken(socket.handshake.auth?.token);
      if (error) return next(new Error(error));
      socket.data.user = user;
      socket.data.expiresAt = expiresAt;
      return next();
    } catch (err) {
      return next(err);
    }
  });

  io.on('connection', (socket) => {
    const { user, expiresAt } = socket.data;
    const writable = new Set(); // US16 — tickets rejoints sur lesquels ce socket peut écrire
    const lastTyping = new Map(); // US16 — dernier signal relayé, par ticket
    socket.join(rooms.user(user._id));
    if (isStaff(user)) socket.join(rooms.staff);

    // Le JWT a une durée de vie : la connexion ne doit pas lui survivre.
    const expiry = setTimeout(() => socket.disconnect(true), Math.max(0, expiresAt - Date.now()));
    expiry.unref();

    // US07 — rejoindre le fil temps réel d'un ticket, après contrôle d'accès (RG1)
    socket.on('ticket:join', async (ticketId, ack = () => {}) => {
      if (typeof ack !== 'function') return;
      if (typeof ticketId !== 'string' || !OBJECT_ID.test(ticketId)) {
        return ack({ ok: false, error: 'INVALID_ID' });
      }
      try {
        // compte rechargé : un rôle changé ou un compte désactivé depuis la connexion est pris en compte
        const current = await User.findById(user._id);
        if (!current?.isActive) {
          ack({ ok: false, error: 'UNAUTHORIZED' });
          return socket.disconnect(true);
        }
        await findTicketForUser(ticketId, current, { readOnly: true }); // US22 : rattachés compris
        // US16 — seuls ceux qui peuvent écrire sur le ticket signalent qu'ils écrivent (pas les
        // rattachés en lecture seule, RG10)
        const canWrite = await findTicketForUser(ticketId, current).then(
          () => true,
          () => false,
        );
        if (canWrite) writable.add(ticketId);
        socket.join(rooms.ticket(ticketId));
        if (isStaff(current)) socket.join(rooms.ticketStaff(ticketId));
        return ack({ ok: true });
      } catch {
        return ack({ ok: false, error: 'NOT_FOUND' }); // ticket absent ou d'un autre utilisateur
      }
    });

    socket.on('ticket:leave', (ticketId) => {
      if (typeof ticketId !== 'string' || !OBJECT_ID.test(ticketId)) return;
      writable.delete(ticketId);
      socket.leave(rooms.ticket(ticketId));
      socket.leave(rooms.ticketStaff(ticketId));
    });

    // US16 — « en train d'écrire… » : relayé aux autres participants du ticket, jamais à l'émetteur.
    //  - uniquement sur un ticket rejoint avec droit d'écriture (writable)
    //  - note interne (support) : relayé au support seulement (RG6 : le demandeur ne sait rien d'elle)
    //  - au plus un relais par seconde et par ticket (un client bavard ne sature pas la room)
    //  - le client efface l'indicateur après quelques secondes sans nouveau signal
    socket.on('ticket:typing', (payload) => {
      const { ticketId, typing = true, internal = false } = payload ?? {};
      if (typeof ticketId !== 'string' || !writable.has(ticketId)) return;
      const now = Date.now();
      if (typing && now - (lastTyping.get(ticketId) ?? 0) < TYPING_INTERVAL) return;
      lastTyping.set(ticketId, typing ? now : 0);
      const staffOnly = internal === true && isStaff(user);
      socket
        .to(staffOnly ? rooms.ticketStaff(ticketId) : rooms.ticket(ticketId))
        .emit('ticket:typing', {
          ticketId,
          user: { _id: String(user._id), firstName: user.firstName, lastName: user.lastName },
          typing: typing === true,
          internal: staffOnly,
        });
    });

    socket.on('disconnect', () => clearTimeout(expiry));
  });

  return io;
}

/** Instance courante, ou null hors serveur (seed, scripts) : les émissions deviennent alors sans effet. */
export function getIO() {
  return io ?? null;
}

/**
 * Coupe les connexions d'un utilisateur (compte désactivé, rôle modifié — US14) :
 * à la reconnexion, le handshake recharge le compte et ses rooms.
 */
export function disconnectUser(userId) {
  io?.in(rooms.user(userId)).disconnectSockets(true);
}
