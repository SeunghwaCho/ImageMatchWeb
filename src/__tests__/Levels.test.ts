import { GAME_RULES, WALL } from '../game/BoardProfile';
import { Board } from '../game/Board';
import { Dealt, deal, placeWalls, solves } from '../game/deal';
import { Level, boardNote, dailyLevel, dayKey, stageLevel } from '../game/levels';
import { seeded } from '../game/random';
import { Records } from '../game/Records';
import { StageScreen, PER_PAGE } from '../ui/StageScreen';

const W = 8, H = 12;
const made = (v: Level): string => { const b = new Board(W, H, 65); b.setLevel(v); return JSON.stringify(b.toJSON()); };
const days = (from: Date, n: number): string[] => Array.from({ length: n }, (_, i) => dayKey(new Date(from.getFullYear(), from.getMonth(), from.getDate() + i)));
const stones = (b: Board): number => b.getBoard().flat().filter(t => t === WALL).length;

/** 설계대로 놓였고, 처음부터 둘 수 있다. */
function check(v: Level): void {
  const b = new Board(W, H, 65);
  b.setLevel(v);
  const what = JSON.stringify(v);
  expect([what, b.getBlockCount()]).toEqual([what, v.pairs * 2]);
  expect([what, stones(b)]).toEqual([what, v.walls - v.walls % 2]);
  expect([what, b.getIce().length <= v.ice && b.getIce().length >= v.ice * 0.5]).toEqual([what, true]);
  expect([what, b.isRemovable()]).toEqual([what, true]);
  for (const { x, y } of b.getIce()) expect(b.getBoard()[y][x]).toBe(0);
}

describe('스테이지의 설계', () => {
  test('1,123 스테이지가 모두 설계대로 놓이고 막혀 있지 않다', () => {
    for (let s = 1; s <= 1123; s++) check(stageLevel(s));
  });

  test('같은 스테이지는 늘 같은 판이고, 스테이지마다 다르다', () => {
    const all = Array.from({ length: 200 }, (_, i) => made(stageLevel(i + 1)));
    expect(new Set(all).size).toBe(200);
    expect(made(stageLevel(37))).toBe(all[36]);
  });

  test('첫 스테이지는 8쌍이고, 장 안에서는 뒤로 갈수록 많아진다', () => {
    expect(stageLevel(1)).toMatchObject({ pairs: 8, walls: 0, ice: 0, time: 60 });
    for (let s = 1; s < 1123; s++) {
      if (s % 10 === 0) continue;
      const now = stageLevel(s), next = stageLevel(s + 1);
      // 자리가 모자란 뒤쪽 스테이지에서는 돌이 느는 만큼 짝이 하나 줄기도 한다
      expect(next.pairs).toBeGreaterThanOrEqual(now.pairs - (next.walls > now.walls && s > 100 ? 1 : 0));
    }
  });

  test('시간은 30초보다 짧아지지 않는다', () => {
    const times = Array.from({ length: 1123 }, (_, i) => stageLevel(i + 1).time);
    expect([Math.min(...times), Math.max(...times)]).toEqual([30, GAME_RULES.maxTime]);
  });

  test('시작 화면의 한마디가 판에 맞다', () => {
    expect(boardNote(false, false, 60)).toContain('빈칸을 누르면');
    expect(boardNote(true, false, 60)).toContain('돌은');
    expect(boardNote(false, true, 60)).toContain('얼음 칸은');
    expect(boardNote(true, true, 40)).toMatch(/돌과 얼음.*40초/);
    expect(boardNote(false, false, 40)).toContain('40초');
  });
});

describe('판 놓기', () => {
  test('만든 차례를 거꾸로 누르면 얼음까지 헤치고 판이 빈다', () => {
    const random = seeded(5);
    for (let i = 0; i < 300; i++) {
      const walls = placeWalls(W, H, i % 21, random);
      const d: Dealt = deal(W, H, Array.from({ length: 23 }, (_, k) => 1 + k % 9), walls, i % 29, random);
      expect(d.solution).toHaveLength(23);
      expect(solves(d.board, W, H, d.ice, d.solution)).toBe(true);
    }
  });

  test('자리가 모자라면 멈추지 않고 짝을 줄인다', () => {
    const d = deal(3, 3, Array(20).fill(5), [], 0, seeded(1));
    expect(d.solution.length).toBeGreaterThan(0);
    expect(d.solution.length).toBeLessThan(5);
    expect(solves(d.board, 3, 3, d.ice, d.solution)).toBe(true);
  });
});

