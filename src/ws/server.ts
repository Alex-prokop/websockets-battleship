import type { Server as HttpServer } from 'http';
import { WebSocketServer, type WebSocket } from 'ws';

interface WsServers {
  httpServer: HttpServer;
  wss: WebSocketServer;
}

export function createWsServer(port: number): WebSocketServer {
  const wss = new WebSocketServer({ port });

  let nextClientId = 1;

  wss.on('connection', (socket: WebSocket) => {
    const clientId = nextClientId++;
    console.log(`[WS] Client #${clientId} connected`);

    socket.on('message', (data: Buffer | string) => {
      const raw = typeof data === 'string' ? data : data.toString('utf8');
      console.log(`[WS] [IN] from #${clientId}: ${raw}`);

      let response: unknown;

      try {
        const parsed = JSON.parse(raw);

        //!! позже будет нормальный роутер по type
        const type = typeof parsed === 'object' && parsed !== null ? (parsed as any).type : null;

        response = {
          type: 'echo',
          data: {
            receivedType: type,
            raw,
          },
          id: 0,
        };
      } catch (err) {
        console.error(`[WS] Failed to parse message from #${clientId}:`, err);

        response = {
          type: 'error',
          data: {
            message: 'Invalid JSON',
          },
          id: 0,
        };
      }

      const payload = JSON.stringify(response);
      socket.send(payload);
      console.log(`[WS] [OUT] to #${clientId}: ${payload}`);
    });

    socket.on('close', (code, reason) => {
      console.log(
        `[WS] Client #${clientId} disconnected (code=${code}, reason=${reason.toString() || 'none'})`,
      );
    });

    socket.on('error', (error) => {
      console.error(`[WS] Error on client #${clientId}:`, error);
    });
  });

  wss.on('listening', () => {
    console.log(`[WS] WebSocket server is listening on ws://localhost:${port}`);
  });

  wss.on('error', (error) => {
    console.error('[WS] WebSocket server error:', error);
  });

  return wss;
}

export function setupGracefulShutdown(servers: WsServers): void {
  const { httpServer, wss } = servers;

  const shutdown = (signal: string) => {
    console.log(`\n[SHUTDOWN] Received ${signal}, closing servers...`);

    wss.clients.forEach((client) => {
      try {
        client.close();
      } catch (err) {
        console.error('[SHUTDOWN] Error closing WS client:', err);
      }
    });

    wss.close((err) => {
      if (err) {
        console.error('[SHUTDOWN] Error closing WebSocket server:', err);
      } else {
        console.log('[SHUTDOWN] WebSocket server closed');
      }
    });

    httpServer.close((err) => {
      if (err) {
        console.error('[SHUTDOWN] Error closing HTTP server:', err);
        process.exit(1);
      } else {
        console.log('[SHUTDOWN] HTTP server closed');
        process.exit(0);
      }
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}
