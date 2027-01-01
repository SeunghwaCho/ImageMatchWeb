import { existsSync } from 'fs';
import { join } from 'path';
import { legacyRecord } from '../app/native';
import { CharacterScreen } from '../character/CharacterScreen';
import { MOODS, PEOPLE, firstRoster, pick, pickedOne, readRoster } from '../character/roster';
import { GameSession } from '../game/GameSession';
import { GameStateType } from '../game/GameState';
import { InputRouter, InputView } from '../input/InputRouter';
import { buttonsFor, computeLayout, exitButtons, menuHead, menuPicture, playFace, settingButtons, Rect } from '../ui/Layout';

const SIZES: [string, number, number][] = [
  ['폴드 접힘', 360, 840], ['폴드 펼침', 884, 1104], ['FHD 가로', 1920, 1080], ['FHD 세로', 1080, 1920], ['전화기 가로', 740, 360],
  ['작은 전화기', 360, 640], ['탭 가로', 1205, 753], ['탭 세로', 753, 1205], ['S25 세로', 412, 860], ['S25 가로', 860, 412],
];
const inside = (r: Rect, w: number, h: number): void => {
  expect(r.x).toBeGreaterThanOrEqual(0);
  expect(r.y).toBeGreaterThanOrEqual(0);
  expect(r.x + r.w).toBeLessThanOrEqual(w + 0.01);
  expect(r.y + r.h).toBeLessThanOrEqual(h + 0.01);
};
const apart = (list: Rect[]): void => {
  for (const a of list) for (const b of list) {
    if (a !== b) expect(a.x + a.w <= b.x + 0.01 || b.x + b.w <= a.x + 0.01 || a.y + a.h <= b.y + 0.01 || b.y + b.h <= a.y + 0.01).toBe(true);
  }
};

describe('고르기', () => {
  test('있는 사람만 고를 수 있다', () => {
    const r = firstRoster();
    expect(pickedOne(pick(r, 'jihee')).id).toBe('jihee');
    expect(pick(r, 'nobody')).toBe(r);
  });

  test('저장한 그대로 돌아오고, 이상하면 첫 사람이다', () => {
    expect(readRoster(JSON.parse(JSON.stringify(pick(firstRoster(), 'dongsu'))))).toEqual({ picked: 'dongsu' });
    for (const v of [null, undefined, 3, 'x', [], {}, { picked: 7 }]) expect(readRoster(v)).toEqual(firstRoster());
  });

  test('사진으로 더한 사람이 든 옛 저장도 읽는다', () => {
    const added = [{ id: 'my-1', name: '엄마', picture: 'data:image/webp;base64,UklGRg==' }];
    expect(readRoster({ picked: 'my-1', added })).toEqual(firstRoster());
    expect(readRoster({ picked: 'jihee', added })).toEqual({ picked: 'jihee' });
  });
});

test('사람마다 세 표정의 그림이 있다', () => {
  for (const { id } of PEOPLE) for (const m of MOODS) expect(existsSync(join(__dirname, `../../assets/characters/${id}_${m}.webp`))).toBe(true);
});

describe('고르는 화면', () => {
  test.each(SIZES)('%s: 단추가 화면 안에 있고 겹치지 않고 누를 만하다', (_n, w, h) => {
    const list = new CharacterScreen().buttons(w, h);
    for (const b of list) {
      inside(b, w, h);
      expect(Math.min(b.w, b.h)).toBeGreaterThanOrEqual(43);
    }
    apart(list);
    expect(list).toHaveLength(PEOPLE.length + 1);
  });

  test.each(SIZES)('%s: 글쇠로 모든 단추에 갈 수 있다', (_n, w, h) => {
    const view: InputView = { state: GameStateType.NONE, layout: computeLayout(w, h), buttons: new CharacterScreen().buttons(w, h) };
    const MOVES = [[1, 0], [0, 1], [-1, 0], [0, -1]];
    // 길마다 처음부터 다시 걸어 닿는 곳을 모두 찾는다
    const walk = (path: number[]): string => {
      const router = new InputRouter(() => view, () => undefined);
      router.emit({ t: 'move', dx: 0, dy: -1 }); // 첫 번은 커서를 보이기만 한다
      for (const m of path) router.emit({ t: 'move', dx: MOVES[m][0], dy: MOVES[m][1] });
      const r = router.cursorRect!;
      return view.buttons.find(b => b.x === r.x && b.y === r.y)!.id;
    };
    const seen = new Set([walk([])]);
    const queue: number[][] = [[]];
    for (let path = queue.shift(); path; path = queue.shift()) {
      for (const m of [0, 1, 2, 3]) {
        const id = walk([...path, m]);
        if (!seen.has(id)) { seen.add(id); queue.push([...path, m]); }
      }
    }
    expect(view.buttons.map(b => b.id).filter(id => !seen.has(id))).toEqual([]);
  });
});

