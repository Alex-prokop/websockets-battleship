export type GameStatus = 'waiting_ships' | 'in_progress' | 'finished';
export interface Ship {
  position: { x: number; y: number };
  direction: boolean;
  length: number;
  type: 'small' | 'medium' | 'large' | 'huge';
}

export interface PlayerBoard {
  ships: Ship[];
  shipsReady: boolean;
  hits: Set<string>;
  misses: Set<string>;
}

export interface GamePlayer {
  idPlayer: string;
  globalPlayerIndex: string;
}

export interface Game {
  idGame: string;
  players: GamePlayer[];
  status: GameStatus;
  boards: Record<string, PlayerBoard>;
  currentPlayer?: string;

  winnerId?: string;
  finishedAt?: number;
}

const key = (x: number, y: number) => `${x}:${y}`;

export class GameStore {
  private games = new Map<string, Game>();
  private nextGameId = 1;
  private nextPlayerInGameId = 1;

  createGame(globalPlayerIndex1: string, globalPlayerIndex2: string): Game {
    const idGame = String(this.nextGameId++);

    const player1: GamePlayer = {
      idPlayer: String(this.nextPlayerInGameId++),
      globalPlayerIndex: globalPlayerIndex1,
    };

    const player2: GamePlayer = {
      idPlayer: String(this.nextPlayerInGameId++),
      globalPlayerIndex: globalPlayerIndex2,
    };

    const empty: PlayerBoard = {
      ships: [],
      shipsReady: false,
      hits: new Set(),
      misses: new Set(),
    };

    const game: Game = {
      idGame,
      players: [player1, player2],
      status: 'waiting_ships',
      boards: {
        [player1.idPlayer]: { ...empty, hits: new Set(), misses: new Set() },
        [player2.idPlayer]: { ...empty, hits: new Set(), misses: new Set() },
      },
    };

    this.games.set(idGame, game);
    return game;
  }

  getGame(idGame: string): Game | undefined {
    return this.games.get(idGame);
  }

  removeGame(idGame: string): boolean {
    return this.games.delete(idGame);
  }

  setShips(idGame: string, idPlayer: string, ships: Ship[]): void {
    const game = this.games.get(idGame);
    if (!game) return;
    const board = game.boards[idPlayer];
    if (!board) return;

    board.ships = ships;
    board.shipsReady = true;
  }

  areBothReady(idGame: string): boolean {
    const game = this.games.get(idGame);
    if (!game) return false;
    const [p1, p2] = game.players;
    return game.boards[p1.idPlayer].shipsReady && game.boards[p2.idPlayer].shipsReady;
  }

  pickFirstTurnRandom(idGame: string): string | undefined {
    const game = this.games.get(idGame);
    if (!game) return undefined;
    const first = Math.random() < 0.5 ? game.players[0].idPlayer : game.players[1].idPlayer;
    game.currentPlayer = first;
    game.status = 'in_progress';
    return first;
  }

  getOpponentId(game: Game, attackerId: string): string {
    const [a, b] = game.players.map((p) => p.idPlayer);
    return attackerId === a ? b : a;
  }

  markHit(defenderBoard: PlayerBoard, x: number, y: number): void {
    defenderBoard.hits.add(key(x, y));
  }

  markMiss(defenderBoard: PlayerBoard, x: number, y: number): void {
    defenderBoard.misses.add(key(x, y));
  }

  isAlreadyTargeted(defenderBoard: PlayerBoard, x: number, y: number): boolean {
    const k = key(x, y);
    return defenderBoard.hits.has(k) || defenderBoard.misses.has(k);
  }

  findGameByGlobalIndex(
    globalIndex: string,
  ): { game: Game; playerId: string; opponentId: string } | undefined {
    for (const game of this.games.values()) {
      const me = game.players.find((p) => p.globalPlayerIndex === globalIndex);
      if (me) {
        const opp = game.players.find((p) => p.idPlayer !== me.idPlayer)!;
        return { game, playerId: me.idPlayer, opponentId: opp.idPlayer };
      }
    }
    return undefined;
  }

  finishGame(game: Game, winnerId: string): string {
    if (game.status === 'finished') {
      return String(game.winnerId);
    }
    game.status = 'finished';
    game.winnerId = String(winnerId);
    game.currentPlayer = undefined;
    game.finishedAt = Date.now();
    return game.winnerId;
  }

  finishGameAsOpponentWin(game: Game, opponentId: string): string {
    return this.finishGame(game, opponentId);
  }
}

export const gameStore = new GameStore();
