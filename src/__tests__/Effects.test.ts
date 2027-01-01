import { COMBO_MS, Combo } from '../fx/Combo';
import { Effects, IMPACT_MS, READY_MS, flightPose } from '../fx/Effects';
import { FxClock } from '../fx/FxClock';

describe('FxClock', () => {
  test('멈춘 동안 그대로 있다가 그 자리에서 이어진다', () => {
    const c = new FxClock();
    expect(c.now(100)).toBe(100);
    c.stop(100, 50);
    expect([c.now(120), c.now(149), c.now(150), c.now(160)]).toEqual([100, 100, 100, 110]);
  });
  test('겹친 멈춤은 더 긴 쪽까지만, 시계는 뒤로 가지 않는다', () => {
    const c = new FxClock();
    c.stop(100, 50);
    c.stop(120, 10);
    expect(c.now(150)).toBe(100);
    c.stop(160, 50);
    c.stop(180, 50);
    let last = 0;
    for (let t = 160; t < 400; t++) { const v = c.now(t); expect(v).toBeGreaterThanOrEqual(last); expect(v - last).toBeLessThanOrEqual(110); last = v; }
    expect(c.now(330)).toBe(330 - 50 - 70);
  });
});

test('Combo: 시간 안에 이어지면 늘고, 늦거나 틀리면 처음부터', () => {
  const c = new Combo();
  expect([c.hit(0), c.hit(COMBO_MS), c.hit(COMBO_MS * 2 + 1)]).toEqual([1, 2, 1]);
  c.hit(COMBO_MS * 2 + 2);
  c.reset();
  expect(c.hit(COMBO_MS * 2 + 3)).toBe(1);
});

test('날아가는 짝: 제자리에서 물러섰다가 누른 칸에 정확히 닿는다', () => {
  const tile = { x: 1, y: 4, type: 5 };
  const to = { x: 6, y: 4 };
  expect(flightPose(tile, to, 0)).toMatchObject({ x: 1, y: 4, scale: 1 });
  expect(flightPose(tile, to, READY_MS - 1).x).toBeLessThan(1);
  expect(flightPose(tile, to, IMPACT_MS)).toMatchObject({ x: 6, y: 4 });
});

describe('Effects', () => {
  test('부딪힘은 한 번만 알리고, 모두 끝나면 멈춘다', () => {
    const fx = new Effects();
    let hits = 0;
    fx.fly(0, 3, 3, [{ x: 0, y: 3, type: 5 }, { x: 6, y: 3, type: 5 }], () => { hits++; fx.impact(IMPACT_MS, 3, 3, 3); });
    expect(fx.update(IMPACT_MS - 1)).toBe(true);
    expect(hits).toBe(0);
    expect(fx.update(IMPACT_MS)).toBe(true);
    expect(fx.update(IMPACT_MS + 1)).toBe(true);
    expect(hits).toBe(1);
    fx.text(IMPACT_MS, 3, 3, '+1', '#fff');
    fx.popIn(IMPACT_MS, [{ x: 1, y: 1 }]);
    fx.refuse(IMPACT_MS, 2, 2);
    fx.announce(IMPACT_MS, '!', '#fff');
    fx.celebrate(IMPACT_MS);
    expect(fx.update(6000)).toBe(false);
    expect(fx.scaleAt(6000, 1, 1)).toBe(1);
    expect(fx.shiftAt(6000, 2, 2)).toBe(0);
  });

  test('나타나는 타일은 0에서 시작해 제 크기가 된다', () => {
    const fx = new Effects();
    fx.popIn(0, [{ x: 1, y: 1 }, { x: 2, y: 1 }], 20);
    expect(fx.scaleAt(0, 1, 1)).toBeCloseTo(0);
    expect(fx.scaleAt(10, 2, 1)).toBeCloseTo(0);
    expect(fx.scaleAt(180, 1, 1)).toBeGreaterThan(1);
  });

  test('움직임 줄이기: 파편, 멈춤, 나타나기가 없고 알림은 남는다', () => {
    const fx = new Effects(() => true);
    fx.impact(0, 1, 1, 3);
    fx.celebrate(0);
    fx.sparkle(0, 1, 1);
    fx.popIn(0, [{ x: 1, y: 1 }]);
    fx.text(0, 1, 1, '+20', '#fff');
    expect(fx.particles).toHaveLength(0);
    expect(fx.scaleAt(0, 1, 1)).toBe(1);
    expect(fx.now(10)).toBe(10);
    expect(fx.floats).toHaveLength(1);
  });

  test('파편이 아무리 겹쳐도 한도를 넘지 않는다', () => {
    const fx = new Effects();
    for (let i = 0; i < 50; i++) { fx.impact(0, 1, 1, 3); fx.celebrate(0); }
    expect(fx.particles.length).toBeLessThanOrEqual(260);
  });
});
