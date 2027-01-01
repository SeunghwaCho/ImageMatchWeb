import { GameSession } from '../game/GameSession';
import { GameStateType } from '../game/GameState';
import { Mahjong } from '../game/Mahjong';
import { stageLevel } from '../game/levels';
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
describe('GameSession', () => {
  test('짝을 지우면 matched, 마지막 짝이면 finish 가 이긴 것으로 만든다', () => {
    const s = playing([[0, 0, 5], [2, 0, 5]]);
    expect(s.finish()).toEqual([]);
    expect(s.dispatch({ type: 'REMOVE', x: 1, y: 0 })).toEqual([{
      t: 'matched', x: 1, y: 0, cleared: true, scoreGain: 320, timeGain: 0, hintGain: 0, ice: [], melted: [],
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

  test('지나온 스테이지를 골라 할 수 있다. 아직 못 간 데는 안 된다', () => {
    const s = new GameSession();
    expect(s.dispatch({ type: 'STAGE', stage: 2 })).toEqual([]);
    s.restore(SAVE_V1_PLAYING);
    const { highState, highScore, previousScore } = SAVE_V1_PLAYING.gameInfo;
    expect(s.dispatch({ type: 'STAGE', stage: highState + 1 })).toEqual([]);
    expect(s.state).toBe(GameStateType.PLAY);
    // 하던 스테이지면 그 스테이지를 시작할 때로 돌아간다
    expect(s.dispatch({ type: 'STAGE', stage: highState })).toEqual([{ t: 'state', state: GameStateType.IDLE }]);
    expect([s.model.getStage(), s.model.getScore()]).toEqual([highState, previousScore]);
    // 다른 스테이지면 점수는 0부터이고, 최고 기록과 지나온 데는 그대로다
    s.dispatch({ type: 'STAGE', stage: 3 });
    const now = (): unknown => [s.model.getStage(), s.model.getScore(), s.model.getHighScore(), s.model.getGameInfo().getHighStage()];
    expect(now()).toEqual([3, 0, highScore, highState]);
    s.dispatch({ type: 'PLAY' });
    s.dispatch({ type: 'TRY_AGAIN' });
    expect(now()).toEqual([3, 0, highScore, highState]);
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

  test('얼음은 옆에서 짝을 지우면 깨지고, 깨진 것을 알린다. 얼음 칸을 누르면 틀린 것이다', () => {
    const s = playing([[0, 0, 5], [2, 0, 5], [0, 5, 6], [2, 5, 6], [0, 9, 7], [2, 9, 7]]);
    const board = s.model.getBoard();
    board.fromJSON({ ...board.toJSON(), ice: [[1, 1], [1, 5], [7, 11]] });
    expect(s.dispatch({ type: 'REMOVE', x: 1, y: 5 })).toEqual([{ t: 'missed', x: 1, y: 5 }]);
    const events = s.dispatch({ type: 'REMOVE', x: 1, y: 0 });
    expect(events.map(e => e.t)).toEqual(['matched']);
    expect(events[0]).toMatchObject({ melted: [{ x: 1, y: 1 }], ice: [{ x: 1, y: 1 }, { x: 1, y: 5 }, { x: 7, y: 11 }] });
    expect(board.getIce()).toEqual([{ x: 1, y: 5 }, { x: 7, y: 11 }]);
  });

  test('얼음 때문에만 막혀도 다시 섞이고 얼음은 녹는다', () => {
    const s = playing([[0, 0, 5], [2, 0, 5], [0, 5, 6], [2, 5, 6]]);
    const board = s.model.getBoard();
    board.fromJSON({ ...board.toJSON(), ice: [[1, 5]] });
    expect(s.dispatch({ type: 'REMOVE', x: 1, y: 0 }).map(e => e.t)).toEqual(['matched', 'reshuffled']);
    expect(board.getIce()).toEqual([]);
    expect(board.isRemovable()).toBe(true);
  });

  test('돌과 얼음이 있는 판도 저장했다가 그대로 이어진다', () => {
    const s = new GameSession(() => new Mahjong(undefined, undefined, undefined, undefined, undefined, () => stageLevel(50)));
    s.dispatch({ type: 'PLAY' });
    const next = new GameSession();
    next.restore(JSON.parse(JSON.stringify(s.toJSON())));
    expect(next.toJSON()).toEqual(s.toJSON());
    expect(next.model.getBoard().getIce().length).toBeGreaterThan(0);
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
