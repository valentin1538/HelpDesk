import { useContext, useEffect, useRef } from 'react';
import { SocketContext } from '../context/SocketContext.js';

/** Instance Socket.io de la session (null tant qu'elle n'est pas connectée). */
export function useSocket() {
  return useContext(SocketContext);
}

/**
 * Écoute un événement serveur tant que le composant est monté.
 * Le gestionnaire le plus récent est toujours appelé, sans se réabonner à chaque rendu.
 */
export function useSocketEvent(event, handler) {
  const socket = useSocket();
  const handlerRef = useRef(handler);
  useEffect(() => {
    handlerRef.current = handler;
  });

  useEffect(() => {
    if (!socket) return undefined;
    const listener = (payload) => handlerRef.current(payload);
    socket.on(event, listener);
    return () => socket.off(event, listener);
  }, [socket, event]);
}

/**
 * US07 — Rejoint le fil temps réel d'un ticket (room ticket:<id>, droits vérifiés par le serveur).
 * Rejoint à nouveau après chaque reconnexion : le serveur oublie les rooms d'un socket coupé.
 * `onResync` est appelé après une reconnexion pour rattraper les événements manqués.
 */
export function useTicketRoom(ticketId, onResync) {
  const socket = useSocket();
  const resyncRef = useRef(onResync);
  useEffect(() => {
    resyncRef.current = onResync;
  });

  useEffect(() => {
    if (!socket || !ticketId) return undefined;
    let firstJoin = true;
    const join = () => {
      socket.emit('ticket:join', ticketId, () => {});
      if (!firstJoin) resyncRef.current?.();
      firstJoin = false;
    };
    join();
    socket.on('connect', join);
    return () => {
      socket.off('connect', join);
      socket.emit('ticket:leave', ticketId);
    };
  }, [socket, ticketId]);
}
