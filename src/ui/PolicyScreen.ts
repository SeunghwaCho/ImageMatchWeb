// 개인정보 처리방침. 구글 플레이는 앱 안에서도 방침을 볼 수 있게 하라고 한다. 인터넷 없이 읽도록 글을 그대로 넣었다.
// 같은 글이 블로그(POLICY_URL)에도 있다: 한쪽을 고치면 다른 쪽도 고친다(ImageMatch 의 store/privacy_policy.md).
import { Measure, wrap } from '../help/HelpBook';
import { Button, Rect } from './Layout';
import { GOLD, INK, IVORY, SOFT, paintKey, write } from './paint';

export const POLICY_URL = 'chobocho.tistory.com/2461510';

/** [제목, 글…] */
export const POLICY: readonly (readonly string[])[] = [
  ['1. 수집하는 개인정보', '이 게임은 개인정보를 수집하지 않습니다. 회원 가입과 광고, 결제, 이용자 분석 도구가 없습니다.', '안드로이드 앱에는 인터넷 권한이 없어 앱이 스스로 정보를 밖으로 보내지 않습니다.'],
  ['2. 기기에 저장하는 것', '게임을 이어 할 수 있도록 하던 판, 점수와 별, 고른 캐릭터, 소리와 진동 같은 설정을 기기에 저장합니다. 개발자는 이 내용을 볼 수 없습니다.'],
  ['3. 권한', '안드로이드 앱은 진동 권한만 사용합니다. 카메라, 위치, 연락처, 저장 공간 권한은 요청하지 않습니다.'],
  ['4. 제3자 제공', '개발자는 이용자의 정보를 누구에게도 제공하거나 팔지 않습니다.', '기기에서 안드로이드 백업을 켜 두었다면, 저장된 게임 데이터가 이용자 본인의 구글 계정에 백업될 수 있습니다. 이 백업은 구글이 관리하며 개발자는 볼 수 없습니다.', '구글 플레이는 구글의 개인정보처리방침에 따라 설치 수나 비정상 종료 같은 통계를 개발자에게 제공할 수 있습니다.'],
  ['5. 보관과 삭제', '저장된 게임 데이터는 이용자가 지울 때까지 기기에 남습니다. 기기 설정에서 앱의 데이터를 지우거나 앱을 삭제하면 기기에서 지워집니다. 구글 계정의 백업은 구글 계정이나 기기의 백업 설정에서 관리할 수 있습니다.'],
  ['6. 어린이', '이 게임은 어린이를 포함한 누구의 개인정보도 수집하지 않습니다.'],
  ['7. 방침의 변경', `내용이 바뀌면 ${POLICY_URL} 에 알리고 시행일을 고칩니다.`],
  ['8. 문의', '개발자: chobocho', '구글 플레이의 앱 페이지에 있는 개발자 연락처로 문의해 주세요.'],
];

export interface PolicyLine { text: string; head: boolean; /** 이 줄 위의 빈자리(줄 높이의 몫). */ gap: number }

const GAP = 8;

export class PolicyScreen {
  isOpen = false;
  private page = 0;
  private cut: { key: string; pages: PolicyLine[][] } = { key: '', pages: [] };

  constructor(private measure: Measure) {}

  open(): void { this.isOpen = true; this.page = 0; }
  close(): void { this.isOpen = false; }
  turn(by: number, w: number, h: number): void { this.page = Math.max(0, Math.min(this.pages(w, h).length - 1, this.at(w, h) + by)); }
  /** 화면이 커져 쪽이 줄었으면 마지막 쪽이다. */
  at(w: number, h: number): number { return Math.min(this.page, this.pages(w, h).length - 1); }

  /** 글이 놓이는 자리와 글자 크기. */
  body(w: number, h: number): Rect & { px: number; line: number } {
    const low = h < 480, px = low ? 14 : Math.min(20, Math.max(16, Math.min(w, h) * 0.024));
    const y = low ? 50 : 96, bw = Math.min(w - 40, 760);
    return { x: (w - bw) / 2, y, w: bw, h: this.foot(w, h).y - y - 12, px, line: px * 1.5 };
  }

