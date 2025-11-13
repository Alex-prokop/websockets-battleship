import type { Server as HttpServer } from 'http';
import { WebSocketServer, WebSocket } from 'ws';
import { routeMessage } from './router.js';
import type { ClientContext, IncomingWsMessage, OutgoingEnvelope } from './types.js';

import { roomStore } from '../domain/rooms/roomStore.js';
import { gameStore } from '../domain/games/gameStore.js';
import { playerStore } from '../domain/players/playerStore.js';

interface WsServers {
  httpServer: HttpServer;
  wss: WebSocketServer;
}

interface RawWsMessage {
  type?: unknown;
  id?: unknown;
  data?: unknown;
}

const makePayload = (type: string, data: unknown) =>
  JSON.stringify({ type, data: JSON.stringify(data), id: 0 });

const broadcast = (wss: WebSocketServer, json: string) => {
  for (const client of wss.clients) {
    if (client.readyState === WebSocket.OPEN) client.send(json);
  }
};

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

        // const errorPayload = {
        //   type: 'error',
        //   data: JSON.stringify({ message: 'Invalid message format' }),
        //   id: 0,
        // };

        const errorJson = makePayload('error', { message: 'Invalid message format' });
        socket.send(errorJson);
        console.log(`[WS] [OUT][personal] to #${context.clientId}: ${errorJson}`);
        return;
      }

      const envelopes: OutgoingEnvelope[] = routeMessage(incoming, context);

      for (const envelope of envelopes) {
        // const payloadObject = {
        //   type: envelope.type,
        //   data: JSON.stringify(envelope.data),
        //   id: 0,
        // };

        const payloadString = makePayload(envelope.type, envelope.data);

        if (envelope.audience === 'personal') {
          if (socket.readyState === WebSocket.OPEN) {
            socket.send(payloadString);
          }
          console.log(`[WS] [OUT][personal] to #${context.clientId}: ${payloadString}`);
        } else if (envelope.audience === 'broadcast') {
          broadcast(wss, payloadString);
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
      const ctx = clients.get(socket);
      clients.delete(socket);
      const reasonText =
        typeof reason === 'string'
          ? reason
          : (reason as unknown as Buffer)?.toString?.('utf8') || 'none';

      console.log(
        `[WS] Client #${ctx?.clientId ?? 'unknown'} disconnected (code=${code}, reason=${reasonText})`,
      );
      // если пользователь был залогинен — подчистим его следы
      const globalIndex =
        ctx?.playerIndex !== undefined && ctx?.playerIndex !== null
          ? String(ctx.playerIndex)
          : undefined;

      if (globalIndex) {
        // 1) убрать из "ожидающих" комнат и разослать update_room
        roomStore.removeUserByGlobalIndex(globalIndex);
        const waitingRooms = roomStore.getWaitingRooms().map((r) => ({
          roomId: r.roomId,
          roomUsers: r.roomUsers.map((u) => ({ name: u.name, index: u.index })),
        }));
        broadcast(wss, makePayload('update_room', waitingRooms));

        // 2) если игрок был в ИГРЕ — завершить игру победой соперника + обновить таблицу побед
        const found = gameStore.findGameByGlobalIndex(globalIndex);
        if (found && found.game.status === 'in_progress') {
          const winnerId = gameStore.finishGameAsOpponentWin(found.game, found.opponentId);

          // finish
          broadcast(wss, makePayload('finish', { winPlayer: winnerId }));

          // начислить победу глобальному игроку-победителю и разослать таблицу
          const winnerGlobal = found.game.players.find(
            (p) => p.idPlayer === winnerId,
          )!.globalPlayerIndex;
          playerStore.incrementWins(String(winnerGlobal));
          broadcast(wss, makePayload('update_winners', playerStore.getWinners()));
        }
      }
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
