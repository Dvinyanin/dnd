import { useEffect, useState } from 'react';
import { socket } from './socket.ts';

export function App() {
  const [connectedCount, setConnectedCount] = useState<number | null>(null);

  useEffect(() => {
    const handleDisconnect = () => setConnectedCount(null);

    socket.on('presence', setConnectedCount);
    socket.on('disconnect', handleDisconnect);
    socket.connect();

    return () => {
      socket.off('presence', setConnectedCount);
      socket.off('disconnect', handleDisconnect);
      socket.disconnect();
    };
  }, []);

  return (
    <main>
      <h1>D&D</h1>
      <p>
        {connectedCount === null
          ? 'Нет связи с сервером'
          : `Подключено: ${connectedCount}`}
      </p>
    </main>
  );
}
