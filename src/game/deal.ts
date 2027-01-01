// 판 놓기. 빈 판에서 거꾸로 짝을 하나씩 더한다: 더한 차례를 뒤집으면 그대로 답이므로, 막히지 않고 끝까지 풀 수 있는 판만 나온다.
import { WALL } from './BoardProfile';
import { shuffled } from './random';

export interface Point { x: number; y: number }
type Seen = Point & { type: number };

export interface Dealt {
  board: number[][];
  ice: Point[];
  /** 이 차례로 누르면 판이 빈다. */
  solution: Point[];
}

const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]] as const; // 위, 오른쪽, 아래, 왼쪽

/** (x, y) 에서 네 쪽으로 처음 만나는 그림. 돌은 길을 막을 뿐 그림이 아니다. */
export function lookFrom(board: number[][], w: number, h: number, x: number, y: number): (Seen | null)[] {
  return DIRS.map(([dx, dy]) => {
    let i = x + dx, j = y + dy;
    while (i >= 0 && j >= 0 && i < w && j < h && board[j][i] === 0) { i += dx; j += dy; }
    if (i < 0 || j < 0 || i >= w || j >= h || board[j][i] === WALL) return null;
    return { x: i, y: j, type: board[j][i] };
  });
}

/** 그 빈칸을 누르면 사라질 그림들. 얼음은 보지 않는다. */
export function matchAt(board: number[][], w: number, h: number, x: number, y: number): Seen[] {
  if (x < 0 || y < 0 || x >= w || y >= h || board[y][x] !== 0) return [];
  const [n, e, s, west] = lookFrom(board, w, h, x, y);
  const out: Seen[] = [], used = new Set<Seen>();
  for (const [a, rest] of [[n, [e, s, west]], [e, [s, west]], [s, [west]]] as [Seen | null, (Seen | null)[]][]) {
    if (!a || used.has(a)) continue;
    const b = rest.find(o => o && !used.has(o) && o.type === a.type);
    if (b) { out.push(a, b); used.add(a).add(b); }
  }
  return out;
}

/** 짝을 지운 자리 옆의 얼음. 누른 칸과 사라진 그림의 네 이웃이 깨진다. */
export function meltsAt(tap: Point, gone: readonly Point[]): Set<string> {
  return new Set([tap, ...gone].flatMap(p => DIRS.map(([dx, dy]) => `${p.x + dx},${p.y + dy}`)));
}

/** 좌우가 맞보게 돌을 놓는다. 한가운데 빈 줄이 남도록 맨 위와 맨 아래 줄은 비운다. */
export function placeWalls(w: number, h: number, count: number, random: () => number): Point[] {
  const half: Point[] = [];
  for (let y = 1; y < h - 1; y++) for (let x = 0; x < w / 2; x++) half.push({ x, y });
  const out: Point[] = [];
  const alone = (p: Point): boolean => !out.some(o => Math.abs(o.x - p.x) + Math.abs(o.y - p.y) === 1 && o.x !== w - 1 - p.x);
  for (const p of shuffled(half, random)) {
    if (out.length + 2 > count) break;
    if (alone(p)) out.push(p, { x: w - 1 - p.x, y: p.y });
  }
  return out;
}

/** types 의 짝을 모두 놓는다. 놓지 못하면 null. */
function fill(board: number[][], w: number, h: number, types: readonly number[], random: () => number): Point[] | null {
  const taps: Point[] = [];
  const cells: Point[] = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) cells.push({ x, y });
  for (const type of types) if (!addPair(board, w, h, type, cells, taps, random)) return null;
  return taps.reverse();
}

function addPair(board: number[][], w: number, h: number, type: number, cells: readonly Point[], taps: Point[], random: () => number): boolean {
  for (const tap of shuffled(cells, random)) {
    if (board[tap.y][tap.x] !== 0) continue;
    // 그 칸에서 네 쪽으로 이어진 빈칸들
    const runs = DIRS.map(([dx, dy]) => {
      const run: Point[] = [];
      for (let x = tap.x + dx, y = tap.y + dy; x >= 0 && y >= 0 && x < w && y < h && board[y][x] === 0; x += dx, y += dy) run.push({ x, y });
      return run;
    }).filter(r => r.length > 0);
    if (runs.length < 2) continue;
    const [one, two] = shuffled(runs, random).slice(0, 2).map(r => r[Math.floor(random() * r.length)]);
    board[one.y][one.x] = board[two.y][two.x] = type;
    // 옆의 다른 그림과 섞여 다른 짝이 되지 않아야 거꾸로 셈이 맞는다
    const gone = matchAt(board, w, h, tap.x, tap.y);
    if (gone.length === 2 && gone.every(g => (g.x === one.x && g.y === one.y) || (g.x === two.x && g.y === two.y))) {
      taps.push(tap);
      return true;
    }
    board[one.y][one.x] = board[two.y][two.x] = 0;
  }
  return false;
}

/** 답의 차례대로 눌러 판이 비는가. 얼음까지 본다. */
export function solves(start: number[][], w: number, h: number, ice: readonly Point[], solution: readonly Point[]): boolean {
  const board = start.map(r => [...r]);
  const frozen = new Set(ice.map(p => `${p.x},${p.y}`));
  for (const tap of solution) {
    if (frozen.has(`${tap.x},${tap.y}`)) return false;
    const gone = matchAt(board, w, h, tap.x, tap.y);
    if (gone.length === 0) return false;
    for (const g of gone) board[g.y][g.x] = 0;
    for (const k of meltsAt(tap, gone)) frozen.delete(k);
  }
  return board.every((r, y) => y >= h || r.every((t, x) => x >= w || t === 0 || t === WALL));
}

/** 처음에 비어 있는 칸을 얼린다. 답에서 누르는 칸부터 고르고, 얼려도 답이 그대로 통하는 칸만 얼린다. */
function freeze(board: number[][], w: number, h: number, solution: readonly Point[], count: number, random: () => number): Point[] {
  const empty: Point[] = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (board[y][x] === 0) empty.push({ x, y });
  const tapped = new Set(solution.map(p => `${p.x},${p.y}`));
  const mixed = shuffled(empty, random);
  const order = [...mixed.filter(p => tapped.has(`${p.x},${p.y}`)), ...mixed.filter(p => !tapped.has(`${p.x},${p.y}`))];
  const ice: Point[] = [];
  for (const p of order) {
    if (ice.length >= count) break;
    if (solves(board, w, h, [...ice, p], solution)) ice.push(p);
  }
  return ice;
}

/**
 * 돌을 세우고 types 의 짝을 놓은 판. 자리가 모자라면 다시 해 보고, 그래도 안 되면 짝을 하나씩 줄인다.
 * 판의 배열은 예전부터 한 줄과 한 칸이 더 크다(저장에도 그렇게 들어간다).
 */
export function deal(w: number, h: number, types: readonly number[], walls: readonly Point[], iceCount: number, random: () => number): Dealt {
  for (let most = types.length, tries = 0; most > 0; tries++) {
    const board = Array.from({ length: h + 1 }, () => new Array<number>(w + 1).fill(0));
    for (const p of walls) board[p.y][p.x] = WALL;
    const solution = fill(board, w, h, types.slice(0, most), random);
    if (solution) return { board, solution, ice: freeze(board, w, h, solution, iceCount, random) };
    if (tries % 20 === 19) most--;
  }
  return { board: Array.from({ length: h + 1 }, () => new Array<number>(w + 1).fill(0)), ice: [], solution: [] };
}