describe('오늘의 퍼즐', () => {
  test('같은 날은 같은 판, 다른 날은 다른 판이다', () => {
    const list = days(new Date(2027, 0, 1), 400);
    expect(new Set(list).size).toBe(400);
    expect(new Set(list.map(d => made(dailyLevel(d)))).size).toBe(400);
    for (const d of list) check(dailyLevel(d));
    expect(made(dailyLevel('2027-03-05'))).toBe(made(dailyLevel('2027-03-05')));
  });

  test('월요일이 가장 적고 일요일이 가장 많다', () => {
    const week = days(new Date(2027, 0, 4), 7).map(d => dailyLevel(d).pairs); // 2027-01-04 는 월요일
    expect(week).toEqual([...week].sort((a, b) => a - b));
    expect(week[6]).toBeGreaterThan(week[0]);
    expect(dailyLevel('2027-01-11').pairs).toBe(week[0]);
  });
});

describe('기록', () => {
  const back = (r: Records): Records => Records.from(JSON.parse(JSON.stringify(r)));

  test('별은 가장 많이 받은 것만 남고, 저장했다 읽어도 같다', () => {
    const r = new Records();
    expect(r.winStage(12, 2)).toBe(true);
    expect(r.winStage(12, 1)).toBe(false);
    expect(r.winStage(3, 3)).toBe(true);
    expect(r.winStage(0, 3)).toBe(false);
    expect(r.winStage(1123, 1)).toBe(true);
    const b = back(r);
    expect([b.starsOf(12), b.starsOf(3), b.starsOf(4), b.starsOf(1123), b.starsOf(9999), b.total]).toEqual([2, 3, 0, 1, 0, 6]);
  });

  test('오늘의 퍼즐: 날마다 이기면 이어지고, 빠뜨리면 1일부터다', () => {
    const r = new Records();
    r.winDaily('2027-02-27', 1);
    expect(r.winDaily('2027-02-28', 2)).toBe(true);
    expect(r.winDaily('2027-02-28', 1)).toBe(false);
    expect(r.winDaily('2027-02-28', 3)).toBe(true);
    r.winDaily('2027-03-01', 1); // 달이 바뀌어도 이어진다
    const b = back(r);
    expect([b.streakOn('2027-03-01'), b.streakOn('2027-03-02'), b.streakOn('2027-03-03')]).toEqual([3, 3, 0]);
    expect([b.dailyStars('2027-03-01'), b.dailyStars('2027-03-02')]).toEqual([1, 0]);
    b.winDaily('2027-03-05', 2);
    expect([b.streakOn('2027-03-05'), b.bestStreak]).toEqual([1, 3]);
  });

  test('날짜가 거꾸로 가도 이어 온 기록을 잃지 않는다', () => {
    const r = new Records();
    r.winDaily('2027-01-01', 1);
    r.winDaily('2027-01-02', 1);
    expect(r.winDaily('2027-01-01', 3)).toBe(false);
    expect([r.streakOn('2027-01-01'), r.streakOn('2027-01-02')]).toEqual([2, 2]);
  });

  test('이상한 저장은 없는 것으로 본다', () => {
    for (const v of [null, 3, 'x', [], { stars: 7 }, { stars: '09' }, { stars: '123' }, { daily: null }, { daily: { last: 'x', streak: 5 } }]) {
      expect(Records.from(v).toJSON()).toEqual(new Records().toJSON());
    }
  });
});

describe('스테이지 고르기', () => {
  const SIZES: [number, number][] = [[344, 882], [360, 640], [412, 915], [884, 1104], [1920, 1080], [1080, 1920], [740, 360], [1205, 753], [860, 412]];
  test.each(SIZES)('%dx%d: 단추가 화면 안에 있고 겹치지 않고 누를 만하다', (w, h) => {
    const s = new StageScreen();
    s.open(57);
    for (const page of [2, 1, 0]) {
      expect(s.page).toBe(page);
      const list = s.buttons(w, h, 57);
      for (const b of list) {
        expect(b.x >= 0 && b.y >= 0 && b.x + b.w <= w + 0.01 && b.y + b.h <= h + 0.01).toBe(true);
        expect(Math.min(b.w, b.h)).toBeGreaterThanOrEqual(40);
        for (const o of list) if (o !== b) expect(b.x + b.w <= o.x + 0.01 || o.x + o.w <= b.x + 0.01 || b.y + b.h <= o.y + 0.01 || o.y + o.h <= b.y + 0.01).toBe(true);
      }
      s.turn(-1, 57);
    }
  });

  test('간 데까지만 누를 수 있고, 쪽은 끝을 넘지 않는다', () => {
    const s = new StageScreen();
    s.open(25);
    const ids = s.buttons(412, 915, 25).map(b => b.id);
    expect(ids).toEqual(['stage-21', 'stage-22', 'stage-23', 'stage-24', 'stage-25', 'stages-prev', 'stages-close']);
    s.turn(1, 25);
    expect(s.page).toBe(1);
    s.turn(-1, 25); s.turn(-1, 25);
    expect(s.page).toBe(0);
    expect(s.buttons(412, 915, 25)).toHaveLength(PER_PAGE + 2);
  });
});
