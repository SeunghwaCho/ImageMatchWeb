// 스테이지를 고르는 화면. 지나온 스테이지를 다시 해서 별을 더 받는다. 캐릭터 화면처럼 단추로만 이루어져 있다.
import { Records } from '../game/Records';
import { Button, Rect } from './Layout';
import { FELT, GOLD, INK, IVORY, SOFT, TRACK, paintKey, paintStar, roundRect, write } from './paint';

export const PER_PAGE = 20;
const GAP = 8;

export class StageScreen {
  isOpen = false;
  /** 0 부터 센 쪽. */
  page = 0;

  /** 지금까지 간 데가 보이는 쪽을 편다. */
  open(high: number): void { this.isOpen = true; this.page = this.pageOf(high); }
  close(): void { this.isOpen = false; }

  turn(by: number, high: number): void { this.page = Math.max(0, Math.min(this.pageOf(high), this.page + by)); }
  private pageOf(stage: number): number { return Math.floor((Math.max(1, stage) - 1) / PER_PAGE); }

  buttons(w: number, h: number, high: number): Button[] {
    const list: Button[] = this.cells(w, h).filter(c => c.stage <= high).map(({ stage, ...at }) => ({
      id: `stage-${stage}` as const, text: String(stage), command: { type: 'STAGE', stage }, ...at,
    }));
    const f = this.foot(w, h), side = Math.min(f.w * 0.27, 150), mid = Math.min(f.w - side * 2 - GAP * 2, 240);
    const x = (w - side * 2 - mid - GAP * 2) / 2;
    if (this.page > 0) list.push({ id: 'stages-prev', text: '이전', command: { type: 'STAGES', to: 'prev' }, x, y: f.y, w: side, h: f.h });
    list.push({ id: 'stages-close', text: '닫기', command: { type: 'STAGES', to: 'close' }, primary: true, x: x + side + GAP, y: f.y, w: mid, h: f.h });
    if (this.page < this.pageOf(high)) list.push({ id: 'stages-next', text: '다음', command: { type: 'STAGES', to: 'next' }, x: x + side + mid + GAP * 2, y: f.y, w: side, h: f.h });
    return list;
  }

  draw(ctx: CanvasRenderingContext2D, w: number, h: number, high: number, now: number, records: Records, buttons: Button[], pressed: Rect | null): void {
    const low = h < 480, mid = w / 2;
    write(ctx, '스테이지', mid, low ? 20 : this.head(h) * 0.36, low ? 22 : Math.min(30, w * 0.07), IVORY, 'center', 900, w - 24);
    write(ctx, `모은 별 ${records.total}개 · 최고 ${high} 스테이지`, mid, low ? 42 : this.head(h) * 0.72, low ? 12 : 14, SOFT, 'center', 600, w - 24);
    for (const { stage, ...r } of this.cells(w, h)) {
      const open = stage <= high, edge = Math.min(r.w, r.h) * 0.16;
      roundRect(ctx, r.x, r.y, r.w, r.h, edge);
      ctx.fillStyle = open ? FELT : TRACK;
      ctx.fill();
      if (stage === now && open) {
        ctx.strokeStyle = GOLD;
        ctx.lineWidth = 3;
        ctx.stroke();
      }
      const size = Math.min(r.h * 0.42, r.w * 0.36);
      write(ctx, String(stage), r.x + r.w / 2, r.y + r.h * (open ? 0.36 : 0.5), size, open ? IVORY : 'rgba(169, 207, 194, 0.4)', 'center', 800, r.w * 0.9);
      if (!open) continue;
      const got = records.starsOf(stage), s = Math.min(r.h * 0.15, r.w * 0.13);
      for (let i = 0; i < 3; i++) paintStar(ctx, r.x + r.w / 2 + (i - 1) * s * 2.15, r.y + r.h * 0.77, s, i < got);
    }
    for (const b of buttons) {
      if (!b.id.startsWith('stages-')) continue;
      const cy = paintKey(ctx, b.x, b.y, b.w, b.h, !!b.primary, pressed !== null && pressed.x === b.x && pressed.y === b.y);
      write(ctx, b.text ?? '', b.x + b.w / 2, cy + 1, b.h * 0.38, INK, 'center', 800, b.w * 0.9);
    }
  }

  private head(h: number): number { return h < 480 ? 56 : Math.min(110, Math.max(80, h * 0.12)); }

  private foot(w: number, h: number): Rect {
    const bh = h < 480 ? 44 : Math.min(60, Math.max(48, h * 0.07));
    return { x: 12, y: h - bh - (h < 480 ? 8 : 18), w: w - 24, h: bh };
  }

  /** 이 쪽의 스테이지들의 자리. 넓은 화면은 한 줄에 열 칸이나 일곱 칸, 좁은 화면은 네 칸이나 다섯 칸. */
  private cells(w: number, h: number): (Rect & { stage: number })[] {
    const top = this.head(h), room = this.foot(w, h).y - top - GAP * 2, wide = Math.min(w - 24, 1100);
    let best = { cols: 4, cw: 0, ch: 0, size: 0 };
    for (const cols of [4, 5, 7, 10]) {
      const rows = Math.ceil(PER_PAGE / cols);
      const cw = Math.min(150, (wide - GAP * (cols - 1)) / cols), ch = Math.min(cw * 1.05, (room - GAP * (rows - 1)) / rows);
      if (Math.min(cw, ch) > best.size) best = { cols, cw, ch, size: Math.min(cw, ch) };
    }
    const { cols, cw, ch } = best, rows = Math.ceil(PER_PAGE / cols);
    const x = (w - (cw + GAP) * cols + GAP) / 2, y = top + GAP / 2 + Math.max(0, (room - (ch + GAP) * rows + GAP) / 2);
    return Array.from({ length: PER_PAGE }, (_, i) => ({
      stage: this.page * PER_PAGE + i + 1, x: x + (i % cols) * (cw + GAP), y: y + Math.floor(i / cols) * (ch + GAP), w: cw, h: ch,
    }));
  }
}
