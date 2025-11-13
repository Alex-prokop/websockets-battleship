import type { Server as HttpServer } from 'http';
import { WebSocketServer, WebSocket } from 'ws';
import { routeMessage } from './router.js';
import type { ClientContext, IncomingWsMessage, OutgoingEnvelope } from './types.js';

interface WsServers {
  httpServer: HttpServer;
  wss: WebSocketServer;
}

interface RawWsMessage {
  type?: unknown;
  id?: unknown;
  data?: unknown;
}

export function createWsServer(port: number): WebSocketServer {
  const wss = new WebSocketServer({ port });

  let nextClientId = 1;
  const clients = new Map<WebSocket, ClientContext>();

  wss.on('connection', (socket: WebSocket) => {
    const context: ClientContext = { clientId: nextClientId++ };
    clients.set(socket, context);

    console.log(`[WS] Client #${context.clientId} connected`);

    socket.on('message', (data: Buffer | string) => {
      const raw = typeof data === 'string' ? data : data.toString('utf8');
      console.log(`[WS] [IN] from #${context.clientId}: ${raw}`);

      let incoming: IncomingWsMessage;

      try {
        const parsed = JSON.parse(raw) as RawWsMessage;

        if (!parsed || typeof parsed !== 'object') {
          throw new Error('Message is not an object');
        }

        const type = String(parsed.type);
        const id = typeof parsed.id === 'number' ? parsed.id : 0;
        const dataField =
          typeof parsed.data === 'string'
            ? (parsed.data as string)
            : JSON.stringify(parsed.data ?? {});

        incoming = { type, id, data: dataField };
      } catch (err) {
        console.error(`[WS] Failed to parse message from #${context.clientId}:`, err);

        const errorPayload = {
          type: 'error',
          data: JSON.stringify({ message: 'Invalid message format' }),
          id: 0,
        };

        const errorJson = JSON.stringify(errorPayload);
        socket.send(errorJson);
        console.log(`[WS] [OUT][personal] to #${context.clientId}: ${errorJson}`);
        return;
      }

      const envelopes: OutgoingEnvelope[] = routeMessage(incoming, context);

      for (const envelope of envelopes) {
        const payloadObject = {
          type: envelope.type,
          data: JSON.stringify(envelope.data),
          id: 0,
        };

        const payloadString = JSON.stringify(payloadObject);

        if (envelope.audience === 'personal') {
          if (socket.readyState === WebSocket.OPEN) {
            socket.send(payloadString);
          }
          console.log(`[WS] [OUT][personal] to #${context.clientId}: ${payloadString}`);
        } else if (envelope.audience === 'broadcast') {
          for (const client of wss.clients) {
            if (client.readyState === WebSocket.OPEN) {
              client.send(payloadString);
            }
          }
          console.log(`[WS] [OUT][broadcast]: ${payloadString}`);
        } else if (envelope.audience === 'player') {
          const targetIndex = envelope.targetPlayerIndex;
          if (targetIndex === undefined || targetIndex === null) {
            console.warn('[WS] [WARN] audience=player without targetPlayerIndex');
            continue;
          }

          for (const client of wss.clients) {
            const targetContext = clients.get(client);
            if (
              targetContext &&
              String(targetContext.playerIndex) === String(targetIndex) &&
              client.readyState === WebSocket.OPEN
            ) {
              client.send(payloadString);
              console.log(
                `[WS] [OUT][player=${targetIndex}] to #${targetContext.clientId}: ${payloadString}`,
              );
            }
          }
        }
      }
    });

    socket.on('close', (code, reason) => {
      clients.delete(socket);
      console.log(
        `[WS] Client #${context.clientId} disconnected (code=${code}, reason=${reason.toString() || 'none'})`,
      );
    });

    socket.on('error', (error) => {
      console.error(`[WS] Error on client #${context.clientId}:`, error);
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

      httpServer.close((httpErr) => {
        if (httpErr) {
          console.error('[SHUTDOWN] Error closing HTTP server:', httpErr);
          process.exit(1);
        } else {
          console.log('[SHUTDOWN] HTTP server closed');
          process.exit(0);
        }
      });
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}
