import { GameSession } from '../game/GameSession';
import { GameStateType } from '../game/GameState';
import { Mahjong } from '../game/Mahjong';
import { SAVE_V1_NANHEE, SAVE_V1_PLAYING } from './fixtures/save-v1';

function playing(tiles: [number, number, number][]): GameSession {
  const s = new GameSession();
  s.dispatch({ type: 'PLAY' });
  const board = s.model.getBoard();
  board.getBoard().forEach(row => row.fill(0));
  for (const [x, y, type] of tiles) board.getBoard()[y][x] = type;
  (board as any).blockCount = tiles.length;
  return s;
}
/** 시드가 같으면 같은 수열(mulberry32). */
function seeded(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('GameSession', () => {
  test('짝을 지우면 matched, 마지막 짝이면 finish 가 이긴 것으로 만든다', () => {
    const s = playing([[0, 0, 5], [2, 0, 5]]);
    expect(s.finish()).toEqual([]);
    expect(s.dispatch({ type: 'REMOVE', x: 1, y: 0 })).toEqual([{
      t: 'matched', x: 1, y: 0, cleared: true, scoreGain: 320, timeGain: 0, hintGain: 0,
      blocks: expect.arrayContaining([{ x: 0, y: 0, type: 5 }, { x: 2, y: 0, type: 5 }]),
    }]);
    expect(s.finish()).toEqual([{ t: 'state', state: GameStateType.END }]);
  });

  test('실제로 는 시간과 힌트를 알린다', () => {
    const s = playing([[0, 0, 2], [2, 0, 2]]);
    const info = s.model.getGameInfo();
    info.fromJSON({ ...info.toJSON(), time: 25 });
    expect(s.dispatch({ type: 'REMOVE', x: 1, y: 0 })[0]).toMatchObject({ t: 'matched', timeGain: 35, hintGain: 2 });
  });

  test('막혀서 난희가 나오면 알린다', () => {
    const s = playing([[0, 0, 5], [2, 0, 5], [0, 5, 6], [1, 5, 6]]);
    const events = s.dispatch({ type: 'REMOVE', x: 1, y: 0 });
    expect(events.map(e => e.t)).toEqual(['matched', 'reshuffled']);
    expect(events[1]).toMatchObject({ t: 'reshuffled', nanhee: true });
    const { before } = events[1] as { before: number[][] };
    expect(before.flat().filter(t => t)).toEqual([6, 6]);
  });

  test('막히지 않으면 reshuffled 가 없고, 틀리면 missed 이며 시간이 1 준다', () => {
    const s = playing([[0, 0, 5], [2, 0, 5], [0, 5, 6], [2, 5, 6]]);
    const time = s.model.getTime();
    expect(s.dispatch({ type: 'REMOVE', x: 5, y: 9 })).toEqual([{ t: 'missed', x: 5, y: 9 }]);
    expect(s.model.getTime()).toBe(time - 1);
    expect(s.dispatch({ type: 'REMOVE', x: 1, y: 0 }).map(e => e.t)).toEqual(['matched']);
  });

  test('때가 아닌 행동은 아무 일도 하지 않는다', () => {
    const s = new GameSession();
    for (const type of ['PAUSE', 'RESUME', 'WIN_CONTINUE', 'HINT'] as const) expect(s.dispatch({ type })).toEqual([]);
    expect(s.dispatch({ type: 'REMOVE', x: 0, y: 0 })).toEqual([]);
    expect(s.tick()).toEqual([]);
    expect(s.state).toBe(GameStateType.IDLE);
  });

  test('시간: 5초부터 알리고 0이면 게임 오버', () => {
    const s = playing([[0, 0, 5], [2, 0, 5]]);
    const info = s.model.getGameInfo();
    info.fromJSON({ ...info.toJSON(), time: 7 });
    const seen = Array.from({ length: 7 }, () => s.tick()).flat();
    expect(seen).toEqual([
      ...[5, 4, 3, 2, 1].map(time => ({ t: 'timeLow', time })),
      { t: 'state', state: GameStateType.GAMEOVER },
    ]);
  });

  test('도전은 최고 스테이지에서 시작한다', () => {
    const s = new GameSession();
    expect(s.canChallenge).toBe(false);
    s.restore(SAVE_V1_PLAYING);
    expect(s.canChallenge).toBe(true);
    s.dispatch({ type: 'PAUSE' });
    s.dispatch({ type: 'CHALLENGE' });
    expect(s.model.getStage()).toBe(SAVE_V1_PLAYING.gameInfo.highState);
    expect(s.model.getHighScore()).toBe(SAVE_V1_PLAYING.gameInfo.highScore);
  });

  test('restore 가 실패하면 하던 게임이 그대로다', () => {
    const s = new GameSession();
    const before = JSON.stringify(s.toJSON());
    expect(() => s.restore({ gameInfo: {}, board: null, state: 2 })).toThrow();
    expect(JSON.stringify(s.toJSON())).toBe(before);
  });

  test('마지막 짝의 연출 중에 닫힌 저장은 이긴 것으로 이어진다', () => {
    const s = playing([[0, 0, 5], [2, 0, 5]]);
    s.dispatch({ type: 'REMOVE', x: 1, y: 0 });
    const next = new GameSession();
    next.restore(JSON.parse(JSON.stringify(s.toJSON())));
    expect(next.state).toBe(GameStateType.END);
  });

  test('난수가 같으면 판도 같다', () => {
    const make = (): object => {
      const g = new Mahjong(undefined, 8, 12, 65, seeded(7));
      g.newGame();
      return g.toJSON();
    };
    expect(make()).toEqual(make());
  });

  test('난희가 있는 1.0.0 저장을 이어서 끝까지 둘 수 있다', () => {
    const s = new GameSession();
    s.restore(SAVE_V1_NANHEE);
    for (let n = 0; n < 200 && !s.model.isFinishGame(); n++) {
      outer: for (let y = 0; y < 12; y++) for (let x = 0; x < 8; x++) {
        if (s.model.previewRemovableBlocks(x, y).length) { s.dispatch({ type: 'REMOVE', x, y }); break outer; }
      }
    }
    expect(s.finish()).toEqual([{ t: 'state', state: GameStateType.END }]);
  });
});
