// 켤 때의 로고 화면. 로고가 처음부터 또렷하게 나오고, 그 뒤에 패가 하나씩 흩어져 놓인다.
// 화면을 다 채우면 답답하고 무서워서 세 자리에 하나는 비워 둔다.
// 끝나면 패가 걷히면서 로고가 시작 메뉴의 제자리로 간다. 누르면 바로 넘어간다.
// 설정에서 로고를 끄면 게임을 읽는 동안 빈 천만 보인다.
import { Rect } from './Layout';
import { FELT, FELT_DEEP } from './paint';

/** 로고가 나온 뒤 적어도 이만큼 머문다. */
export const STAY_MS = 2400;
/** 뒤의 패가 다 놓이는 데 걸리는 시간. 그림을 다 읽은 때부터 센다. */
export const RISE_MS = 1700;
/** 그 가운데 패 하나가 놓이는 시간. */
export const POP_MS = 250;
/** 다음 화면으로 넘어가는 시간. */
export const LEAVE_MS = 450;
/** 맨 아래의 주소와 버전 줄. */
export const FOOT = 44;

/** 패를 놓는 자리의 몫. */
export const FILL = 2 / 3;

export interface OpeningLook {
  /** 로고를 보인다. */
  logo: boolean;
  /** 뒤의 패가 놓인 정도(0 … 1). */
  rise: number;
  /** 다음 화면으로 넘어간 정도(0 … 1). */
  leave: number;
}

const smooth = (t: number): number => {
  const k = Math.max(0, Math.min(1, t));
  return k * k * (3 - 2 * k);
};

export class Opening {
  private came: number | null = null;
  private ready: number | null = null;
  private skipped: number | null = null;

  constructor(private logo = true) {}

  skip(now: number): void { this.skipped ??= now; }

  /** 지금의 모습. 다 끝났으면 null. 저장된 게임을 읽기 전(ready 가 아닌 동안)에는 끝나지 않는다. */
  look(now: number, logoShown: boolean, ready: boolean): OpeningLook | null {
    if (logoShown) this.came ??= now;
    if (ready) this.ready ??= now;
    const { logo } = this;
    if (this.ready === null || (logo && this.came === null)) return { logo, rise: 0, leave: 0 };
    const came = this.came ?? this.ready;
    const from = !logo ? this.ready : this.skipped === null ? Math.max(came + STAY_MS, this.ready + RISE_MS) : Math.max(this.skipped, came, this.ready);
    if (now >= from + LEAVE_MS) return null;
    return { logo, rise: Math.max(0, Math.min(1, (now - this.ready) / RISE_MS)), leave: smooth((now - from) / LEAVE_MS) };
  }
}

/** 캔버스 바깥의 색: 로고 화면의 밝은 천에서 게임의 짙은 천으로. */
export function surroundOf(look: OpeningLook | null): string {
  if (!look) return FELT_DEEP;
  const part = (color: string, i: number): number => parseInt(color.slice(1 + i * 2, 3 + i * 2), 16);
  return `rgb(${[0, 1, 2].map(i => Math.round(part(FELT, i) + (part(FELT_DEEP, i) - part(FELT, i)) * look.leave)).join(', ')})`;
}

/** n 비트 LFSR 의 되먹임 값(n = 2 … 12). 1 에서 시작하면 1 … 2ⁿ-1 을 한 번씩만 지나 1 로 돌아온다. */
const TAPS = [0x3, 0x6, 0xc, 0x14, 0x30, 0x60, 0xb8, 0x110, 0x240, 0x500, 0xe08];

/** 0 … count-1 을 한 번씩만 지나는, 흩어진 순서. 언제나 같다. count 는 4095 까지. */
export function scatter(count: number): number[] {
  const order: number[] = [], taps = TAPS.find((_, i) => 2 ** (i + 2) > count);
  if (taps === undefined) throw new Error(`scatter: ${count}`);
  let v = 1;
  do {
    if (v <= count) order.push(v - 1);
    v = v & 1 ? (v >> 1) ^ taps : v >> 1;
  } while (v !== 1);
  return order;
}

/** count 개 가운데 nth 번째로 놓이는 패가 놓인 정도(0 … 1). */
export function popOf(rise: number, nth: number, count: number): number {
  return smooth((rise * RISE_MS - (RISE_MS - POP_MS) * nth / Math.max(1, count - 1)) / POP_MS);
}

/** 로고 화면에서 로고의 자리. ratio 는 그림의 높이 ÷ 너비. */
export function openingLogo(width: number, height: number, ratio: number): Rect {
  const w = Math.min(width * 0.9, (height - FOOT) * 0.72 / ratio, 640), h = w * ratio;
  return { x: (width - w) / 2, y: (height - FOOT - h) / 2, w, h };
}
