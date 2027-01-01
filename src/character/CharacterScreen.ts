// 캐릭터를 고르는 화면. 단추로 이루어져 있어 누르기, 글쇠, 조이패드가 다른 화면과 똑같이 듣는다.
import { Button, Rect } from '../ui/Layout';
import { FELT, GOLD, INK, IVORY, SOFT, paintKey, roundRect, write } from '../ui/paint';
import { FaceArt } from './FaceArt';
import { Character, PEOPLE, Roster, pickedOne } from './roster';

interface Grid { cols: number; cell: number; label: number; x: number; y: number; stepX: number; stepY: number }

const GAP = 10;

export class CharacterScreen {
  isOpen = false;

  open(): void { this.isOpen = true; }
  close(): void { this.isOpen = false; }

  buttons(w: number, h: number): Button[] {
    const g = this.grid(w, h, PEOPLE.length);
    const at = (i: number): Rect => ({
      x: g.x + (i % g.cols) * g.stepX, y: g.y + Math.floor(i / g.cols) * g.stepY, w: g.cell, h: g.cell + g.label,
    });
    const list: Button[] = PEOPLE.map((c, i) => ({
      id: `char-${c.id}` as const, text: c.name, command: { type: 'CHARACTER', to: 'pick', id: c.id }, ...at(i),
    }));
    const foot = this.foot(w, h), bw = Math.min((foot.w - GAP) / 2, 260);
    list.push({ id: 'char-close', text: '확인', command: { type: 'CHARACTER', to: 'close' }, primary: true, x: (w - bw) / 2, y: foot.y, w: bw, h: foot.h });
    return list;
  }

  draw(ctx: CanvasRenderingContext2D, w: number, h: number, r: Roster, buttons: Button[], faces: FaceArt, pressed: Rect | null): void {
    const low = h < 480;
    const me = pickedOne(r);
    const title = low ? 22 : Math.min(30, w * 0.07);
    write(ctx, '내 캐릭터', w / 2, low ? 22 : this.head(h) * 0.38, title, IVORY, 'center', 900, w - 24);
    write(ctx, `지금 고른 사람: ${me.name}`, w / 2, low ? 45 : this.head(h) * 0.74, low ? 12 : 14, SOFT, 'center', 600, w - 24);
    const people = new Map(PEOPLE.map(c => [`char-${c.id}`, c] as [string, Character]));
    for (const b of buttons) {
      const c = people.get(b.id);
      if (c) this.drawOne(ctx, b, c, c.id === r.picked, faces);
      else {
        const down = pressed !== null && pressed.x === b.x && pressed.y === b.y;
        const cy = paintKey(ctx, b.x, b.y, b.w, b.h, !!b.primary, down);
        write(ctx, b.text ?? '', b.x + b.w / 2, cy + 1, b.h * 0.38, INK, 'center', 800, b.w * 0.9);
      }
    }
  }

  private drawOne(ctx: CanvasRenderingContext2D, b: Button, c: Character, picked: boolean, faces: FaceArt): void {
    if (picked) {
      roundRect(ctx, b.x - 3, b.y - 3, b.w + 6, b.h + 5, b.w * 0.14);
      ctx.fillStyle = FELT;
      ctx.fill();
    }
    faces.draw(ctx, c, picked ? 'happy' : 'normal', b.x + b.w * 0.04, b.y + b.w * 0.04, b.w * 0.92, picked);
    write(ctx, b.text ?? '', b.x + b.w / 2, b.y + b.w + (b.h - b.w) * 0.42, (b.h - b.w) * 0.68, picked ? GOLD : IVORY, 'center', picked ? 800 : 600, b.w);
  }

  private head(h: number): number { return h < 480 ? 60 : Math.min(120, Math.max(84, h * 0.13)); }

  private foot(w: number, h: number): Rect {
    const bh = h < 480 ? 44 : Math.min(60, Math.max(48, h * 0.07));
    return { x: 12, y: h - bh - (h < 480 ? 8 : 18), w: w - 24, h: bh };
  }

  /** 얼굴이 가장 커지는 칸 수로 놓는다. */
  private grid(w: number, h: number, n: number): Grid {
    const top = this.head(h), room = this.foot(w, h).y - top - GAP;
    const wide = Math.min(w - 28, 1100);
    let best: Grid | null = null;
    for (let cols = 2; cols <= n; cols++) {
      const rows = Math.ceil(n / cols);
      const cell = Math.min((wide - GAP * (cols - 1)) / cols, ((room - GAP * (rows - 1)) / rows) / 1.24, 150);
      if (best && cell <= best.cell) continue;
      const label = cell * 0.24, stepX = cell + GAP, stepY = cell + label + GAP;
      best = {
        cols, cell, label, stepX, stepY,
        x: (w - (stepX * cols - GAP)) / 2, y: top + Math.max(0, (room - (stepY * rows - GAP)) / 2),
      };
    }
    return best!;
  }
}
