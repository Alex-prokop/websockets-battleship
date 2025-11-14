import { playerStore } from '../players/playerStore.js';

import type { IncomingWsMessage, OutgoingEnvelope, ClientContext } from '../../ws/types.js';
import { gameStore, type Ship, type Game } from './gameStore.js';
import { BOT_GLOBAL_INDEX, generateBotShips } from '../bot/botService.js';

interface AddShipsData {
  gameId: string | number;
  ships: Ship[];
  indexPlayer: string | number;
}

interface AttackData {
  gameId: string | number;
  x: number;
  y: number;
  indexPlayer: string | number;
}

interface RandomAttackData {
  gameId: string | number;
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
    return endX >= 0 && endY >= 0 && endX < BOARD_SIZE && endY < BOARD_SIZE;
  });
}

const isSinglePlay = (game: Game) =>
  game.players.some((p) => p.globalPlayerIndex === BOT_GLOBAL_INDEX);

function cleanupAfterFinishIfSinglePlay(gameId: string) {
  const g = gameStore.getGame(gameId);
  if (!g) return;
  if (isSinglePlay(g) && g.status === 'finished') {
    gameStore.removeGame(gameId);
  }
}

const around = [
  [-1, -1],
  [0, -1],
  [1, -1],
  [-1, 0],
  [1, 0],
  [-1, 1],
  [0, 1],
  [1, 1],
];

export function handleAddShips(message: IncomingWsMessage): OutgoingEnvelope[] {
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
          currentPlayerIndex: gp.idPlayer,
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

    maybeAppendBotTurns(gameId, envelopes);
  }

  return envelopes;
}
/* ======= ATTACK ========= */

function cellsOfShip(s: Ship): Array<{ x: number; y: number }> {
  const res: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < s.length; i++) {
    res.push({
      x: s.direction ? s.position.x : s.position.x + i,
      y: s.direction ? s.position.y + i : s.position.y,
    });
  }
  return res;
}

function isKilled(boardHits: Set<string>, ship: Ship): boolean {
  return cellsOfShip(ship).every((c) => boardHits.has(`${c.x}:${c.y}`));
}

function contourCells(ship: Ship): Array<{ x: number; y: number }> {
  const body = cellsOfShip(ship);
  const set = new Set<string>();
  for (const c of body) {
    for (const [dx, dy] of around) {
      const nx = c.x + dx;
      const ny = c.y + dy;
      if (nx >= 0 && nx < BOARD_SIZE && ny >= 0 && ny < BOARD_SIZE) {
        set.add(`${nx}:${ny}`);
      }
    }
  }
  for (const c of body) set.delete(`${c.x}:${c.y}`);
  return Array.from(set).map((k) => {
    const [sx, sy] = k.split(':');
    return { x: Number(sx), y: Number(sy) };
  });
}

function maybeAppendBotTurns(gameId: string, envelopes: OutgoingEnvelope[]) {
  const game = gameStore.getGame(gameId);
  if (!game || game.status !== 'in_progress') return;

  const current = game.currentPlayer;
  const currentPlayer = game.players.find((p) => p.idPlayer === current);
  const isBot = currentPlayer?.globalPlayerIndex === BOT_GLOBAL_INDEX;
  if (!isBot) return;

  let guard = 100;
  while (guard-- > 0) {
    const msg: IncomingWsMessage = {
      type: 'randomAttack',
      id: 0,
      data: JSON.stringify({ gameId, indexPlayer: current }),
    };

    const out = handleRandomAttack(msg);
    envelopes.push(...out);

    const g2 = gameStore.getGame(gameId);
    if (!g2 || g2.status !== 'in_progress') break;

    const now = g2.currentPlayer;
    const nowPlayer = g2.players.find((p) => p.idPlayer === now);
    const nowIsBot = nowPlayer?.globalPlayerIndex === BOT_GLOBAL_INDEX;

    if (!nowIsBot) break;
  }
}

export function handleSinglePlay(
  _message: IncomingWsMessage,
  context: ClientContext,
): OutgoingEnvelope[] {
  void _message;
  const humanGlobal = String(context.playerIndex ?? '');
  if (!humanGlobal) {
    return [{ audience: 'personal', type: 'error', data: { message: 'Login first' } }];
  }

  const game = gameStore.createGame(humanGlobal, BOT_GLOBAL_INDEX);

  const humanInGame = game.players.find((p) => p.globalPlayerIndex === humanGlobal)!;
  const botInGame = game.players.find((p) => p.globalPlayerIndex === BOT_GLOBAL_INDEX)!;

  const botShips = generateBotShips();
  gameStore.setShips(game.idGame, botInGame.idPlayer, botShips);

  return [
    {
      audience: 'player',
      targetPlayerIndex: humanGlobal,
      type: 'create_game',
      data: { idGame: game.idGame, idPlayer: humanInGame.idPlayer },
    },
    { audience: 'broadcast', type: 'update_room', data: [] },
  ];
}

