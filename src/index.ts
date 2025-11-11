import { createHttpServer } from './http_server/index.js';

const HTTP_PORT = Number(process.env.HTTP_PORT ?? 8181);

const httpServer = createHttpServer();

httpServer.listen(HTTP_PORT, () => {
  console.log(`HTTP server is listening on http://localhost:${HTTP_PORT}`);

  console.log('WebSocket server: ws://localhost:3000 (not started yet)');
});
