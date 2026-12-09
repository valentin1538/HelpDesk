import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from './useAuth.js';
import { useSocket, useSocketEvent } from './useSocket.js';

/** Signal renvoyé au plus toutes les 1,5 s pendant la frappe (le serveur en relaie un par seconde). */
const SEND_INTERVAL = 1500;
/** Sans nouveau signal pendant ce délai, la personne n'est plus affichée comme « en train d'écrire ». */
const DISPLAY_TIMEOUT = 4000;

/**
 * US16 — « en train d'écrire… » sur un ticket (room rejointe par useTicketRoom).
 * Renvoie :
 *  - typers : [{ _id, firstName, lastName, internal }] — les autres participants qui écrivent
 *  - notifyTyping(internal) : à appeler à chaque frappe (limité à un envoi toutes les 1,5 s)
 *  - stopTyping() : à l'envoi du message ou quand le champ est vidé
 */
export function useTyping(ticketId) {
  const socket = useSocket();
  const { user } = useAuth();
  const [typers, setTypers] = useState({}); // userId → { ..., until }
  const lastSent = useRef(0);
  const timers = useRef({});

  const remove = useCallback((userId) => {
    clearTimeout(timers.current[userId]);
    delete timers.current[userId];
    setTypers((current) => {
      if (!current[userId]) return current;
      const next = { ...current };
      delete next[userId];
      return next;
    });
  }, []);

  useSocketEvent('ticket:typing', (payload) => {
    if (payload.ticketId !== ticketId || payload.user._id === user._id) return; // ses autres onglets
    if (!payload.typing) return remove(payload.user._id);
    clearTimeout(timers.current[payload.user._id]);
    timers.current[payload.user._id] = setTimeout(() => remove(payload.user._id), DISPLAY_TIMEOUT);
    setTypers((current) => ({
      ...current,
      [payload.user._id]: { ...payload.user, internal: payload.internal },
    }));
  });

  // Un message publié efface aussitôt l'indicateur de son auteur
  useSocketEvent('comment:created', ({ comment }) => {
    if (comment.ticket === ticketId) remove(comment.author?._id ?? comment.author);
  });

  const notifyTyping = useCallback(
    (internal = false) => {
      const now = Date.now();
      if (!socket || now - lastSent.current < SEND_INTERVAL) return;
      lastSent.current = now;
      socket.emit('ticket:typing', { ticketId, typing: true, internal });
    },
    [socket, ticketId],
  );

  const stopTyping = useCallback(() => {
    if (!socket || !lastSent.current) return;
    lastSent.current = 0;
    socket.emit('ticket:typing', { ticketId, typing: false });
  }, [socket, ticketId]);

  // Départ de la page : les autres ne doivent pas voir un indicateur fantôme
  useEffect(() => {
    const pending = timers.current;
    return () => {
      stopTyping();
      Object.values(pending).forEach(clearTimeout);
    };
  }, [stopTyping]);

  return { typers: Object.values(typers), notifyTyping, stopTyping };
}

/** « Karim écrit… », « Karim et Sophie écrivent… », « Karim écrit une note interne… » */
export function typingLabel(typers) {
  if (typers.length === 0) return '';
  if (typers.length === 1) {
    const [t] = typers;
    return `${t.firstName} écrit${t.internal ? ' une note interne' : ''}…`;
  }
  const names = typers.map((t) => t.firstName);
  return `${names.slice(0, -1).join(', ')} et ${names.at(-1)} écrivent…`;
}
