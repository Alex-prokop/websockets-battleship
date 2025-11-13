import type { IncomingWsMessage, OutgoingEnvelope, ClientContext } from '../../ws/types.js';
import { gameStore, type Ship } from './gameStore.js';

interface AddShipsData {
  gameId: string | number;
  ships: Ship[];
  indexPlayer: string | number;
}

const BOARD_SIZE = 10;

function isValidShipPlacement(ships: Ship[]): boolean {
  return ships.every((s) => {
    if (s.length < 1 || s.length > 4) return false;
    const { x, y } = s.position;
    if (x < 0 || y < 0 || x >= BOARD_SIZE || y >= BOARD_SIZE) return false;

    const endX = s.direction ? x : x + (s.length - 1);
    const endY = s.direction ? y + (s.length - 1) : y;
    if (endX < 0 || endY < 0 || endX >= BOARD_SIZE || endY >= BOARD_SIZE) return false;

    return true;
  });
}

export function handleAddShips(
  message: IncomingWsMessage,
  _context: ClientContext,
): OutgoingEnvelope[] {
  let data: AddShipsData;

  try {
    data = JSON.parse(message.data) as AddShipsData;
  } catch {
    return [
      {
        audience: 'personal',
        type: 'error',
        data: { message: 'Invalid add_ships data JSON' },
      },
    ];
  }

  const gameId = String(data.gameId);
  const idPlayer = String(data.indexPlayer);
  const game = gameStore.getGame(gameId);

  if (!game) {
    return [
      {
        audience: 'personal',
        type: 'error',
        data: { message: 'Game not found' },
      },
    ];
  }

  if (!game.players.find((p) => p.idPlayer === idPlayer)) {
    return [
      {
        audience: 'personal',
        type: 'error',
        data: { message: 'Player is not in this game' },
      },
    ];
  }

  const ships = data.ships ?? [];
  if (!Array.isArray(ships) || ships.length === 0) {
    return [
      {
        audience: 'personal',
        type: 'error',
        data: { message: 'Ships array is required' },
      },
    ];
  }

  if (!isValidShipPlacement(ships)) {
    return [
      {
        audience: 'personal',
        type: 'error',
        data: { message: 'Invalid ships placement' },
      },
    ];
  }

  gameStore.setShips(gameId, idPlayer, ships);

  const envelopes: OutgoingEnvelope[] = [];

  if (gameStore.areBothReady(gameId)) {
    const firstTurn = gameStore.pickFirstTurnRandom(gameId)!;

    for (const gp of game.players) {
      envelopes.push({
        audience: 'player',
        targetPlayerIndex: gp.globalPlayerIndex,
        type: 'start_game',
        data: {
          ships: game.boards[gp.idPlayer].ships,
          currentPlayerIndex: idPlayer,
        },
      });
    }

    envelopes.push({
      audience: 'broadcast',
      type: 'turn',
      data: {
        currentPlayer: firstTurn,
      },
    });
  }

  return envelopes;
}
