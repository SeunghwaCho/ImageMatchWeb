// 연출의 상태: 날아가는 짝, 파편, 고리, 떠오르는 글자, 배너. 시간과 수만 다루고 그리기는 drawEffects.ts 가 한다.
// 자리는 모두 칸 단위다(0,0 이 판의 왼쪽 위 모서리): 창의 크기가 바뀌어도 어긋나지 않는다.
import { BoardProfile } from '../game/BoardProfile';
import { Tile } from '../game/GameSession';
import { FxClock } from './FxClock';

/** 짝이 움츠렸다가(READY) 누른 칸으로 날아가 부딪힐 때까지(ms). */
export const READY_MS = 90;
export const IMPACT_MS = 250;
const RING_MS = 320;
const FLOAT_MS = 950;
const POP_MS = 260;
const BANNER_MS = 1300;
const SHAKE_CELL_MS = 260;
const MAX_PARTICLES = 260;

export interface Flight { x: number; y: number; tiles: Tile[]; born: number }
export interface Particle {
  x: number; y: number; vx: number; vy: number; gravity: number;
  size: number; color: string; shape: 0 | 1 | 2; spin: number; born: number; ms: number;
}
export interface Ring { x: number; y: number; color: string; size: number; born: number; ms: number }
export interface FloatText { x: number; y: number; text: string; color: string; size: number; born: number; ms: number }
export interface Banner { text: string; color: string; born: number; ms: number }

const SPARKS = ['#ffffff', '#ffe9a8', '#ffd76a', '#7fe7ff'];
const ICE = ['#ffffff', '#d6f6ff', '#9fdcf2', '#6fbfe0'];
const CONFETTI = ['#ff5d73', '#ffd23c', '#4fc3ff', '#63c44a', '#a77af5', '#ffffff'];

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
/** 끝에서 살짝 넘쳤다 돌아온다. */
export const easeOutBack = (t: number): number => 1 + 2.70158 * (t - 1) ** 3 + 1.70158 * (t - 1) ** 2;

export class Effects {
  flight: Flight | null = null;
  particles: Particle[] = [];
  rings: Ring[] = [];
  floats: FloatText[] = [];
  banner: Banner | null = null;
  private pops = new Map<string, number>();
  private shakes = new Map<string, number>();
  private onImpact: (() => void) | null = null;
  private clock = new FxClock();

  /** calm: 움직임을 줄여 달라고 한 사람. 파편과 멈춤을 빼고 알림만 남긴다. */
  constructor(private calm: () => boolean = () => false, private random: () => number = Math.random) {}

  now(real: number): number { return this.clock.now(real); }

  /** 짝이 (x, y) 로 날아간다. 부딪히면 onImpact. */
  fly(real: number, x: number, y: number, tiles: Tile[], onImpact: () => void): void {
    this.flight = { x, y, tiles, born: this.now(real) };
    this.onImpact = onImpact;
  }

  /** 프레임마다 부른다. 끝난 것을 치우고, 아직 움직이는 것이 있으면 true. */
  update(real: number): boolean {
    if (this.flight && this.now(real) - this.flight.born >= IMPACT_MS) {
      const done = this.onImpact;
      this.flight = null;
      this.onImpact = null;
      if (done) done();
    }
    const now = this.now(real);
    const alive = (e: { born: number; ms: number }): boolean => now - e.born < e.ms;
    this.particles = this.particles.filter(alive);
    this.rings = this.rings.filter(alive);
    this.floats = this.floats.filter(alive);
    if (this.banner && !alive(this.banner)) this.banner = null;
    for (const [k, born] of this.pops) if (now - born >= POP_MS) this.pops.delete(k);
    for (const [k, born] of this.shakes) if (now - born >= SHAKE_CELL_MS) this.shakes.delete(k);
    return this.flight !== null || this.banner !== null
      || this.particles.length + this.rings.length + this.floats.length + this.pops.size + this.shakes.size > 0;
  }

  /** 부딪힌 자리. power 1~3. */
  impact(real: number, x: number, y: number, power: number): void {
    const born = this.now(real);
    this.rings.push({ x: x + 0.5, y: y + 0.5, color: '#ffe9a8', size: 1 + 0.35 * power, born, ms: RING_MS });
    if (this.calm()) return;
    this.burst(born, x + 0.5, y + 0.5, 10 + 6 * power, SPARKS, 3 + power);
    this.clock.stop(real, 22 + 16 * power);
  }

