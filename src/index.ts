import { createHttpServer } from './http_server/index.js';
import { createWsServer, setupGracefulShutdown } from './ws/server.js';

const HTTP_PORT = Number(process.env.HTTP_PORT ?? 8181);
const WS_PORT = Number(process.env.WS_PORT ?? 3000);

const httpServer = createHttpServer();

httpServer.listen(HTTP_PORT, () => {
  console.log(`HTTP server is listening on http://localhost:${HTTP_PORT}`);

  const wss = createWsServer(WS_PORT);

  console.log('--- Server parameters ---');
  console.log(`HTTP:      http://localhost:${HTTP_PORT}`);
  console.log(`WebSocket: ws://localhost:${WS_PORT}`);
  console.log('-------------------------');

  setupGracefulShutdown({ httpServer, wss });
});
