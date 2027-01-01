import { ALONE_MS, FOOT, LEAVE_MS, Opening, openingLogo, surroundOf } from '../ui/Opening';

describe('로고 화면', () => {
  const wait = { logo: true, leave: 0 };

  test('로고만 보이다가 첫 화면으로 넘어간다. 모두 1.2초', () => {
    const o = new Opening(), at = (t: number) => o.look(1000 + t, true, true);
    for (let t = 0; t <= ALONE_MS; t += 50) expect(at(t)).toEqual(wait);
    expect(at(ALONE_MS + LEAVE_MS / 2)!.leave).toBeCloseTo(0.5);
    expect(at(1199)).not.toBeNull();
    expect(at(1200)).toBeNull();
  });

  test('늦게 읽으면 읽은 뒤에 넘어간다', () => {
    const o = new Opening();
    expect(o.look(0, true, false)).toEqual(wait);
    expect(o.look(9000, true, false)).toEqual(wait);
    expect(o.look(9100, true, true)).toEqual(wait);
    expect(o.look(9100 + LEAVE_MS, true, true)).toBeNull();
  });

  test('누르면 바로 넘어가지만, 다 읽기 전에 눌렀으면 읽은 뒤에 넘어간다', () => {
    const o = new Opening();
    o.look(0, true, true);
    o.skip(200);
    o.skip(500); // 또 눌러도 늦어지지 않는다
    expect(o.look(200 + LEAVE_MS, true, true)).toBeNull();

    const early = new Opening();
    early.look(0, true, false);
    early.skip(100);
    expect(early.look(5000, true, false)).toEqual(wait);
    expect(early.look(6000, true, true)).not.toBeNull();
    expect(early.look(6000 + LEAVE_MS, true, true)).toBeNull();
  });

  test('넘어가는 중에 눌러도 처음으로 돌아가거나 늦어지지 않는다', () => {
    const o = new Opening();
    o.look(0, true, true);
    const before = o.look(ALONE_MS + 200, true, true)!.leave;
    o.skip(ALONE_MS + 200);
    expect(o.look(ALONE_MS + 200, true, true)!.leave).toBe(before);
    expect(o.look(ALONE_MS + LEAVE_MS, true, true)).toBeNull();
  });

  test('로고를 껐으면 게임을 읽자마자 넘어간다', () => {
    const o = new Opening(false);
    expect(o.look(0, true, false)).toEqual({ logo: false, leave: 0 });
    expect(o.look(400, false, true)).toEqual({ logo: false, leave: 0 });
    expect(o.look(400 + LEAVE_MS, false, true)).toBeNull();
  });

  test('둘레의 색은 검은색에서 게임의 녹색으로 간다', () => {
    expect(surroundOf(wait)).toBe('rgb(0, 0, 0)');
    expect(surroundOf({ logo: true, leave: 1 })).toBe('rgb(13, 53, 44)');
    expect(surroundOf(null)).toBe('#0d352c');
  });

  test.each([[360, 640], [384, 797], [884, 1104], [860, 412], [1920, 1080], [320, 240]])('%i×%i: 로고가 화면 안에 있고 아래 줄과 겹치지 않는다', (w, h) => {
    const r = openingLogo(w, h, 616 / 882);
    expect(Math.min(r.x, r.y)).toBeGreaterThanOrEqual(0);
    expect(r.x + r.w).toBeLessThanOrEqual(w);
    expect(r.y + r.h).toBeLessThanOrEqual(h - FOOT);
  });
});
