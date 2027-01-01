import { GameStateType, GameStateValue } from '../game/GameState';
import { AppCommand } from '../input/Command';
import { InputRouter } from '../input/InputRouter';
import { PadReader, PadSnapshot, REPEAT_EVERY, REPEAT_FIRST, isStandardPad } from '../input/PadReader';
import { keyCommand } from '../input/devices/keyboard';
import { buttonsFor, cellAt, computeLayout, exitButtons, menuHead } from '../ui/Layout';

const SIZES: [string, number, number][] = [
  ['폴드 접힘', 360, 840], ['폴드 펼침', 884, 1104], ['FHD 가로', 1920, 1080], ['FHD 세로', 1080, 1920], ['전화기 가로', 740, 360],
];
/** 앱 안에서는 나가기 단추가 있다. */
const PLACES = SIZES.flatMap(([n, w, h]): [string, number, number, boolean][] => [[n, w, h, false], [`${n}, 앱`, w, h, true]]);
const STATES = [GameStateType.IDLE, GameStateType.PLAY, GameStateType.PAUSE, GameStateType.END, GameStateType.GAMEOVER];

describe('Layout', () => {
  test.each(PLACES)('%s: 모든 단추가 화면 안에 있고 겹치지 않는다', (_n, w, h, app) => {
    const l = computeLayout(w, h, app);
    for (const state of STATES) {
      const list = buttonsFor(state, l);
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

  test.each(PLACES)('%s: 판과 시간 막대와 점수 자리가 화면 안에 있고 겹치지 않는다', (_n, w, h, app) => {
    const l = computeLayout(w, h, app);
    const board = { x: l.startX, y: l.startY, w: l.endX - l.startX, h: l.endY - l.startY };
    const all = [board, l.timer, l.info, ...buttonsFor(GameStateType.PLAY, l)];
    for (const r of all) {
      expect(Math.min(r.x, r.y)).toBeGreaterThanOrEqual(0);
      expect(r.x + r.w).toBeLessThanOrEqual(w);
      expect(r.y + r.h).toBeLessThanOrEqual(h);
      for (const o of all) if (o !== r) expect(r.x + r.w <= o.x || o.x + o.w <= r.x || r.y + r.h <= o.y || o.y + o.h <= r.y).toBe(true);
    }
  });

  test('가로로 넓으면 점수와 단추를 옆에 두어 판을 키운다', () => {
    expect(SIZES.map(([, w, h]) => computeLayout(w, h).wide)).toEqual([false, false, true, false, true]);
    const l = computeLayout(1920, 1080);
    expect(l.endY - l.startY).toBeGreaterThan(1080 * 0.9);
  });

  test('메뉴의 제목 자리는 화면 안에 있고 단추와 겹치지 않는다', () => {
    for (const [, w, h] of SIZES) {
      const l = computeLayout(w, h);
      for (const state of STATES.filter(s => s !== GameStateType.PLAY)) {
        const list = buttonsFor(state, l);
        const head = menuHead(state, l, list);
        expect(head.y).toBeGreaterThanOrEqual(0);
        expect(head.y + head.h).toBeLessThanOrEqual(list[0].y + 0.01);
      }
    }
  });

  test.each(SIZES)('%s: 나가기 단추는 앱에서만, 모든 화면의 오른쪽 위 같은 자리에 있다', (_n, w, h) => {
    const l = computeLayout(w, h, true);
    for (const state of STATES) for (const daily of [false, true]) {
      expect(buttonsFor(state, computeLayout(w, h), daily).some(b => b.id === 'exit')).toBe(false);
      const exit = buttonsFor(state, l, daily).find(b => b.id === 'exit')!;
      expect(exit).toMatchObject({ ...l.door, command: { type: 'EXIT', to: 'ask' } });
      expect(exit.hit!.w).toBeGreaterThanOrEqual(44);
      expect(exit.x + exit.w / 2).toBeGreaterThan(w * 0.75);
      expect(exit.y + exit.h / 2).toBeLessThan(h * 0.2);
    }
    // 판은 그대로다
    expect({ ...l, door: null, info: null }).toEqual({ ...computeLayout(w, h), info: null });
  });

  test('칸의 가운데를 누르면 그 칸이다. 판 밖은 null', () => {
    const l = computeLayout(884, 1104);
    for (const [x, y] of [[0, 0], [7, 11], [3, 5]]) {
      expect(cellAt(l, { x: l.startX + (x + 0.5) * l.blockSize, y: l.startY + (y + 0.5) * l.blockSize })).toEqual({ x, y });
    }
    expect(cellAt(l, { x: l.endX, y: l.startY })).toBeNull();
    expect(cellAt(l, { x: l.startX, y: l.startY - 1 })).toBeNull();
  });

  test('오늘의 퍼즐에는 스테이지의 일을 하는 단추가 없고, 언제든 돌아갈 수 있다', () => {
    const l = computeLayout(884, 1104);
    for (const state of STATES.filter(s => s !== GameStateType.PLAY)) {
      const ids = buttonsFor(state, l, true).map(b => b.id);
      expect(ids).toContain('leave');
      for (const id of ['newgame', 'win', 'stages', 'daily']) expect(ids).not.toContain(id);
      // 스테이지에서는 멈춘 화면에만 있다
      expect(buttonsFor(state, l).some(b => b.id === 'leave')).toBe(state === GameStateType.PAUSE);
    }
  });

  test.each(PLACES)('%s: 첫 화면과 멈춘 화면에서 아래로 가면 한 줄씩 내려간다', (_n, w, h, app) => {
    const l = computeLayout(w, h, app);
    for (const state of [GameStateType.IDLE, GameStateType.PAUSE]) {
      const buttons = buttonsFor(state, l), rows = [...new Set(buttons.filter(b => b.id !== 'exit').map(b => b.y))];
      const r = new InputRouter(() => ({ state, layout: l, buttons }), () => undefined);
      r.emit({ t: 'move', dx: 0, dy: 1 }); // 처음에는 커서가 보이기만 한다
      for (const y of rows) {
        expect(r.cursorRect!.y).toBe(y);
        r.emit({ t: 'move', dx: 0, dy: 1 });
      }
    }
  });

  test('멈춰 둔 판이 있는 첫 화면에서는 시작 대신 이어 하기다', () => {
    const l = computeLayout(360, 840), first = (going: boolean) => buttonsFor(GameStateType.IDLE, l, false, going);
    expect(first(false)[0]).toMatchObject({ id: 'start', command: { type: 'PLAY' } });
    expect(first(true)[0]).toMatchObject({ id: 'resume', command: { type: 'RESUME' }, primary: true });
    expect(first(true).slice(1)).toEqual(first(false).slice(1));
  });

  test('나가기를 물을 때 첫 화면으로 가는 단추는 첫 화면이 아닌 데서만 있다', () => {
    const l = computeLayout(360, 840, true);
    expect(exitButtons(l, true).map(b => b.command)).toEqual([{ type: 'EXIT', to: 'stay' }, { type: 'HOME' }, { type: 'EXIT', to: 'leave' }]);
    expect(exitButtons(l, false).map(b => b.id)).toEqual(['exit-stay', 'exit-leave']);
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
    router = new InputRouter(() => ({ state, layout, buttons: buttonsFor(state, layout) }), c => { if (c.type !== 'CURSOR_MOVED') sent.push(c); });
  });
  const tap = (x: number, y: number, dx = 0): void => {
    router.emit({ t: 'down', x, y });
    router.emit({ t: 'up', x: x + dx, y });
  };
  const center = (id: string): [number, number] => {
    const b = buttonsFor(state, layout).find(k => k.id === id)!;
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
    tap(...center('again'));
    expect(sent[1]).toEqual({ type: 'TRY_AGAIN' });
  });

  test('멀리 끌거나, 취소되거나, 막혀 있으면 누른 것이 아니다', () => {
    const [x, y] = center('pause');
    tap(x, y, -layout.blockSize * 2);
    router.emit({ t: 'down', x, y }); router.emit({ t: 'cancel' }); router.emit({ t: 'up', x, y });
    router.blocked = true;
    tap(x, y);
    expect(sent).toEqual([]);
  });

  test('연출 중에 고른 칸은 끝나자마자 한 번 이어진다. 마지막 것만 남는다', () => {
    const at = (x: number, y: number): [number, number] =>
      [layout.startX + layout.blockSize * (x + 0.5), layout.startY + layout.blockSize * (y + 0.5)];
    router.blocked = true;
    tap(...at(1, 1)); tap(...at(2, 3));
    router.blocked = false;
    expect(sent).toEqual([{ type: 'REMOVE', x: 2, y: 3 }]);
    router.blocked = true;
    tap(...at(1, 1));
    state = GameStateType.END;
    router.blocked = false;
    expect(sent).toHaveLength(1);
  });

  test('누르고 있는 칸을 알려 준다', () => {
    router.emit({ t: 'down', x: layout.startX + 1, y: layout.startY + 1 });
    expect(router.pressedRect).toMatchObject({ x: layout.startX, y: layout.startY, w: layout.blockSize });
    router.emit({ t: 'cancel' });
    expect(router.pressedRect).toBeNull();
  });

  const move = (dx: number, dy: number, n = 1): void => { for (let i = 0; i < n; i++) router.emit({ t: 'move', dx, dy }); };

  test('커서: 첫 움직임은 보여 주기만 하고, 그다음부터 옮긴다', () => {
    expect(router.cursorRect).toBeNull();
    move(1, 0);
    const first = router.cursorRect!;
    move(1, 0);
    expect(router.cursorRect!.x).toBe(first.x + layout.blockSize);
    router.emit({ t: 'press' });
    expect(sent).toEqual([{ type: 'REMOVE', x: 4, y: 5 }]);
  });

  test('커서가 안 보일 때 누르면 커서만 나온다(시간을 잃지 않는다)', () => {
    router.emit({ t: 'press' });
    expect(sent).toEqual([]);
    expect(router.cursorRect).not.toBeNull();
  });

  test('커서는 판 밖으로 나가지 않고, 맨 아래에서 단추로 내려갔다 돌아온다', () => {
    move(-1, 0, 20); move(0, -1, 20);
    expect(router.cursorRect).toMatchObject({ x: layout.startX, y: layout.startY });
    move(1, 0, 20); move(0, 1, 12);
    router.emit({ t: 'press' });
    move(-1, 0);
    router.emit({ t: 'press' });
    move(0, -1);
    router.emit({ t: 'press' });
    expect(sent).toEqual([{ type: 'PAUSE' }, { type: 'HINT' }, { type: 'REMOVE', x: 4, y: 11 }]);
  });

  test('넓은 화면에서는 맨 오른쪽에서 옆의 단추로 갔다 돌아온다', () => {
    const wide = computeLayout(1920, 1080);
    const got: AppCommand[] = [];
    const r = new InputRouter(() => ({ state, layout: wide, buttons: buttonsFor(state, wide) }), c => { if (c.type !== 'CURSOR_MOVED') got.push(c); });
    const go = (dx: number, dy: number, n = 1): void => { for (let i = 0; i < n; i++) r.emit({ t: 'move', dx, dy }); };
    go(0, 1, 20); // 맨 아래에서 더 내려가지 않는다
    r.emit({ t: 'press' });
    go(1, 0, 20);
    go(0, -1, 5);
    for (let i = 0; i < 3; i++) { r.emit({ t: 'press' }); go(0, 1); }
    go(-1, 0);
    r.emit({ t: 'press' });
    expect(got).toMatchObject([{ type: 'REMOVE', x: 3, y: 11 }, { type: 'PAUSE' }, { type: 'HINT' }, { type: 'MUTE_TOGGLE' }, { type: 'REMOVE', x: 7 }]);
  });

  test.each([
    ['시작', GameStateType.IDLE, 'PLAY'], ['일시정지', GameStateType.PAUSE, 'RESUME'],
    ['이김', GameStateType.END, 'WIN_CONTINUE'], ['게임 오버', GameStateType.GAMEOVER, 'TRY_AGAIN'],
  ])('%s 화면에서 그냥 누르면 앞으로 가는 단추다', (_n, st, type) => {
    state = st as GameStateValue;
    router.emit({ t: 'press' });
    expect(sent).toEqual([{ type }]);
  });

  test.each(PLACES)('%s: 모든 화면의 모든 단추에 글쇠만으로 갈 수 있다', (_n, w, h, app) => {
    const layout = computeLayout(w, h, app);
    for (const st of STATES) {
      state = st;
      const want = buttonsFor(st, layout).map(b => b.id);
      // 길마다 처음부터 다시 걸어 닿는 곳을 모두 찾는다
      const walk = (path: number[]): string => {
        const r = new InputRouter(() => ({ state, layout, buttons: buttonsFor(state, layout) }), () => undefined);
        if (st === GameStateType.PLAY) for (let i = 0; i < 9; i++) r.emit({ t: 'move', dx: layout.wide ? 1 : 0, dy: layout.wide ? 0 : 1 });
        else r.emit({ t: 'move', dx: 0, dy: -1 });
        for (const m of path) r.emit({ t: 'move', dx: [1, 0, -1, 0][m], dy: [0, 1, 0, -1][m] });
        const at = r.cursorRect!;
        return buttonsFor(st, layout).find(b => b.x === at.x && b.y === at.y)?.id ?? 'board';
      };
      const seen = new Set([walk([])]);
      const queue: number[][] = [[]];
      for (let path = queue.shift(); path; path = queue.shift()) {
        for (const m of [0, 1, 2, 3]) {
          const id = walk([...path, m]);
          if (!seen.has(id) && id !== 'board') { seen.add(id); queue.push([...path, m]); }
        }
      }
      expect(want.filter(id => !seen.has(id))).toEqual([]);
    }
  });

  test('이긴 화면은 아무 데나 눌러도 넘어가지만, 나가기 단추는 나가기다', () => {
    const l = computeLayout(412, 860, true), got: AppCommand[] = [];
    const r = new InputRouter(() => ({ state: GameStateType.END, layout: l, buttons: buttonsFor(GameStateType.END, l) }), c => got.push(c));
    const at = { x: l.door!.x + l.door!.w / 2, y: l.door!.y + l.door!.h / 2 };
    for (const p of [at, { x: 5, y: 300 }]) { r.emit({ t: 'down', ...p }); r.emit({ t: 'up', ...p }); }
    expect(got).toEqual([{ type: 'EXIT', to: 'ask' }, { type: 'WIN_CONTINUE' }]);
  });

  test('세로 화면의 판에서 맨 위 칸에서 위로 가면 나가기, 아래로 가면 판으로 돌아온다', () => {
    const l = computeLayout(412, 860, true);
    const r = new InputRouter(() => ({ state: GameStateType.PLAY, layout: l, buttons: buttonsFor(GameStateType.PLAY, l) }), () => undefined);
    for (let i = 0; i < 7; i++) r.emit({ t: 'move', dx: 0, dy: -1 });
    expect(r.cursorRect).toMatchObject(l.door!);
    r.emit({ t: 'move', dx: 0, dy: 1 });
    expect(r.cursorRect).toMatchObject({ y: l.startY, w: l.blockSize });
  });

  test('화면을 누르면 커서가 사라진다', () => {
    move(1, 0);
    router.emit({ t: 'down', x: 1, y: 1 });
    expect(router.cursorRect).toBeNull();
  });

  test('연출 중에는 커서만 움직인다', () => {
    move(1, 0);
    const from = router.cursorRect!.x;
    router.blocked = true;
    move(1, 0);
    router.emit({ t: 'press' }); router.emit({ t: 'pause' }); router.emit({ t: 'hint' });
    expect(router.cursorRect!.x).toBe(from + layout.blockSize);
    expect(sent).toEqual([]);
  });

  test('일시정지 글쇠는 오가고, 다른 화면에서는 아무 일도 없다', () => {
    router.emit({ t: 'pause' });
    state = GameStateType.PAUSE; router.emit({ t: 'pause' }); router.emit({ t: 'hint' });
    state = GameStateType.GAMEOVER; router.emit({ t: 'pause' });
    expect(sent).toEqual([{ type: 'PAUSE' }, { type: 'RESUME' }]);
  });
});

test('글쇠: 누르고 있으면 옮기기만 되풀이된다', () => {
  expect(keyCommand('ArrowLeft', true)).toEqual({ t: 'move', dx: -1, dy: 0 });
  expect(keyCommand('Space', false)).toEqual({ t: 'press' });
  expect(keyCommand('Space', true)).toBeNull();
  expect(keyCommand('KeyQ', false)).toBeNull();
});

describe('PadReader', () => {
  const snap = (on: number[] = [], axes = [0, 0]): PadSnapshot =>
    ({ buttons: Array.from({ length: 17 }, (_, i) => on.includes(i)), axes });
  const RIGHT = { t: 'move', dx: 1, dy: 0 };

  test('단추는 눌린 순간 한 번만', () => {
    const r = new PadReader(snap(), 0);
    expect(r.read(snap([0]), 10)).toEqual([{ t: 'press' }]);
    expect(r.read(snap([0]), 2000)).toEqual([]);
    expect(r.read(snap([1, 2]), 2010)).toEqual([{ t: 'pause' }, { t: 'hint' }]);
  });
  test('패드를 깨운 단추는 입력이 아니다', () => {
    expect(new PadReader(snap([0]), 0).read(snap([0]), 10)).toEqual([]);
  });
  test('방향은 누르고 있으면 되풀이되고, 스틱도 같다', () => {
    for (const held of [snap([15]), snap([], [0.9, 0.2])]) {
      const r = new PadReader(snap(), 0);
      expect(r.read(held, 0)).toEqual([RIGHT]);
      expect(r.read(held, REPEAT_FIRST - 1)).toEqual([]);
      expect(r.read(held, REPEAT_FIRST)).toEqual([RIGHT]);
      expect(r.read(held, REPEAT_FIRST + REPEAT_EVERY)).toEqual([RIGHT]);
      expect(r.read(snap(), REPEAT_FIRST + REPEAT_EVERY + 1)).toEqual([]);
    }
  });
  test('스틱이 살짝 흔들리는 것은 무시하고, 표준 배치만 읽는다', () => {
    expect(new PadReader(snap(), 0).read(snap([], [0.3, -0.4]), 10)).toEqual([]);
    expect(isStandardPad('standard')).toBe(true);
    expect(isStandardPad('')).toBe(false);
  });
});
