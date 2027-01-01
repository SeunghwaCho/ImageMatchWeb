// 특수 상황에서만 나오는 타일과 아이템 타일의 지금 동작을 고정한다. 구조를 바꾸거나 타일을 더해도 그대로여야 한다.
import { createHash } from 'crypto';
import { readFileSync, readdirSync } from 'fs';
import { Board } from '../game/Board';
import { BoardProfile, GAME_RULES, ITEM_TILES, OLD_ART, PLAIN_TILES, WALL } from '../game/BoardProfile';
import { Mahjong } from '../game/Mahjong';
import { SAVE_V1_PLAYING } from './fixtures/save-v1';

const NANHEE = 67;
const cells = (b: Board): number[] => b.getBoard().flat().filter(t => t !== 0 && t !== WALL);
const count = (b: Board, type: number): number => cells(b).filter(t => t === type).length;

/** 판을 비우고 [x, y, 타일] 들을 놓는다. */
function put(board: Board, tiles: [number, number, number][]): void {
  const grid = board.getBoard();
  grid.forEach(row => row.fill(0));
  for (const [x, y, type] of tiles) grid[y][x] = type;
  (board as any).blockCount = tiles.length;
}

describe('막힌 판', () => {
  test.each([2, 4, 6, 8, 10])('남은 블록 %i개: 난희 한 쌍이 나오고 개수는 그대로다', n => {
    for (let i = 0; i < 40; i++) {
      const board = new Board(8, 12, 65);
      put(board, Array.from({ length: n }, (_, k): [number, number, number] => [k % 8, Math.floor(k / 8), k + 1]));
      expect(board.needShuffle()).toBe(true);
      board.shuffle();
      expect(count(board, NANHEE)).toBe(2);
      expect(board.getBlockCount()).toBe(n);
      expect(cells(board)).toHaveLength(n);
    }
  });

  test('10개보다 많으면 난희 없이 다시 섞고 한 쌍을 더한다', () => {
    for (let i = 0; i < 40; i++) {
      const board = new Board(8, 12, 65);
      put(board, Array.from({ length: 12 }, (_, k): [number, number, number] => [k % 8, Math.floor(k / 8), k + 1]));
      expect(board.needShuffle()).toBe(true);
      board.shuffle();
      expect(count(board, NANHEE)).toBe(0);
      expect(board.getBlockCount()).toBe(14);
      expect(board.isRemovable()).toBe(true);
    }
  });

  describe('다시 섞을 때의 +15초 타일', () => {
    /** 남은 시간이 time 일 때 한 쌍을 지워, 타일 left 개가 남은 채 막히게 한다. */
    function stuckAt(time: number, left = 12): Board {
      const game = new Mahjong();
      game.play();
      const info = game.getGameInfo();
      info.fromJSON({ ...info.toJSON(), time });
      const rest = Array.from({ length: left }, (_, k): [number, number, number] => [k % 4, Math.floor(k / 4), (k % 4 + Math.floor(k / 4)) % 2 ? 5 : 6]);
      put(game.getBoard(), [...rest, [5, 8, 9], [7, 8, 9]]);
      expect(game.removeBlock(6, 8)).toBe(true);
      return game.getBoard();
    }

    test.each([5, 1])('%i초 남았으면 반드시 한 쌍 이상 나온다', time => {
      for (let i = 0; i < 100; i++) {
        const board = stuckAt(time);
        expect(count(board, BoardProfile.SMALL_TIMER)).toBeGreaterThanOrEqual(2);
        expect(board.getBlockCount()).toBe(14);
        expect(cells(board)).toHaveLength(14);
        expect(board.isRemovable()).toBe(true);
      }
    });

    test.each([6, 30])('%i초 남았으면 일부러 넣지 않는다', time => {
      const without = Array.from({ length: 100 }, () => stuckAt(time)).filter(b => count(b, BoardProfile.SMALL_TIMER) === 0);
      expect(without.length).toBeGreaterThan(50);
    });

    test('10개 이하면 5초 이하여도 전처럼 난희가 나온다', () => {
      const board = stuckAt(3, 8);
      expect(count(board, NANHEE)).toBe(2);
      expect(board.getBlockCount()).toBe(8);
    });

    test('힌트를 눌러 섞일 때도 같다', () => {
      const game = new Mahjong();
      game.play();
      const info = game.getGameInfo();
      info.fromJSON({ ...info.toJSON(), time: 5 });
      put(game.getBoard(), Array.from({ length: 12 }, (_, k): [number, number, number] => [k % 8, Math.floor(k / 8), k + 30]));
      game.updateHint();
      expect(count(game.getBoard(), BoardProfile.SMALL_TIMER)).toBeGreaterThanOrEqual(2);
    });
  });

  test('두는 중에 막히면 저절로 난희가 나온다', () => {
    const game = new Mahjong();
    game.play();
    put(game.getBoard(), [[0, 0, 5], [2, 0, 5], [0, 5, 6], [1, 5, 6]]);
    expect(game.removeBlock(1, 0)).toBe(true);
    expect(count(game.getBoard(), NANHEE)).toBe(2);
    expect(game.getBoard().getBlockCount()).toBe(2);
  });
});

