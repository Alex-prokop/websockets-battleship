export interface Player {
  index: string;
  name: string;
  password: string;
  wins: number;
}

interface RegisterResult {
  player: Player;
  error: boolean;
  errorText: string;
  isNew: boolean;
}

export class PlayerStore {
  private playersByName = new Map<string, Player>();
  private nextIndex = 1;

  registerOrLogin(nameRaw: string, passwordRaw: string): RegisterResult {
    const name = nameRaw.trim();
    const password = passwordRaw.trim();

    if (!name || !password) {
      return {
        player: {
          index: '',
          name,
          password,
          wins: 0,
        },
        error: true,
        errorText: 'Name and password are required',
        isNew: false,
      };
    }

    const existing = this.playersByName.get(name);

    if (!existing) {
      const index = String(this.nextIndex++);
      const player: Player = {
        index,
        name,
        password,
        wins: 0,
      };
      this.playersByName.set(name, player);

      return {
        player,
        error: false,
        errorText: '',
        isNew: true,
      };
    }

    if (existing.password !== password) {
      return {
        player: existing,
        error: true,
        errorText: 'Invalid password',
        isNew: false,
      };
    }

    return {
      player: existing,
      error: false,
      errorText: '',
      isNew: false,
    };
  }

  getWinners(): Array<{ name: string; wins: number }> {
    return Array.from(this.playersByName.values())
      .sort((a, b) => b.wins - a.wins || a.name.localeCompare(b.name))
      .map((p) => ({
        name: p.name,
        wins: p.wins,
      }));
  }

  incrementWins(playerIndex: string): void {
    const player = Array.from(this.playersByName.values()).find((p) => p.index === playerIndex);
    if (!player) return;
    player.wins += 1;
  }

  getByIndex(index: string): Player | undefined {
    return Array.from(this.playersByName.values()).find((p) => p.index === index);
  }
}

export const playerStore = new PlayerStore();
