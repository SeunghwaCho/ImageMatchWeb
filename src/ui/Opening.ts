// 켤 때의 로고 화면. 검은 바탕에 로고만 또렷하게 나왔다가, 바탕이 게임의 녹색이 되면서
// 로고는 시작 메뉴의 제자리로 가고 단추들이 나타난다. 누르면 바로 넘어간다.
// 설정에서 로고를 끄면 게임을 읽는 동안 검은 바탕만 보인다.
import { Rect } from './Layout';
import { FELT_DEEP, NIGHT } from './paint';

/** 로고만 보이는 시간. 게임을 다 읽지 못했으면 더 길어진다. */
export const ALONE_MS = 700;
/** 첫 화면으로 넘어가는 시간. */
export const LEAVE_MS = 500;
/** 맨 아래의 주소와 버전 줄. */
export const FOOT = 44;

export interface OpeningLook {
  /** 로고를 보인다. */
  logo: boolean;
  /** 첫 화면으로 넘어간 정도(0 … 1). */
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
    if (this.ready === null || (logo && this.came === null)) return { logo, leave: 0 };
    const came = this.came ?? this.ready;
    const from = logo ? Math.max(this.ready, Math.min(came + ALONE_MS, Math.max(came, this.skipped ?? Infinity))) : this.ready;
    return now >= from + LEAVE_MS ? null : { logo, leave: smooth((now - from) / LEAVE_MS) };
  }
}

/** 캔버스 바깥의 색: 로고 화면의 검은색에서 게임의 녹색으로, 안쪽과 나란히 바뀐다. */
export function surroundOf(look: OpeningLook | null): string {
  if (!look) return FELT_DEEP;
  const part = (color: string, i: number): number => parseInt(color.slice(1 + i * 2, 3 + i * 2), 16);
  return `rgb(${[0, 1, 2].map(i => Math.round(part(NIGHT, i) + (part(FELT_DEEP, i) - part(NIGHT, i)) * look.leave)).join(', ')})`;
}

/** 로고 화면에서 로고의 자리. ratio 는 그림의 높이 ÷ 너비. */
export function openingLogo(width: number, height: number, ratio: number): Rect {
  const w = Math.min(width * 0.9, (height - FOOT) * 0.72 / ratio, 640), h = w * ratio;
  return { x: (width - w) / 2, y: (height - FOOT - h) / 2, w, h };
}
