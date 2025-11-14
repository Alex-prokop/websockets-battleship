export const BOT_GLOBAL_INDEX = '__BOT__';

export type ShipType = 'small' | 'medium' | 'large' | 'huge';
export interface Ship {
  position: { x: number; y: number };
  direction: boolean;
  length: number;
  type: ShipType;
}

const BOARD_SIZE = 10;

const FLEET: Array<{ length: number; type: ShipType; count: number }> = [
  { length: 4, type: 'huge', count: 1 },
  { length: 3, type: 'large', count: 2 },
  { length: 2, type: 'medium', count: 3 },
  { length: 1, type: 'small', count: 4 },
];

const deltas8 = [
  [-1, -1],
  [0, -1],
  [1, -1],
  [-1, 0],
  [1, 0],
  [-1, 1],
  [0, 1],
  [1, 1],
];

function cellsOfShip(s: Ship) {
  const res: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < s.length; i++) {
    res.push({
      x: s.direction ? s.position.x : s.position.x + i,
      y: s.direction ? s.position.y + i : s.position.y,
    });
  }
  return res;
}

function fitsOnBoard(s: Ship): boolean {
  const { x, y } = s.position;
  if (x < 0 || y < 0 || x >= BOARD_SIZE || y >= BOARD_SIZE) return false;
  const endX = s.direction ? x : x + (s.length - 1);
  const endY = s.direction ? y + (s.length - 1) : y;
  return endX >= 0 && endY >= 0 && endX < BOARD_SIZE && endY < BOARD_SIZE;
}

function isFreeWithNoAdjacency(candidate: Ship, placed: Ship[]): boolean {
  const body = cellsOfShip(candidate);
  if (!fitsOnBoard(candidate)) return false;

  for (const p of placed) {
    const pb = cellsOfShip(p);
    for (const c of body) {
      if (pb.some((cc) => cc.x === c.x && cc.y === c.y)) return false;

      for (const [dx, dy] of deltas8) {
        const nx = c.x + dx,
          ny = c.y + dy;
        if (pb.some((cc) => cc.x === nx && cc.y === ny)) return false;
      }
    }
  }
  return true;
}

export function generateBotShips(): Ship[] {
  const placed: Ship[] = [];
  for (const { length, type, count } of FLEET) {
    for (let k = 0; k < count; k++) {
      let placedOk = false;
      let guard = 500;
      while (!placedOk && guard-- > 0) {
        const direction = Math.random() < 0.5;
        const x = Math.floor(Math.random() * BOARD_SIZE);
        const y = Math.floor(Math.random() * BOARD_SIZE);
        const candidate: Ship = { position: { x, y }, direction, length, type };
        if (isFreeWithNoAdjacency(candidate, placed)) {
          placed.push(candidate);
          placedOk = true;
        }
      }
      if (!placedOk) {
        return generateBotShips();
      }
    }
  }
  return placed;
}
