import { ALONE_MS, FOOT, GREEN_MS, LEAVE_MS, Opening, RISE_MS, openingLogo, popOf, scatter, surroundOf } from '../ui/Opening';

describe('로고 화면', () => {
  test('로고만, 패가 하나씩, 바탕이 녹색으로: 세 단계를 거쳐 넘어간다', () => {
    const o = new Opening(), full = ALONE_MS + RISE_MS, at = (t: number) => o.look(1000 + t, true, true);
    for (let t = 0; t <= ALONE_MS; t += 50) expect(at(t)).toEqual({ logo: true, rise: 0, green: 0, leave: 0 });
    let rise = 0;
    for (let t = ALONE_MS; t < full; t += 50) {
      const look = at(t)!;
      expect(look.leave).toBe(0);
      expect(look.rise).toBeGreaterThanOrEqual(rise);
      rise = look.rise;
    }
    expect(at(full)).toEqual({ logo: true, rise: 1, green: 0, leave: 0 });
    expect(at(full + GREEN_MS / 2)).toMatchObject({ rise: 1, leave: 0 });
    expect(at(full + GREEN_MS / 2)!.green).toBeCloseTo(0.5);
    expect(at(full + GREEN_MS)).toEqual({ logo: true, rise: 1, green: 1, leave: 0 });
    expect(at(full + GREEN_MS + LEAVE_MS / 2)!.leave).toBeCloseTo(0.5);
    expect(at(full + GREEN_MS + LEAVE_MS)).toBeNull();
  });

  test('늦게 읽어도 패가 다 놓인 뒤에 넘어간다', () => {
    const o = new Opening();
    expect(o.look(0, true, false)).toEqual({ logo: true, rise: 0, green: 0, leave: 0 });
    expect(o.look(9000, true, false)).toEqual({ logo: true, rise: 0, green: 0, leave: 0 });
    expect(o.look(9100, true, true)).toEqual({ logo: true, rise: 0, green: 0, leave: 0 });
    expect(o.look(9100 + RISE_MS, true, true)).toEqual({ logo: true, rise: 1, green: 0, leave: 0 });
    expect(o.look(9100 + RISE_MS + GREEN_MS + LEAVE_MS, true, true)).toBeNull();
  });

  test('누르면 바로 넘어가지만, 다 읽기 전에 눌렀으면 읽은 뒤에 넘어간다', () => {
    const o = new Opening();
    o.look(0, true, true);
    o.skip(300);
    o.skip(500); // 또 눌러도 늦어지지 않는다
    expect(o.look(300 + LEAVE_MS, true, true)).toBeNull();

    const early = new Opening();
    early.look(0, true, false);
    early.skip(100);
    expect(early.look(5000, true, false)).toEqual({ logo: true, rise: 0, green: 0, leave: 0 });
    expect(early.look(6000, true, true)).not.toBeNull();
    expect(early.look(6000 + LEAVE_MS, true, true)).toBeNull();
  });

  test('패는 모든 자리에 한 번씩만 놓이고, 바로 옆자리가 이어지지 않는다', () => {
    for (const count of [1, 2, 3, 4, 7, 8, 100, 127, 128, 500, 1000, 4095]) {
      const order = scatter(count);
      expect([...order].sort((a, b) => a - b)).toEqual(Array.from({ length: count }, (_, i) => i));
    }
    const order = scatter(112), near = order.filter((v, i) => i > 0 && Math.abs(v - order[i - 1]) === 1);
    expect(near.length).toBeLessThan(12);
    expect(() => scatter(4096)).toThrow();
  });

  test('둘레의 색은 검은색에서 짙은 천으로 간다', () => {
    const at = (green: number, leave: number): string => surroundOf({ logo: true, rise: 1, green, leave });
    expect(at(0, 0)).toBe('rgba(0, 0, 0, 1)');
    for (const end of [at(1, 0), at(0, 1), at(1, 1), surroundOf(null)]) expect(end).toBe('rgba(13, 53, 44, 1)');
  });

  test('패는 차례로 놓이고, 끝에는 모두 놓여 있다', () => {
    for (let nth = 0; nth < 100; nth++) {
      expect(popOf(0, nth, 100)).toBe(0);
      expect(popOf(1, nth, 100)).toBeCloseTo(1);
      if (nth > 0) expect(popOf(0.5, nth, 100)).toBeLessThanOrEqual(popOf(0.5, nth - 1, 100));
    }
    expect(popOf(0.5, 0, 100)).toBe(1);
    expect(popOf(0.5, 99, 100)).toBe(0);
    expect(popOf(1, 0, 1)).toBe(1);
  });

  test('로고를 껐으면 게임을 읽자마자 넘어간다', () => {
    const o = new Opening(false);
    expect(o.look(0, true, false)).toEqual({ logo: false, rise: 0, green: 0, leave: 0 });
    expect(o.look(400, false, true)).toEqual({ logo: false, rise: 0, green: 0, leave: 0 });
    expect(o.look(400 + LEAVE_MS, false, true)).toBeNull();
  });

  test.each([[360, 640], [384, 797], [884, 1104], [860, 412], [1920, 1080], [320, 240]])('%i×%i: 로고가 화면 안에 있고 아래 줄과 겹치지 않는다', (w, h) => {
    const r = openingLogo(w, h, 616 / 882);
    expect(Math.min(r.x, r.y)).toBeGreaterThanOrEqual(0);
    expect(r.x + r.w).toBeLessThanOrEqual(w);
    expect(r.y + r.h).toBeLessThanOrEqual(h - FOOT);
  });
});
