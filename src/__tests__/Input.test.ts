import { GameStateType, GameStateValue } from '../game/GameState';
import { AppCommand } from '../input/Command';
import { InputRouter } from '../input/InputRouter';
import { buttonsFor, cellAt, computeLayout } from '../ui/Layout';

const SIZES: [string, number, number][] = [
  ['폴드 접힘', 360, 840], ['폴드 펼침', 884, 1104], ['FHD 가로', 1920, 1080], ['FHD 세로', 1080, 1920], ['전화기 가로', 740, 360],
];
const STATES = [GameStateType.IDLE, GameStateType.PLAY, GameStateType.PAUSE, GameStateType.END, GameStateType.GAMEOVER];

describe('Layout', () => {
  test.each(SIZES)('%s: 모든 단추가 화면 안에 있고 겹치지 않는다', (_n, w, h) => {
    const l = computeLayout(w, h);
    for (const state of STATES) {
      const list = buttonsFor(state, l, true);
      for (const b of list) {
        expect(b.x).toBeGreaterThanOrEqual(0);
        expect(b.y).toBeGreaterThanOrEqual(0);
        expect(b.x + b.w).toBeLessThanOrEqual(w);
        expect(b.y + b.h).toBeLessThanOrEqual(h);
        for (const o of list) {
          if (o !== b) expect(b.x + b.w <= o.x || o.x + o.w <= b.x || b.y + b.h <= o.y || o.y + o.h <= b.y).toBe(true);
        }
      }
    }
  });

  test('칸의 가운데를 누르면 그 칸이다. 판 밖은 null', () => {
    const l = computeLayout(884, 1104);
    for (const [x, y] of [[0, 0], [7, 11], [3, 5]]) {
      expect(cellAt(l, { x: l.startX + (x + 0.5) * l.blockSize, y: l.startY + (y + 0.5) * l.blockSize })).toEqual({ x, y });
    }
    expect(cellAt(l, { x: l.endX, y: l.startY })).toBeNull();
    expect(cellAt(l, { x: l.startX, y: l.startY - 1 })).toBeNull();
  });

  test('도전 단추는 최고 스테이지가 2 이상일 때만 있다', () => {
    const l = computeLayout(884, 1104);
    const ids = (c: boolean): string[] => buttonsFor(GameStateType.PAUSE, l, c).map(b => b.id);
    expect(ids(false)).not.toContain('challenge');
    expect(ids(true)).toContain('challenge');
  });
});

describe('InputRouter', () => {
  const layout = computeLayout(884, 1104);
  let state: GameStateValue;
  let sent: AppCommand[];
  let router: InputRouter;
  beforeEach(() => {
    state = GameStateType.PLAY;
    sent = [];
    router = new InputRouter(() => ({ state, layout, buttons: buttonsFor(state, layout, true) }), c => sent.push(c));
  });
  const tap = (x: number, y: number, dx = 0): void => {
    router.emit({ t: 'down', x, y });
    router.emit({ t: 'up', x: x + dx, y });
  };
  const center = (id: string): [number, number] => {
    const b = buttonsFor(state, layout, true).find(k => k.id === id)!;
    return [b.x + b.w / 2, b.y + b.h / 2];
  };

  test('판을 누르면 그 칸, 단추를 누르면 그 명령', () => {
    tap(layout.startX + layout.blockSize * 2.5, layout.startY + layout.blockSize * 4.5);
    tap(...center('hint'));
    tap(...center('pause'));
    expect(sent).toEqual([{ type: 'REMOVE', x: 2, y: 4 }, { type: 'HINT' }, { type: 'PAUSE' }]);
  });

  test('탭을 옮겼다 돌아온 뒤처럼 상태가 밖에서 바뀌어도 첫 터치가 먹는다', () => {
    state = GameStateType.PAUSE;
    tap(...center('resume'));
    expect(sent).toEqual([{ type: 'RESUME' }]);
  });

  test('이긴 화면은 아무 데나 눌러도 넘어간다', () => {
    state = GameStateType.END;
    tap(3, 3);
    expect(sent).toEqual([{ type: 'WIN_CONTINUE' }]);
  });

  test('멀리 끌거나, 취소되거나, 막혀 있으면 누른 것이 아니다', () => {
    const [x, y] = center('pause');
    tap(x, y, -layout.blockSize * 2);
    router.emit({ t: 'down', x, y }); router.emit({ t: 'cancel' }); router.emit({ t: 'up', x, y });
    router.blocked = true;
    tap(x, y);
    expect(sent).toEqual([]);
  });
});