describe('메뉴의 그림과 게임 중의 얼굴', () => {
  test.each(SIZES.flatMap(([n, w, h]): [string, number, number, boolean][] => [[n, w, h, false], [`${n}, 앱`, w, h, true]]))('%s: 그림은 화면 안에 있고 제목, 단추와 겹치지 않는다', (_n, w, h, app) => {
    const l = computeLayout(w, h, app);
    const { IDLE, PAUSE, END, GAMEOVER, NONE } = GameStateType;
    for (const state of [IDLE, PAUSE, END, GAMEOVER, NONE]) for (const daily of [false, true]) {
      const list = state !== NONE ? buttonsFor(state, l, daily) : daily ? exitButtons(l, true) : settingButtons(l, { sound: true, buzz: false, logo: true });
      const all = [menuPicture(state, l, list), menuHead(state, l, list), ...list];
      all.forEach(r => inside(r, w, h));
      apart(all);
    }
    // 로고는 읽을 수 있을 만큼 크다
    const logo = menuPicture(IDLE, l, buttonsFor(IDLE, l));
    expect(Math.min(logo.w, logo.h * 1.43)).toBeGreaterThan(200);
  });

  test.each(SIZES)('%s: 게임 중의 얼굴은 점수 자리 안에 있다', (_n, w, h) => {
    const l = computeLayout(w, h), f = playFace(l);
    inside(f, w, h);
    expect(f.x).toBeGreaterThanOrEqual(l.info.x - 0.01);
    expect(f.y + f.h).toBeLessThanOrEqual(l.info.y + l.info.h + 0.01);
  });
});

describe('옛 앱의 기록', () => {
  test('주소에서 읽는다. 이상하면 null', () => {
    expect(legacyRecord('#legacy=1200,7')).toEqual({ highScore: 1200, highStage: 7 });
    expect(legacyRecord('#legacy=1200,7,5,300,4')).toEqual({ highScore: 1200, highStage: 7, going: { stage: 5, score: 300, hint: 4 } });
    for (const v of ['', '#', '#legacy=', '#legacy=1', '#legacy=1,2,3', '#legacy=-1,2', '#legacy=a,b', '#legacy=1,2,3,4,5,6']) expect(legacyRecord(v)).toBeNull();
  });

  test('이어받으면 하던 스테이지의 시작 화면이고, 한 번 더 해도 점수와 힌트가 남는다', () => {
    const s = new GameSession();
    s.adopt({ highScore: 5000, highStage: 9, going: { stage: 6, score: 1200, hint: 5 } });
    const now = (): unknown => [s.state, s.model.getStage(), s.model.getScore(), s.model.getHintCount(), s.model.getHighScore(), s.model.getGameInfo().getHighStage()];
    expect(now()).toEqual([GameStateType.IDLE, 6, 1200, 5, 5000, 9]);
    s.dispatch({ type: 'PLAY' });
    s.dispatch({ type: 'TRY_AGAIN' });
    expect(now()).toEqual([GameStateType.IDLE, 6, 1200, 5, 5000, 9]);
    expect(s.model.getTime()).toBe(60);
  });

  test('하던 판이 없으면 1 스테이지이고 최고 기록만 남는다. 너무 큰 값은 줄인다', () => {
    const s = new GameSession();
    s.adopt({ highScore: 999999999, highStage: 99999 });
    expect([s.model.getStage(), s.model.getScore(), s.model.getHighScore(), s.model.getGameInfo().getHighStage()]).toEqual([1, 0, 99999999, 1123]);
  });
});
