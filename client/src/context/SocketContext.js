import { createContext } from 'react';

/**
 * Connexion Socket.io de la session (US07, US08). Valeur fournie par <SocketProvider> :
 * l'instance `socket` quand l'utilisateur est connecté, sinon null.
 * À lire avec useSocketEvent() / useTicketRoom() (hooks/useSocket.js).
 */
export const SocketContext = createContext(null);
