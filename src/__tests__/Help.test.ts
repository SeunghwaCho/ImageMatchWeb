import { COMBO_MS } from '../fx/Combo';
import { BoardProfile, GAME_RULES, TILE_GAIN } from '../game/BoardProfile';
import { GameSession } from '../game/GameSession';
import { stageLevel, starsFor } from '../game/levels';
import { HelpBook, Measure, solve, wrap } from '../help/HelpBook';
import { HELP_PAGES } from '../help/pages';
import { PadReader } from '../input/PadReader';
import { keyCommand } from '../input/devices/keyboard';

// Hangul is as wide as it is tall, Latin about 0.56: a little wider than real fonts
const measure: Measure = (text, px, bold) =>
  [...text].reduce((a, c) => a + (c.charCodeAt(0) > 0x2000 ? 0.95 : 0.56), 0) * px * (bold ? 1.05 : 1);

const SCREENS: [string, number, number][] = [
  ['폴드 접힘', 344, 882], ['작은 전화기', 360, 640], ['전화기', 412, 915], ['폴드 펼침', 884, 1104], ['폴드 눕힘', 1104, 884],
  ['FHD 가로', 1920, 1080], ['FHD 창', 1920, 945], ['FHD 세로', 1080, 1920], ['눕힌 전화기', 915, 412], ['작은 눕힘', 740, 360],
];

/** 타일을 놓고 시간을 맞춘 게임. */
function playing(tiles: [number, number, number][], time: number): GameSession {
  const s = new GameSession();
  s.dispatch({ type: 'PLAY' });
  const board = s.model.getBoard();
  const grid = board.getBoard();
  grid.forEach(r => r.fill(0));
  tiles.forEach(([x, y, t]) => { grid[y][x] = t; });
  (board as any).blockCount = tiles.length;
  const info = s.model.getGameInfo();
  info.fromJSON({ ...info.toJSON(), time, hint: 3, score: 0 });
  return s;
}
// Two spare tiles that can still meet, so the board is neither cleared nor stuck
const SPARE: [number, number, number][] = [[0, 9, 5], [4, 9, 5]];
const text = (title: string): string => JSON.stringify(HELP_PAGES.find(p => p.title === title));

describe('도움말의 그림', () => {
  for (const page of HELP_PAGES) for (const b of page.blocks) {
    if (b.k !== 'row') continue;
    for (const f of b.figs) if (f.k === 'board') {
      test(`${page.title}: ${f.label.replace('\n', ' ')}`, () => expect(solve(f).length > 0).toBe(f.mark === 'ok'));
    }
  }
});

describe('도움말의 숫자가 게임과 같다', () => {
  const gained = (type: number, time: number): any => playing([[0, 0, type], [2, 0, type], ...SPARE], time).dispatch({ type: 'REMOVE', x: 1, y: 0 })[0];

  test('시간: 하나에 1초, 적을 때는 20초, 틀리면 1초', () => {
    expect(gained(5, 30)).toMatchObject({ timeGain: 2 });
    const low = Math.round(GAME_RULES.maxTime * GAME_RULES.lowShare);
    expect(gained(5, low - 1)).toMatchObject({ timeGain: low });
    expect(gained(5, low)).toMatchObject({ timeGain: 2 });
    expect(gained(5, GAME_RULES.maxTime)).toMatchObject({ timeGain: 0 });
    const s = playing(SPARE, 30);
    s.dispatch({ type: 'REMOVE', x: 7, y: 0 });
    expect(s.model.getTime()).toBe(29);
    for (const v of ['하나에 1초', `${low}초 미만`, `맞히면 ${low}초`, '1초 줄어', `${GAME_RULES.maxTime}초`]) expect(text('시간과 점수')).toContain(v);
  });

  test('점수: 하나에 10점과 남은 1초에 5점', () => {
    expect(gained(5, 30)).toMatchObject({ scoreGain: 2 * 10 + 32 * 5 });
    for (const v of ['하나에 10점', '1초에 5점']) expect(text('시간과 점수')).toContain(v);
  });

  test('선물 타일: 하나마다 적힌 만큼', () => {
    const { SMALL_TIMER, BIG_TIMER, HINT_TILE, MASTER_CHO } = BoardProfile;
    expect(gained(SMALL_TIMER, 20)).toMatchObject({ timeGain: 15 * 2 + 2, hintGain: 0 });
    expect(gained(HINT_TILE, 20)).toMatchObject({ timeGain: 2, hintGain: 2 });
    expect(gained(MASTER_CHO, 20)).toMatchObject({ timeGain: 40, hintGain: 2 });
    expect(gained(BIG_TIMER, 20)).toMatchObject({ timeGain: 40, hintGain: 0 });
    expect(TILE_GAIN).toEqual({ [SMALL_TIMER]: { time: 15, hint: 0 }, [BIG_TIMER]: { time: 30, hint: 0 }, [HINT_TILE]: { time: 0, hint: 1 }, [MASTER_CHO]: { time: 42, hint: 1 } });
    for (const v of ['+15초', '+30초', '+42초', '힌트 +1']) expect(text('고마운 그림들')).toContain(v);
  });

  test('별: 남은 시간의 몫', () => {
    const [two, three] = GAME_RULES.starShares;
    expect([0, two - 0.01, two, three - 0.01, three, 1].map(s => starsFor(s * 100, 100))).toEqual([1, 1, 2, 2, 3, 3]);
    for (const s of [two, three]) expect(text('스테이지와 별')).toContain(`${Math.round(s * 100)}% 넘게`);
  });

  test('돌은 2장부터, 얼음은 3장부터, 짧은 시간은 4장부터 나온다', () => {
    const all = Array.from({ length: 60 }, (_, i) => stageLevel(i + 1));
    expect([all.findIndex(v => v.walls), all.findIndex(v => v.ice), all.findIndex(v => v.time < GAME_RULES.maxTime)]).toEqual([10, 20, 30]);
  });

  test('힌트와 콤보', () => {
    expect(new GameSession().model.getHintCount()).toBe(3);
    const info = new GameSession().model.getGameInfo();
    info.addHint(100);
    expect(info.getHint()).toBe(9);
    expect(text('힌트')).toContain('3개로 시작하고 9개까지');
    expect(text('쉬었다 하기')).toContain(`${COMBO_MS / 1000}초 안에`);
  });

  test('난희는 막혔을 때 10개 이하에서만 나온다', () => {
    // 모서리에 엇갈려 놓아 아무것도 만날 수 없는 판
    const stuck = (w: number, h: number): [number, number, number][] =>
      Array.from({ length: w * h }, (_, i) => [i % w, Math.floor(i / w), (i % w + Math.floor(i / w)) % 2 ? 5 : 6]);
    const events = (w: number, h: number): any => playing([...stuck(w, h), [5, 8, 9], [7, 8, 9]], 30).dispatch({ type: 'REMOVE', x: 6, y: 8 });
    expect(events(5, 2)[1]).toMatchObject({ t: 'reshuffled', nanhee: true });
    expect(events(4, 3)[1]).toMatchObject({ t: 'reshuffled', nanhee: false });
    expect(text('더 지울 게 없으면')).toContain('10개 이하');
  });

  test('적힌 글쇠와 조이패드 단추가 그 일을 한다', () => {
    const keys: [string, string][] = [['Enter', 'press'], ['Space', 'press'], ['Escape', 'pause'], ['KeyP', 'pause'], ['KeyH', 'hint'], ['KeyM', 'mute'], ['F1', 'help'], ['KeyW', 'move'], ['ArrowUp', 'move']];
    for (const [code, t] of keys) expect(keyCommand(code, false)).toMatchObject({ t });
    const none = { buttons: Array(17).fill(false) as boolean[], axes: [0, 0] };
    const pads: [number, string][] = [[0, 'press'], [1, 'pause'], [9, 'pause'], [2, 'hint'], [3, 'mute'], [8, 'help'], [12, 'move']];
    for (const [i, t] of pads) expect(new PadReader(none, 0).read({ ...none, buttons: none.buttons.map((_, j) => j === i) }, 1)).toMatchObject([{ t }]);
  });
});

