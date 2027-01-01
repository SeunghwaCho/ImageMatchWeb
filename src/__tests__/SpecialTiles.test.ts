// 특수 상황에서만 나오는 타일과 아이템 타일의 지금 동작을 고정한다. 구조를 바꾸거나 타일을 더해도 그대로여야 한다.
import { Board } from '../game/Board';
import { Mahjong } from '../game/Mahjong';

const NANHEE = 67;
const cells = (b: Board): number[] => b.getBoard().flat().filter(t => t !== 0);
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
