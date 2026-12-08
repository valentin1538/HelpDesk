import { useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import { TOKEN_KEY } from '../api/http.js';
import { useAuth } from '../hooks/useAuth.js';
import { SocketContext } from './SocketContext.js';

/**
 * Ouvre la connexion temps réel une fois la session établie et la ferme à la déconnexion.
 * Le JWT est envoyé au handshake (`auth.token`) : le serveur refuse toute connexion anonyme.
 * En développement, Vite relaie /socket.io vers l'API (vite.config.js) : même origine, pas de CORS.
 * Socket.io se reconnecte seul après une coupure ; les pages rejoignent alors à nouveau leurs rooms.
 */
export default function SocketProvider({ children }) {
  const { user } = useAuth();
  const userId = user?._id;
  const [socket, setSocket] = useState(null);

  useEffect(() => {
    if (!userId) return undefined;
    const connection = io({ auth: (send) => send({ token: localStorage.getItem(TOKEN_KEY) }) });
    // Mise à jour de l'état dans un callback (et non dans le corps de l'effet) : règle react-hooks
    connection.on('connect', () => setSocket(connection));
    return () => {
      connection.disconnect();
      setSocket(null);
    };
  }, [userId]);

  return <SocketContext.Provider value={socket}>{children}</SocketContext.Provider>;
}