describe('배치', () => {
  test.each(SCREENS)('%s(%dx%d): 모든 장면이 읽을 만한 크기로 다 들어간다', (_, w, h) => {
    const book = new HelpBook(measure);
    for (let p = 1; p <= HELP_PAGES.length; p++) {
      const scenes = book.scenesOf(p, w, h);
      expect(scenes.flatMap(s => s.blocks)).toEqual(HELP_PAGES[p - 1].blocks);
      for (const s of scenes) {
        const { fit, room } = book.fitted(s, w, h);
        expect({ title: s.title, k: fit.k, fits: fit.h <= room }).toEqual({ title: s.title, k: expect.any(Number), fits: true });
        expect(fit.k).toBeGreaterThanOrEqual(0.82);
      }
    }
  });

  test.each(SCREENS)('%s(%dx%d): 단추가 화면 안에 있고 겹치지 않으며 누를 만하다', (_, w, h) => {
    const book = new HelpBook(measure);
    for (const p of [0, 1, HELP_PAGES.length]) {
      book.go(p);
      const list = book.buttons(w, h);
      list.forEach((a, i) => {
        expect(a.h).toBeGreaterThanOrEqual(32);
        expect(a.x >= 0 && a.y >= 0 && a.x + a.w <= w && a.y + a.h <= h).toBe(true);
        for (const b of list.slice(i + 1)) expect(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y).toBe(true);
      });
      expect(list.filter(b => b.primary)).toHaveLength(1);
    }
  });

  test('다음만 눌러 끝까지, 이전만 눌러 목차까지 간다', () => {
    for (const [, w, h] of SCREENS) {
      const book = new HelpBook(measure);
      book.open();
      const seen: string[] = [];
      while (book.buttons(w, h).some(b => b.id === 'help-next') && seen.length < 99) { book.turn(1, w, h); seen.push(JSON.stringify(book.at)); }
      expect(book.at.page).toBe(HELP_PAGES.length);
      const back: string[] = [];
      while (book.at.page > 0) { back.push(JSON.stringify(book.at)); book.turn(-1, w, h); }
      expect(back.reverse()).toEqual(seen);
    }
  });

  test('줄 바꾸기: 글자를 잃지 않고 폭을 넘지 않는다', () => {
    const s = '가나다 라마바사아자차카타파하 ab';
    const lines = wrap(s, 50, 10, false, measure);
    expect(lines.join('').replace(/ /g, '')).toBe(s.replace(/ /g, ''));
    for (const l of lines) expect(measure(l, 10, false)).toBeLessThanOrEqual(50);
  });
});
