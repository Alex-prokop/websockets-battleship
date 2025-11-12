export interface GamePlayer {
  idPlayer: string;
  globalPlayerIndex: string;
}

export type GameStatus = 'waiting_ships' | 'in_progress' | 'finished';

export interface Game {
  idGame: string;
  players: GamePlayer[];
  status: GameStatus;
}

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

    const game: Game = {
      idGame,
      players: [player1, player2],
      status: 'waiting_ships',
    };

    this.games.set(idGame, game);
    return game;
  }

  getGame(idGame: string): Game | undefined {
    return this.games.get(idGame);
  }
}

export const gameStore = new GameStore();