test('보통 판에는 힌트 그림(66)과 난희(67)가 나오지 않는다', () => {
  for (let stage = 1; stage <= 60; stage++) {
    const board = new Board(8, 12, 65);
    board.setStage(stage);
    expect(count(board, 66)).toBe(0);
    expect(count(board, NANHEE)).toBe(0);
  }
});

describe('아이템 타일', () => {
  /** 시간 20, 힌트 3 에서 그 타일 한 쌍을 지운 뒤. */
  function after(type: number): { time: number; hint: number } {
    const game = new Mahjong();
    game.play();
    const info = game.getGameInfo();
    info.fromJSON({ ...info.toJSON(), time: 20, hint: 3 });
    put(game.getBoard(), [[0, 0, type], [2, 0, type]]);
    expect(game.removeBlock(1, 0)).toBe(true);
    return { time: game.getTime(), hint: game.getHintCount() };
  }
  test('보통 타일: 지운 개수만큼 시간이 는다', () => expect(after(5)).toEqual({ time: 22, hint: 3 }));
  test('7번: 하나에 힌트 +1', () => expect(after(7)).toEqual({ time: 22, hint: 5 }));
  test('24번: 하나에 시간 +15', () => expect(after(24)).toEqual({ time: 52, hint: 3 }));
  test('43번: 하나에 시간 +30(최대 60)', () => expect(after(43)).toEqual({ time: 60, hint: 3 }));
  test('2번: 하나에 힌트 +1, 시간 +42(최대 60)', () => expect(after(2)).toEqual({ time: 60, hint: 5 }));
});

describe('타일 그림', () => {
  test('1.0.0 의 그림 68장(난희는 block99.png)은 한 바이트도 바뀌지 않았다', () => {
    const hash = createHash('sha256');
    const names = [...Array.from({ length: 66 }, (_, i) => `block${i}`), 'hint', 'block99'];
    for (const n of names) hash.update(readFileSync(`assets/blocks/${n}.png`));
    expect(hash.digest('hex')).toBe('194a3ae9b32f8d963e57c5b5b22595beead4eb32d7f811820e51289cee8195ea');
    expect(readdirSync('assets/blocks')).toHaveLength(names.length);
  });

  test('더한 타일과 새로 그린 타일마다 그림이 있다', () => {
    const ids = Array.from({ length: BoardProfile.LAST_TILE - BoardProfile.ADDED_FIRST + 1 }, (_, i) => BoardProfile.ADDED_FIRST + i);
    const redrawn = Array.from({ length: 65 }, (_, i) => i + 1).filter(i => !OLD_ART.includes(i));
    expect(readdirSync('assets/tiles').sort()).toEqual([...redrawn, ...ids].map(i => `${i}.webp`).sort());
  });
});

describe('타일 목록', () => {
  test('1.0.0 의 타일 65종이 모두 남아 있고 35종이 더해졌다', () => {
    const all = [...ITEM_TILES, ...PLAIN_TILES].sort((a, b) => a - b);
    expect(all.slice(0, 65)).toEqual(Array.from({ length: 65 }, (_, i) => i + 1));
    expect(all.slice(65)).toEqual(Array.from({ length: 35 }, (_, i) => i + 68));
  });

  test('아이템 타일은 정해진 몫만큼 나온다', () => {
    const board = new Board(8, 12, 65);
    let items = 0, all = 0;
    for (let stage = 1; stage <= 600; stage++) {
      board.setStage(stage);
      for (const t of cells(board)) { all++; if (ITEM_TILES.includes(t)) items++; }
    }
    expect(items / all).toBeGreaterThan(GAME_RULES.itemShare * 0.85);
    expect(items / all).toBeLessThan(GAME_RULES.itemShare * 1.15);
  });

  test('모든 타일이 언젠가는 나온다', () => {
    const seen = new Set<number>();
    const board = new Board(8, 12, 65);
    for (let stage = 1; stage <= 300; stage++) { board.setStage(stage); cells(board).forEach(t => seen.add(t)); }
    expect([...seen].sort((a, b) => a - b)).toEqual([...ITEM_TILES, ...PLAIN_TILES].sort((a, b) => a - b));
  });

  test('1.0.0 저장에서 이어도 다음 판에는 새 타일이 나온다', () => {
    const game = new Mahjong();
    game.fromJSON(JSON.parse(JSON.stringify(SAVE_V1_PLAYING)));
    const seen = new Set<number>();
    for (let i = 0; i < 100; i++) { game.newGame(); game.getBoard().setStage(20); cells(game.getBoard()).forEach(t => seen.add(t)); }
    expect([...seen].some(t => t >= 68)).toBe(true);
  });
});
