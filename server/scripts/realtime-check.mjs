/**
 * Contrôle de bout en bout du temps réel (US07, US08) — complète la collection Postman,
 * qui ne sait pas tester Socket.io.
 *
 * Prérequis : une API démarrée sur une base de démonstration fraîche (seed --reset).
 *   npm run test:realtime                          → http://localhost:5000
 *   API_URL=http://localhost:5001 npm run test:realtime
 *
 * Vérifie : handshake JWT, rooms et droits (RG1), notes internes réservées au support (RG6),
 * diffusion de ticket:created / ticket:changed / ticket:updated / comment:created.
 */
import { io } from 'socket.io-client';
import { DEMO_PASSWORD } from '../seed/data.js';

const API = process.env.API_URL ?? 'http://localhost:5000';
let fails = 0;
const check = (ok, label) => {
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${label}`);
  if (!ok) fails++;
};
const api = async (method, path, token, body) => {
  const r = await fetch(API + '/api' + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: body && JSON.stringify(body),
  });
  return { status: r.status, data: await r.json().catch(() => null) };
};
const login = async (email) =>
  (await api('POST', '/auth/login', null, { email, password: DEMO_PASSWORD })).data.token;
const connect = (token) =>
  new Promise((res, rej) => {
    const s = io(API, { auth: { token }, transports: ['websocket'], reconnection: false });
    s.on('connect', () => res(s));
    s.on('connect_error', rej);
  });
const recorder = (s, events) => {
  const got = Object.fromEntries(events.map((e) => [e, []]));
  events.forEach((e) => s.on(e, (p) => got[e].push(p)));
  return got;
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const join = (s, id) => new Promise((r) => s.emit('ticket:join', id, r));

// Handshake
await connect(undefined).then(
  () => check(false, 'connexion sans token refusée'),
  (e) => check(e.message === 'Authentification requise', 'connexion sans token refusée'),
);
await connect('abc').then(
  () => check(false, 'token invalide refusé'),
  (e) => check(e.message === 'Token invalide', 'token invalide refusé'),
);

const [tAdmin, tKarim, tSophie, tPierre] = await Promise.all(
  ['nathalie', 'karim', 'sophie', 'pierre'].map((n) => login(`${n}@helpdesk.test`)),
);
const [sAdmin, sKarim, sSophie, sPierre] = await Promise.all(
  [tAdmin, tKarim, tSophie, tPierre].map(connect),
);
const ev = [
  'ticket:created',
  'ticket:changed',
  'ticket:updated',
  'comment:created',
  'notification:new',
  'notification:read',
];
const gA = recorder(sAdmin, ev),
  gK = recorder(sKarim, ev),
  gS = recorder(sSophie, ev),
  gP = recorder(sPierre, ev);

// US08 — création par Sophie
const {
  data: { ticket },
} = await api('POST', '/tickets', tSophie, {
  title: 'Imprimante RDC hors ligne',
  description: 'Plus rien ne sort depuis ce matin au rez-de-chaussée.',
  category: 'hardware',
  priority: 'high',
});
await wait(300);
check(
  gK['ticket:created'].length === 1 && gA['ticket:created'].length === 1,
  'ticket:created reçu par le support (tech + admin)',
);
check(
  gS['ticket:created'].length === 0 && gP['ticket:created'].length === 0,
  'ticket:created non reçu par les collaborateurs',
);
const created = gK['ticket:created'][0]?.ticket;
check(
  created?.reference === ticket.reference &&
    created.description === undefined &&
    created.history === undefined,
  'résumé : référence présente, sans description ni historique',
);
check(
  gS['ticket:changed'].length === 1 && gP['ticket:changed'].length === 0,
  'ticket:changed reçu par le demandeur seulement (pas par un autre collaborateur)',
);

// US15 — notification persistée et poussée au support, pas au demandeur
check(
  gK['notification:new'].some(
    (p) => p.notification.type === 'ticket_created' && p.notification.ticket === ticket._id,
  ) && gA['notification:new'].length === 1,
  'notification:new « ticket_created » pour chaque membre du support',
);
check(gS['notification:new'].length === 0, 'le demandeur ne se notifie pas lui-même');

// Rooms ticket — droits
check((await join(sSophie, ticket._id)).ok === true, 'demandeur rejoint la room de son ticket');
check((await join(sKarim, ticket._id)).ok === true, 'technicien rejoint la room');
check((await join(sPierre, ticket._id)).error === 'NOT_FOUND', 'autre collaborateur refusé (RG1)');
check((await join(sPierre, 'pas-un-id')).error === 'INVALID_ID', 'identifiant invalide refusé');

// US07 — changement de statut
await api('PATCH', `/tickets/${ticket._id}/status`, tKarim, { status: 'in_progress' });
await wait(300);
const upd = gS['ticket:updated'][0];
check(
  upd?.ticket.status === 'in_progress' &&
    upd.ticket.assignedTo?._id &&
    upd.people[upd.ticket.assignedTo._id],
  'ticket:updated chez le demandeur (statut + assigné + annuaire)',
);
check(
  gP['ticket:updated'].length === 0 && gA['ticket:updated'].length === 0,
  'ticket:updated non reçu hors room',
);
check(gA['ticket:changed'].length === 2, 'admin (file) prévenu du changement');

check(
  gS['notification:new'].some((p) => p.notification.type === 'status_changed'),
  'notification:new « status_changed » pour le demandeur',
);

// Commentaires
await api('POST', `/tickets/${ticket._id}/comments`, tKarim, {
  content: 'Je passe voir dans 10 minutes.',
});
await api('POST', `/tickets/${ticket._id}/comments`, tKarim, {
  content: 'Toner probablement vide.',
  isInternal: true,
});
await wait(300);
check(
  gS['comment:created'].length === 1 && gS['comment:created'][0].comment.isInternal === false,
  'demandeur reçoit le message public, jamais la note interne (RG6)',
);
check(gK['comment:created'].length === 2, 'support reçoit message public + note interne');
check(gP['comment:created'].length === 0, 'autre collaborateur ne reçoit rien');

// US16 — « en train d'écrire… »
const typing = ['ticket:typing'];
const [tyS, tyK, tyP] = [sSophie, sKarim, sPierre].map((s) => recorder(s, typing));
sKarim.emit('ticket:typing', { ticketId: ticket._id, typing: true });
await wait(300);
check(
  tyS['ticket:typing'][0]?.user.firstName === 'Karim' &&
    tyS['ticket:typing'][0].typing === true &&
    tyK['ticket:typing'].length === 0,
  'US16 : « en train d’écrire » relayé au demandeur, pas à l’émetteur',
);
check(tyP['ticket:typing'].length === 0, 'US16 : rien pour un collaborateur hors du ticket');
sKarim.emit('ticket:typing', { ticketId: ticket._id, typing: true });
await wait(300);
check(tyS['ticket:typing'].length === 1, 'US16 : un signal par seconde au plus');
await wait(800);
sKarim.emit('ticket:typing', { ticketId: ticket._id, typing: true, internal: true });
await wait(300);
check(
  tyS['ticket:typing'].length === 1,
  'US16 : note interne en cours d’écriture jamais signalée au demandeur (RG6)',
);
sPierre.emit('ticket:typing', { ticketId: ticket._id, typing: true });
await wait(300);
check(tyS['ticket:typing'].length === 1, 'US16 : ticket non rejoint → signal ignoré');
sSophie.emit('ticket:typing', { ticketId: ticket._id, typing: false });
await wait(300);
check(tyK['ticket:typing'].at(-1)?.typing === false, 'US16 : fin de frappe relayée');

const sophieNotifs = gS['notification:new'].map((p) => p.notification);
check(
  sophieNotifs.filter((n) => n.type === 'new_comment').length === 1 &&
    !sophieNotifs.some((n) => n.message.includes('note interne')),
  'notification « new_comment » pour le message public uniquement (RG6)',
);
check(gP['notification:new'].length === 0, 'aucune notification pour un tiers');

// Synchronisation du badge entre onglets
const sSophie2 = await connect(tSophie);
const gS2 = recorder(sSophie2, ['notification:read']);
await api('PATCH', '/notifications/read-all', tSophie);
await wait(300);
check(
  gS2['notification:read'][0]?.unreadCount === 0 &&
    gS['notification:read'][0]?.notificationId === null,
  'notification:read reçu par tous les onglets du destinataire',
);
sSophie2.close();

// Leave
sSophie.emit('ticket:leave', ticket._id);
await wait(100);
await api('PATCH', `/tickets/${ticket._id}/priority`, tKarim, { priority: 'critical' });
await wait(300);
check(
  gS['ticket:updated'].length === 1 && gK['ticket:updated'].length === 2,
  'après ticket:leave, plus de ticket:updated (le support continue de les recevoir)',
);

// US22 — incident de masse
const tJulie = await login('julie@helpdesk.test');
const sJulie = await connect(tJulie);
const incidentEvents = ['incident:detected', 'incident:declared', 'incident:ended'];
const [iA, iK, iS, iP, iJ] = [sAdmin, sKarim, sSophie, sPierre, sJulie].map((s) =>
  recorder(s, incidentEvents),
);
const pierreChanged = gP['ticket:changed'].length;
await api('POST', `/tickets/${ticket._id}/impacted`, tPierre);
await wait(300);
check(
  gP['ticket:changed'].length === pierreChanged + 1,
  'rattaché : ticket:changed reçu (« Mes tickets » à jour)',
);
check(iK['incident:detected'].length === 0, '2 signalements : sous le seuil, pas d’alerte');
await api('POST', `/tickets/${ticket._id}/impacted`, tJulie);
await wait(300);
check(
  iK['incident:detected'].length === 1 &&
    iA['incident:detected'].length === 1 &&
    iS['incident:detected'].length === 0 &&
    iJ['incident:detected'].length === 0,
  'seuil atteint : incident:detected au support seulement',
);
check(
  (await join(sPierre, ticket._id)).ok === true,
  'rattaché : rejoint la room du ticket (lecture seule)',
);
const typingBefore = tyS['ticket:typing'].length;
sPierre.emit('ticket:typing', { ticketId: ticket._id, typing: true });
await wait(300);
check(
  tyS['ticket:typing'].length === typingBefore,
  'US16 : rattaché en lecture seule → signal ignoré (RG10)',
);
await api('POST', `/tickets/${ticket._id}/incident`, tKarim, { message: 'Imprimante en panne' });
await wait(300);
const declared = iJ['incident:declared'][0]?.incident;
check(
  [iA, iK, iS, iP, iJ].every((g) => g['incident:declared'].length === 1),
  'incident:declared reçu par tous les connectés (bandeau)',
);
check(
  declared?.ticketId === ticket._id && declared.createdBy === undefined && declared.reports === 3,
  'annonce : ticket, 3 signalements, aucune donnée personnelle',
);
const pierreNotifs = gP['notification:new'].length;
await api('PATCH', `/tickets/${ticket._id}/status`, tKarim, { status: 'in_progress' });
await api('PATCH', `/tickets/${ticket._id}/status`, tKarim, {
  status: 'resolved',
  resolution: 'Accès rétabli : routeur redémarré par l’opérateur.',
});
await wait(300);
check(
  [iA, iK, iS, iP, iJ].every((g) => g['incident:ended'].length === 1),
  'résolution : incident:ended reçu par tous (bandeau retiré)',
);
check(
  gP['notification:new'].slice(pierreNotifs).some((p) => p.notification.type === 'status_changed'),
  'rattaché : notifié de la résolution',
);
sJulie.close();

// US14 — un compte désactivé perd immédiatement sa connexion temps réel
const pierreId = (await api('GET', '/users?q=pierre@helpdesk.test', tAdmin)).data.users[0]._id;
const kicked = new Promise((resolve) => sPierre.once('disconnect', resolve));
await api('PATCH', `/users/${pierreId}`, tAdmin, { isActive: false });
check(
  (await Promise.race([kicked.then(() => true), wait(1000).then(() => false)])) === true,
  'compte désactivé : connexion temps réel coupée (US14)',
);
await connect(tPierre).then(
  () => check(false, 'compte désactivé : reconnexion refusée'),
  (e) =>
    check(
      e.message === 'Compte introuvable ou désactivé',
      'compte désactivé : reconnexion refusée',
    ),
);
await api('PATCH', `/users/${pierreId}`, tAdmin, { isActive: true });

[sAdmin, sKarim, sSophie, sPierre].forEach((s) => s.close());
console.log(fails ? `${fails} ÉCHEC(S)` : 'Tous les contrôles passent');
process.exit(fails ? 1 : 0);