  /** 화면에 맞게 나눈 쪽들. 제목만 남기고 쪽을 넘기지 않는다. */
  pages(w: number, h: number): PolicyLine[][] {
    const key = `${w}|${h}`;
    if (this.cut.key === key) return this.cut.pages;
    const b = this.body(w, h), most = b.h / b.line;
    const lines: PolicyLine[] = POLICY.flatMap(([title, ...paras], s) => [
      ...wrap(title, b.w, b.px * 1.1, true, this.measure).map((text, i) => ({ text, head: true, gap: s > 0 && i === 0 ? 0.7 : 0 })),
      ...paras.flatMap(p => wrap(p, b.w, b.px, false, this.measure).map((text, i) => ({ text, head: false, gap: i === 0 ? 0.2 : 0 }))),
    ]);
    const pages: PolicyLine[][] = [[]];
    let used = 0;
    for (const line of lines) {
      let now = pages[pages.length - 1];
      if (now.length > 0 && used + line.gap + 1 > most) {
        let n = now.length;
        while (n > 1 && now[n - 1].head) n--;
        pages.push(now = now.splice(n));
        used = now.length;
      }
      used += (now.length > 0 ? line.gap : 0) + 1;
      now.push(line);
    }
    this.cut = { key, pages };
    return pages;
  }

  buttons(w: number, h: number): Button[] {
    const f = this.foot(w, h), side = Math.min(f.w * 0.27, 150), mid = Math.min(f.w - side * 2 - GAP * 2, 240);
    const x = (w - side * 2 - mid - GAP * 2) / 2, at = this.at(w, h);
    const list: Button[] = [];
    if (at > 0) list.push({ id: 'policy-prev', text: '이전', command: { type: 'POLICY', to: 'prev' }, x, y: f.y, w: side, h: f.h });
    list.push({ id: 'policy-close', text: '닫기', command: { type: 'POLICY', to: 'close' }, primary: true, x: x + side + GAP, y: f.y, w: mid, h: f.h });
    if (at < this.pages(w, h).length - 1) list.push({ id: 'policy-next', text: '다음', command: { type: 'POLICY', to: 'next' }, x: x + side + mid + GAP * 2, y: f.y, w: side, h: f.h });
    return list;
  }

  draw(ctx: CanvasRenderingContext2D, w: number, h: number, buttons: Button[], pressed: Rect | null): void {
    const low = h < 480, b = this.body(w, h), pages = this.pages(w, h), at = this.at(w, h);
    write(ctx, '개인정보 처리방침', w / 2, low ? 18 : 40, low ? 20 : Math.min(28, w * 0.07), IVORY, 'center', 900, w - 24);
    write(ctx, `시행일 2027년 1월 1일${pages.length > 1 ? `  ·  ${at + 1} / ${pages.length}` : ''}`, w / 2, low ? 38 : 70, low ? 12 : 14, SOFT, 'center', 600, w - 24);
    let y = b.y;
    pages[at].forEach((line, i) => {
      if (i > 0) y += line.gap * b.line;
      write(ctx, line.text, b.x, y + b.line / 2, line.head ? b.px * 1.1 : b.px, line.head ? GOLD : IVORY, 'left', line.head ? 800 : 500, b.w);
      y += b.line;
    });
    for (const k of buttons) {
      const cy = paintKey(ctx, k.x, k.y, k.w, k.h, !!k.primary, pressed !== null && pressed.x === k.x && pressed.y === k.y);
      write(ctx, k.text ?? '', k.x + k.w / 2, cy + 1, k.h * 0.38, INK, 'center', 800, k.w * 0.9);
    }
  }

  private foot(w: number, h: number): Rect {
    const bh = h < 480 ? 44 : Math.min(60, Math.max(48, h * 0.07));
    return { x: 12, y: h - bh - (h < 480 ? 8 : 18), w: w - 24, h: bh };
  }
}