  text(real: number, x: number, y: number, text: string, color: string, size = 0.5, delay = 0): void {
    this.floats.push({ x: x + 0.5, y: y + 0.5, text, color, size, born: this.now(real) + delay, ms: FLOAT_MS });
  }

  announce(real: number, text: string, color: string): void {
    this.banner = { text, color, born: this.now(real), ms: BANNER_MS };
  }

  /** 타일이 뽁 하고 나타난다. */
  popIn(real: number, cells: { x: number; y: number }[], step = 18): void {
    if (this.calm()) return;
    const now = this.now(real);
    cells.forEach((c, i) => this.pops.set(`${c.x},${c.y}`, now + i * step));
  }

  /** 틀린 칸이 도리도리한다. */
  refuse(real: number, x: number, y: number): void { this.shakes.set(`${x},${y}`, this.now(real)); }

  celebrate(real: number, count = 90): void {
    if (this.calm()) return;
    const born = this.now(real);
    for (let i = 0; i < count && this.particles.length < MAX_PARTICLES; i++) {
      this.particles.push({
        x: this.random() * BoardProfile.boardWidth, y: -0.5 - this.random() * 2,
        vx: (this.random() - 0.5) * 2, vy: 1.5 + this.random() * 3, gravity: 2.5,
        size: 0.1 + this.random() * 0.12, color: CONFETTI[i % CONFETTI.length],
        shape: 1, spin: (this.random() - 0.5) * 12, born: born + this.random() * 500, ms: 2200,
      });
    }
  }

  sparkle(real: number, x: number, y: number, count = 14): void {
    if (!this.calm()) this.burst(this.now(real), x + 0.5, y + 0.5, count, ['#ffd23c', '#fff6c0', '#ff9ad5'], 3);
  }

  /** 얼음이 깨진다. */
  crack(real: number, cells: { x: number; y: number }[]): void {
    if (this.calm()) return;
    for (const c of cells) this.burst(this.now(real), c.x + 0.5, c.y + 0.5, 9, ICE, 2.6);
  }

  /** 그 칸의 타일을 그릴 크기(1 = 그대로). */
  scaleAt(real: number, x: number, y: number): number {
    const born = this.pops.get(`${x},${y}`);
    return born === undefined ? 1 : Math.max(0, easeOutBack(clamp01((this.now(real) - born) / POP_MS)));
  }

  /** 그 칸의 타일을 옆으로 옮길 거리(칸). */
  shiftAt(real: number, x: number, y: number): number {
    const born = this.shakes.get(`${x},${y}`);
    if (born === undefined) return 0;
    const t = clamp01((this.now(real) - born) / SHAKE_CELL_MS);
    return Math.sin(t * Math.PI * 6) * 0.1 * (1 - t);
  }

  /** 판이 바뀌었다(새 게임, 불러오기). 남은 연출을 버린다. */
  clear(): void {
    this.flight = null;
    this.onImpact = null;
    this.banner = null;
    this.particles = [];
    this.rings = [];
    this.floats = [];
    this.pops.clear();
    this.shakes.clear();
  }

  private burst(born: number, x: number, y: number, count: number, colors: string[], speed: number): void {
    for (let i = 0; i < count && this.particles.length < MAX_PARTICLES; i++) {
      const angle = this.random() * Math.PI * 2;
      const v = speed * (0.4 + this.random() * 0.9);
      this.particles.push({
        x, y, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v - 1.5, gravity: 11,
        size: 0.06 + this.random() * 0.09, color: colors[i % colors.length],
        shape: (i % 3) as 0 | 1 | 2, spin: (this.random() - 0.5) * 14, born, ms: 380 + this.random() * 260,
      });
    }
  }
}

/** 날아가는 짝의 지금 자리(칸 단위)와 크기. t 는 지난 시간(ms). */
export function flightPose(tile: Tile, to: { x: number; y: number }, t: number): { x: number; y: number; scale: number } {
  const dx = to.x - tile.x;
  const dy = to.y - tile.y;
  if (t < READY_MS) {
    // 예비 동작: 가는 쪽의 반대로 살짝 물러서며 커진다
    const k = Math.sin((t / READY_MS) * Math.PI / 2);
    const d = Math.hypot(dx, dy) || 1;
    return { x: tile.x - (dx / d) * 0.16 * k, y: tile.y - (dy / d) * 0.16 * k, scale: 1 + 0.12 * k };
  }
  const k = clamp01((t - READY_MS) / (IMPACT_MS - READY_MS)) ** 2.4;
  return { x: tile.x + dx * k, y: tile.y + dy * k, scale: 1.12 - 0.3 * k };
}