export function handleAttack(message: IncomingWsMessage): OutgoingEnvelope[] {
  let data: AttackData;
  try {
    data = JSON.parse(message.data) as AttackData;
  } catch {
    return [{ audience: 'personal', type: 'error', data: { message: 'Invalid attack data JSON' } }];
  }

  const gameId = String(data.gameId);
  const attackerId = String(data.indexPlayer);
  const { x, y } = data;

  const game = gameStore.getGame(gameId);
  if (!game) return [{ audience: 'personal', type: 'error', data: { message: 'Game not found' } }];
  if (game.status !== 'in_progress') {
    return [{ audience: 'personal', type: 'error', data: { message: 'Game is not in progress' } }];
  }
  if (game.currentPlayer !== attackerId) {
    return [{ audience: 'personal', type: 'error', data: { message: 'Not your turn' } }];
  }

  const defenderId = gameStore.getOpponentId(game, attackerId);
  const defenderBoard = game.boards[defenderId];

  if (x < 0 || y < 0 || x >= BOARD_SIZE || y >= BOARD_SIZE) {
    return [{ audience: 'personal', type: 'error', data: { message: 'Out of board' } }];
  }
  if (gameStore.isAlreadyTargeted(defenderBoard, x, y)) {
    defenderBoard.misses.add(`${x}:${y}`);
    game.currentPlayer = defenderId;

    const envelopes: OutgoingEnvelope[] = [
      {
        audience: 'broadcast',
        type: 'attack',
        data: { position: { x, y }, currentPlayer: attackerId, status: 'miss' },
      },
      {
        audience: 'broadcast',
        type: 'turn',
        data: { currentPlayer: defenderId },
      },
    ];
    maybeAppendBotTurns(gameId, envelopes);

    return envelopes;
  }

  const hitShip = defenderBoard.ships.find((s) =>
    cellsOfShip(s).some((c) => c.x === x && c.y === y),
  );

  const envelopes: OutgoingEnvelope[] = [];

  if (!hitShip) {
    defenderBoard.misses.add(`${x}:${y}`);
    game.currentPlayer = defenderId;

    envelopes.push({
      audience: 'broadcast',
      type: 'attack',
      data: { position: { x, y }, currentPlayer: attackerId, status: 'miss' },
    });
    envelopes.push({
      audience: 'broadcast',
      type: 'turn',
      data: { currentPlayer: defenderId },
    });
    maybeAppendBotTurns(gameId, envelopes);

    return envelopes;
  }

  defenderBoard.hits.add(`${x}:${y}`);

  const killed = isKilled(defenderBoard.hits, hitShip);

  if (!killed) {
    envelopes.push({
      audience: 'broadcast',
      type: 'attack',
      data: { position: { x, y }, currentPlayer: attackerId, status: 'shot' },
    });
    envelopes.push({
      audience: 'broadcast',
      type: 'turn',
      data: { currentPlayer: attackerId },
    });

    maybeAppendBotTurns(gameId, envelopes);
    return envelopes;
  }

  envelopes.push({
    audience: 'broadcast',
    type: 'attack',
    data: { position: { x, y }, currentPlayer: attackerId, status: 'killed' },
  });

  for (const c of contourCells(hitShip)) {
    const k = `${c.x}:${c.y}`;
    if (!defenderBoard.hits.has(k) && !defenderBoard.misses.has(k)) {
      defenderBoard.misses.add(k);
      envelopes.push({
        audience: 'broadcast',
        type: 'attack',
        data: { position: { x: c.x, y: c.y }, currentPlayer: attackerId, status: 'miss' },
      });
    }
  }

  const allSunk = defenderBoard.ships.every((s) => isKilled(defenderBoard.hits, s));
  if (allSunk) {
    const winnerId = gameStore.finishGame(game, attackerId);

    const envelopes: OutgoingEnvelope[] = [
      {
        audience: 'broadcast',
        type: 'finish',
        data: { winPlayer: winnerId },
      },
    ];

    const winnerGlobal = game.players.find((p) => p.idPlayer === attackerId)!.globalPlayerIndex;

    if (winnerGlobal !== BOT_GLOBAL_INDEX) {
      playerStore.incrementWins(String(winnerGlobal));

      envelopes.push({
        audience: 'broadcast',
        type: 'update_winners',
        data: playerStore.getWinners(),
      });
    }

    cleanupAfterFinishIfSinglePlay(game.idGame);

    return envelopes;
  }

  envelopes.push({
    audience: 'broadcast',
    type: 'turn',
    data: { currentPlayer: attackerId },
  });
  maybeAppendBotTurns(gameId, envelopes);

  return envelopes;
}
/* ======= ATTACK ========= */

/* ======= randomAttack ========= */

export function handleRandomAttack(message: IncomingWsMessage): OutgoingEnvelope[] {
  let data: RandomAttackData;
  try {
    data = JSON.parse(message.data) as RandomAttackData;
  } catch {
    return [
      { audience: 'personal', type: 'error', data: { message: 'Invalid randomAttack data JSON' } },
    ];
  }

  const gameId = String(data.gameId);
  const attackerId = String(data.indexPlayer);
  const game = gameStore.getGame(gameId);

  if (!game) return [{ audience: 'personal', type: 'error', data: { message: 'Game not found' } }];
  if (game.status !== 'in_progress') {
    return [{ audience: 'personal', type: 'error', data: { message: 'Game is not in progress' } }];
  }
  if (game.currentPlayer !== attackerId) {
    return [{ audience: 'personal', type: 'error', data: { message: 'Not your turn' } }];
  }

  const defenderId = gameStore.getOpponentId(game, attackerId);
  const defenderBoard = game.boards[defenderId];

  const candidates: Array<{ x: number; y: number }> = [];
  for (let y = 0; y < BOARD_SIZE; y++) {
    for (let x = 0; x < BOARD_SIZE; x++) {
      const k = `${x}:${y}`;
      if (!defenderBoard.hits.has(k) && !defenderBoard.misses.has(k)) {
        candidates.push({ x, y });
      }
    }
  }
  if (candidates.length === 0) {
    return [
      { audience: 'personal', type: 'error', data: { message: 'No available cells to attack' } },
    ];
  }

  const pick = candidates[Math.floor(Math.random() * candidates.length)];

  const attackMessage: IncomingWsMessage = {
    type: 'attack',
    id: 0,
    data: JSON.stringify({
      gameId,
      x: pick.x,
      y: pick.y,
      indexPlayer: attackerId,
    }),
  };

  return handleAttack(attackMessage);
}

/* ======= randomAttack ========= */
