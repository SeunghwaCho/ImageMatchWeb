// 도움말의 배치와 그리기(mahjong 의 helpview.ts 를 본떴다).
// 글자는 화면이 허락하는 한 크게 놓는다. 읽을 만한 크기로 다 들어가지 않으면 글자를 줄이지 않고 쪽을 몇 장면으로 나눈다.
// 낮고 넓은 화면에서는 책을 펼친 것처럼 두 단으로 놓는다. 스크롤은 없다.
import { Board } from '../game/Board';
import { BoardProfile, WALL } from '../game/BoardProfile';
import { Button } from '../ui/Layout';
import { roundRect } from '../ui/paint';
import { BOARD_TILES, BoardFig, Face, Fig, HELP_PAGES, HelpBlock, HelpPage, ICE, STONE } from './pages';

/** 글자의 폭(px). 그리는 쪽과 시험이 저마다 준다. */
export type Measure = (text: string, px: number, bold: boolean) => number;
export interface HelpArt {
  block(id: number): CanvasImageSource;
  cell(what: 'wall' | 'ice'): CanvasImageSource;
  button(id: string): CanvasImageSource | undefined;
  face(f: Face): HTMLImageElement | undefined;
}
type Pen = { ctx: CanvasRenderingContext2D; art: HelpArt };
type Op = (pen: Pen, x: number, y: number) => void;
/** 위에서 아래로 쌓이는 토막 하나. */
interface Part { ops: Op[]; h: number }
export interface Fitted extends Part { k: number; cols: number }
interface Box { x: number; y: number; w: number; h: number; bodyX: number; bodyY: number; bodyW: number; bodyH: number; low: boolean }

const SCALES = [2, 1.8, 1.6, 1.45, 1.3, 1.2, 1.1, 1, 0.94, 0.88, 0.82];
/** 장면을 더 나눌 수 없을 때만 쓰는 작은 글자. */
const LAST_RESORT = [0.75, 0.68, 0.6];
const MOST_SCENES = 6;
const COLUMN_GAP = 20;
const PAPER = '#f2eee3', INK = '#20233f', CREAM = '#fff6d6', EDGE = '#1d2150', SLATE = '#2b3050';

export const fontOf = (px: number, bold: boolean): string => `${bold ? 'bold ' : ''}${px}px sans-serif`;
const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

/** 띄어쓰기에서 줄을 바꾼다. 한 낱말이 줄보다 길면 글자에서 끊는다. */
export function wrap(text: string, width: number, px: number, bold: boolean, measure: Measure): string[] {
  const out: string[] = [];
  for (const para of text.split('\n')) {
    let line = '';
    for (let word of para.split(' ')) {
      const joined = line ? `${line} ${word}` : word;
      if (measure(joined, px, bold) <= width) { line = joined; continue; }
      if (line) out.push(line);
      while (word.length > 1 && measure(word, px, bold) > width) {
        let n = word.length - 1;
        while (n > 1 && measure(word.slice(0, n), px, bold) > width) n--;
        out.push(word.slice(0, n));
        word = word.slice(n);
      }
      line = word;
    }
    out.push(line);
  }
  return out;
}

/** 그 그림에서 누르면 사라지는 타일들. 진짜 규칙으로 센다. */
export function solve(fig: BoardFig): { x: number; y: number }[] {
  const width = fig.rows[0].length, height = fig.rows.length;
  const b = new Board(width, height, BoardProfile.blockKind);
  b.fromJSON({
    width, height, blockCount: 0, blockKind: BoardProfile.blockKind,
    board: fig.rows.map(r => [...r].map(c => (c === STONE ? WALL : BOARD_TILES[c] ?? 0))),
    ice: fig.rows.flatMap((r, y) => [...r].flatMap((c, x) => (c === ICE ? [[x, y]] : []))),
  });
  return b.getRemovableBlocks(...fig.tap).map(({ x, y }) => ({ x, y }));
}

function write(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, px: number, bold: boolean, color: string, align: CanvasTextAlign = 'left'): void {
  ctx.font = fontOf(px, bold);
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(s, x, y);
}

export class HelpBook {
  /** 닫혀 있으면 null, 0 은 목차, 1부터 쪽. */
  private page: number | null = null;
  private scene = 0;
  private fits = new Map<string, Fitted>();
  private cuts = new Map<string, HelpPage[]>();

  constructor(private measure: Measure, private pages: readonly HelpPage[] = HELP_PAGES) {}

  get isOpen(): boolean { return this.page !== null; }
  get at(): { page: number; scene: number } { return { page: this.page ?? 0, scene: this.scene }; }

  open(): void { this.go(0); }
  close(): void { this.page = null; }
  go(page: number): void { this.page = clamp(page, 0, this.pages.length); this.scene = 0; }

  /** 한 장면 넘긴다. 첫 쪽의 앞은 목차다. */
  turn(d: 1 | -1, w: number, h: number): void {
    const page = this.page ?? 0;
    const scenes = this.scenesOf(page, w, h).length;
    const scene = Math.min(this.scene, scenes - 1) + d;
    if (page > 0 && scene >= 0 && scene < scenes) { this.scene = scene; return; }
    if (page + d < 0 || page + d > this.pages.length) return;
    this.page = page + d;
    this.scene = d > 0 ? 0 : Math.max(0, this.scenesOf(this.page, w, h).length - 1);
  }

  /** 그 크기의 화면에서 쪽(1부터)의 장면들. */
  scenesOf(page: number, w: number, h: number): HelpPage[] {
    if (page < 1) return [];
    const { bodyW, bodyH } = this.box(w, h);
    const key = `${page}|${bodyW}|${bodyH}`;
    let hit = this.cuts.get(key);
    if (!hit) {
      hit = this.cut(this.pages[page - 1], bodyW, bodyH);
      if (this.cuts.size > 100) this.cuts.clear();
      this.cuts.set(key, hit);
    }
    return hit;
  }

  /** 장면 하나가 놓인 모습과 쓸 수 있는 높이. */
  fitted(scene: HelpPage, w: number, h: number): { fit: Fitted; room: number } {
    const { bodyW, bodyH } = this.box(w, h);
    return { fit: this.fit(scene, bodyW, bodyH), room: bodyH };
  }

  buttons(w: number, h: number): Button[] {
    if (this.page === null) return [];
    const b = this.box(w, h);
    const bh = b.low ? 38 : 48;
    const y = b.y + b.h - bh - (b.low ? 8 : 12);
    const gap = 8;
    const line = (list: [Button['id'], string, Button['command'], boolean?][]): Button[] => {
      const bw = (b.bodyW - gap * (list.length - 1)) / list.length;
      return list.map(([id, text, command, primary], i) => ({ id, text, command, primary, x: b.bodyX + i * (bw + gap), y, w: bw, h: bh }));
    };
    if (this.page === 0) {
      return [
        ...this.contents(b),
        ...line([['help-close', '닫기', { type: 'HELP', to: 'close' }], ['help-next', '처음부터 읽기', { type: 'HELP', to: 'next' }, true]]),
      ];
    }
    const last = this.page === this.pages.length && this.scene >= this.scenesOf(this.page, w, h).length - 1;
    const close: [Button['id'], string, Button['command'], boolean?] = ['help-close', '닫기', { type: 'HELP', to: 'close' }, last];
    return line([
      ['help-prev', '이전', { type: 'HELP', to: 'prev' }],
      ['help-list', '목차', { type: 'HELP', to: 'contents' }],
      ...(last ? [close] : [close, ['help-next', '다음', { type: 'HELP', to: 'next' }, true] as [Button['id'], string, Button['command'], boolean]]),
    ]);
  }

  draw(ctx: CanvasRenderingContext2D, w: number, h: number, art: HelpArt): void {
    if (this.page === null) return;
    const b = this.box(w, h);
    ctx.save();
    roundRect(ctx, b.x, b.y, b.w, b.h, 16);
    ctx.fillStyle = PAPER;
    ctx.fill();
    ctx.strokeStyle = EDGE;
    ctx.lineWidth = 3;
    ctx.stroke();

    const titleY = b.y + (b.low ? 20 : 28);
    const page = this.page ? this.pages[this.page - 1] : null;
    write(ctx, page ? page.title : '도움말', w / 2, titleY, b.low ? 18 : 22, true, INK, 'center');
    if (page) {
      const scenes = this.scenesOf(this.page, w, h);
      const at = Math.min(this.scene, scenes.length - 1);
      const sub = scenes.length > 1 ? `-${at + 1}` : '';
      write(ctx, `${this.page}${sub} / ${this.pages.length}`, b.x + b.w - 16, titleY, 13, false, '#5b5f7d', 'right');
      const fit = this.fit(scenes[at], b.bodyW, b.bodyH);
      const top = b.bodyY + Math.max(0, (b.bodyH - fit.h) / 2.6);
      for (const op of fit.ops) op({ ctx, art }, b.bodyX, top);
      if (fit.cols === 2) {
        ctx.fillStyle = 'rgba(29, 33, 80, 0.15)';
        ctx.fillRect(b.bodyX + b.bodyW / 2 - 0.5, b.bodyY, 1, b.bodyH);
      }
    }
    for (const btn of this.buttons(w, h)) this.drawButton(ctx, btn);
    ctx.restore();
  }

  // ── 창과 단추 ──

  private box(w: number, h: number): Box {
    const low = h < 520;
    const bw = Math.min(w - 12, 1000);
    const bh = Math.min(h - 12, 1400);
    const x = Math.round((w - bw) / 2);
    const y = Math.round((h - bh) / 2);
    const head = low ? 38 : 52;
    const foot = low ? 54 : 74;
    return { x, y, w: bw, h: bh, low, bodyX: x + 14, bodyY: y + head, bodyW: bw - 28, bodyH: bh - head - foot };
  }

  /** 목차의 줄들. 누를 만한 높이가 되도록 칸을 나눈다. */
  private contents(b: Box): Button[] {
    const n = this.pages.length;
    let cols = 1;
    while (b.bodyH / Math.ceil(n / cols) < 42 && cols < 3) cols++;
    const rows = Math.ceil(n / cols);
    const step = Math.min(76, b.bodyH / rows);
    const bw = (b.bodyW - 8 * (cols - 1)) / cols;
    const top = b.bodyY + (b.bodyH - step * rows) / 2;
    return this.pages.map((p, i) => ({
      id: `help-page-${i + 1}` as const, text: `${i + 1}. ${p.title}`, command: { type: 'HELP', to: i + 1 },
      x: b.bodyX + Math.floor(i / rows) * (bw + 8), y: top + (i % rows) * step, w: bw, h: step - 8,
    }));
  }

  private drawButton(ctx: CanvasRenderingContext2D, b: Button): void {
    const entry = b.id.startsWith('help-page');
    roundRect(ctx, b.x, b.y, b.w, b.h, Math.min(10, b.h / 3));
    ctx.fillStyle = b.primary ? '#17745d' : entry ? '#1a6150' : '#5d6a72';
    ctx.fill();
    const text = b.text ?? '';
    let px = clamp(b.h * 0.42, 13, 22);
    while (px > 10 && this.measure(text, px, true) > b.w - 12) px--;
    write(ctx, text, entry ? b.x + 16 : b.x + b.w / 2, b.y + b.h / 2 + 1, px, true, '#fff', entry ? 'left' : 'center');
  }

  // ── 배치 ──

  /** 모든 장면이 읽을 만한 크기로 들어가는 가장 적은 수로 나눈다. 가장 높은 장면이 가장 낮아지는 자리에서 끊는다. */
  private cut(page: HelpPage, w: number, h: number): HelpPage[] {
    const readable = (p: HelpPage): boolean => this.fit(p, w, h).k >= SCALES[SCALES.length - 1];
    let out = [page];
    const heights = page.blocks.map(b => this.parts([b], w >= 560 ? (w - COLUMN_GAP) / 2 : w, SCALES[SCALES.length - 1])[0].h + 8);
    for (let n = 1; n <= Math.min(MOST_SCENES, page.blocks.length); n++) {
      out = this.split(heights, n).map(([from, to]) => ({ title: page.title, blocks: page.blocks.slice(from, to) }));
      if (out.every(readable)) break;
    }
    return out;
  }

  private split(heights: number[], n: number): [number, number][] {
    const fill = (most: number): number[] => {
      const at = [0];
      let sum = 0;
      heights.forEach((v, i) => { if (sum && sum + v > most) { at.push(i); sum = 0; } sum += v; });
      return at;
    };
    let lo = Math.max(...heights);
    let hi = heights.reduce((a, b) => a + b, 0);
    while (hi - lo > 1) { const mid = (lo + hi) / 2; if (fill(mid).length <= n) hi = mid; else lo = mid; }
    const at = fill(hi);
    return at.map((from, i) => [from, at[i + 1] ?? heights.length]);
  }

  private fit(page: HelpPage, w: number, h: number): Fitted {
    const key = `${this.pages.findIndex(p => p.title === page.title)}|${page.blocks.length}|${JSON.stringify(page.blocks[0])}|${w}|${h}`;
    const hit = this.fits.get(key);
    if (hit) return hit;
    let out: Fitted | null = null;
    for (const k of [...SCALES, ...LAST_RESORT]) {
      for (const cols of w >= 560 && page.blocks.length > 1 ? [1, 2] : [1]) {
        const cw = cols === 1 ? Math.min(w, 430 * k + 200) : (w - COLUMN_GAP) / 2;
        const s = this.stack(this.parts(page.blocks, cw, k), cols, cw, 9 * k);
        if (s.h > h && k !== LAST_RESORT[LAST_RESORT.length - 1]) continue;
        const dx = cols === 1 ? (w - cw) / 2 : 0;
        out = { h: s.h, k, cols, ops: s.ops.map((op): Op => (pen, x, y) => op(pen, x + dx, y)) };
        break;
      }
      if (out) break;
    }
    if (this.fits.size > 200) this.fits.clear();
    this.fits.set(key, out!);
    return out!;
  }

  private stack(parts: Part[], cols: number, w: number, gap: number): Part {
    const tall = (list: Part[]): number => list.reduce((a, p) => a + p.h, 0) + gap * Math.max(0, list.length - 1);
    const ops: Op[] = [];
    const put = (list: Part[], dx: number): void => {
      let y = 0;
      for (const p of list) {
        const at = y;
        for (const op of p.ops) ops.push((pen, ox, oy) => op(pen, ox + dx, oy + at));
        y += p.h + gap;
      }
    };
    if (cols === 1) { put(parts, 0); return { ops, h: tall(parts) }; }
    const height = (c: number): number => Math.max(tall(parts.slice(0, c)), tall(parts.slice(c)));
    let cut = 1;
    for (let c = 2; c < parts.length; c++) if (height(c) < height(cut)) cut = c;
    put(parts.slice(0, cut), 0);
    put(parts.slice(cut), w + COLUMN_GAP);
    return { ops, h: height(cut) };
  }

  private parts(blocks: HelpBlock[], w: number, k: number): Part[] {
    return blocks.map(b => (b.k === 'say' ? this.talk(b.face, b.text, w, k) : b.k === 'table' ? this.table(b.rows, w, k) : this.figures(b.figs, w, k)));
  }

  /** 한 사람과 말풍선 하나. 지희는 왼쪽, 보희는 오른쪽. */
  private talk(face: Face, text: string, w: number, k: number): Part {
    const left = face.startsWith('jihee');
    const px = 15.5 * k, lineH = 22 * k, person = 84 * k, col = person * 0.86, tail = 11 * k, padX = 13 * k, padY = 10 * k;
    const room = w - col - tail - 4 * k;
    const lines = wrap(text, room - padX * 2, px, false, this.measure);
    const bw = Math.min(room, Math.max(...lines.map(l => this.measure(l, px, false))) + padX * 2 + 2);
    const bh = lines.length * lineH + padY * 2;
    const h = Math.max(person, bh);
    const bx = left ? col + tail + 2 * k : w - col - tail - 2 * k - bw;
    const by = bh < person ? (h - bh) * 0.45 : 0;
    return { h, ops: [({ ctx, art }, ox, oy) => {
      const img = art.face(face);
      if (img) {
        const s = Math.min(person / img.naturalHeight, (col + 6 * k) / img.naturalWidth);
        const iw = img.naturalWidth * s, ih = img.naturalHeight * s;
        ctx.drawImage(img, ox + (left ? col / 2 : w - col / 2) - iw / 2, oy + h - ih, iw, ih);
      }
      // 꼬리는 얼굴 높이를 가리킨다
      const x = ox + bx, y = oy + by, r = Math.min(15 * k, bh / 2);
      const ty = clamp(oy + h - person * 0.62, y + r + tail * 0.5, Math.max(y + r + tail * 0.5, y + bh - r - tail * 0.2));
      const edge = left ? x : x + bw, tip = left ? x - tail : x + bw + tail, inner = left ? edge + 2 : edge - 2;
      roundRect(ctx, x, y, bw, bh, r);
      ctx.fillStyle = left ? CREAM : '#fff';
      ctx.fill();
      ctx.strokeStyle = EDGE;
      ctx.lineWidth = 2;
      ctx.lineJoin = 'round';
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(inner, ty - tail * 0.5);
      ctx.lineTo(tip, ty + tail * 0.7);
      ctx.lineTo(inner, ty + tail * 0.35);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(edge, ty - tail * 0.5);
      ctx.lineTo(tip, ty + tail * 0.7);
      ctx.lineTo(edge, ty + tail * 0.35);
      ctx.stroke();
      lines.forEach((l, i) => write(ctx, l, x + padX, y + padY + (i + 0.5) * lineH, px, false, INK));
    }] };
  }

  private table(rows: string[][], w: number, k: number): Part {
    const px = 14 * k, lineH = 19 * k, pad = 9 * k, n = rows[0].length;
    const first = Math.min(w * 0.42, Math.max(...rows.map(r => this.measure(r[0], px, true))) + pad);
    const rest = (w - first - pad * 2) / (n - 1);
    const header = rows[0][0] === '';
    let y = 0;
    const laid = rows.map((r, i) => {
      const cells = r.map((c, j) => wrap(c, (j ? rest : first) - pad, px, !j || (header && !i), this.measure));
      const h = Math.max(...cells.map(c => c.length)) * lineH + 9 * k;
      const at = y;
      y += h;
      return { cells, h, at, bold: header && !i };
    });
    return { h: y, ops: [({ ctx }, ox, oy) => {
      laid.forEach((r, i) => {
        ctx.fillStyle = i % 2 ? '#e4deca' : '#fff';
        ctx.fillRect(ox, oy + r.at, w, r.h);
        r.cells.forEach((lines, j) => lines.forEach((l, m) => write(
          ctx, l, ox + pad + (j ? first + (j - 1) * rest : 0), oy + r.at + r.h / 2 + (m - (lines.length - 1) / 2) * lineH, px, !j || r.bold, INK,
        )));
      });
      ctx.strokeStyle = EDGE;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(ox, oy, w, y);
    }] };
  }

  /** 그림 줄: 어두운 판 위에 나란히. 폭이 모자라면 다음 줄로 넘긴다. */
  private figures(figs: Fig[], w: number, k: number): Part {
    const px = 13 * k, lineH = 17 * k, pad = 10 * k, gap = 14 * k;
    const items = figs.map((f) => {
      const cell = (f.k === 'board' ? 27 : 46) * k;
      const fw = f.k === 'board' ? cell * f.rows[0].length : cell;
      const fh = f.k === 'board' ? cell * f.rows.length : cell;
      const lines = f.label.split('\n');
      const sign = f.k === 'board' ? 20 * k : 0;
      const wide = Math.max(fw, ...lines.map((l, i) => this.measure(l, px, true) + (i ? 0 : sign)));
      return { f, cell, fw, fh, lines, sign, wide, h: fh + 5 * k + lines.length * lineH };
    });
    const lines: typeof items[] = [[]];
    let used = 0;
    for (const it of items) {
      if (used && used + gap + it.wide > w - pad * 2) { lines.push([]); used = 0; }
      lines[lines.length - 1].push(it);
      used += (used ? gap : 0) + it.wide;
    }
    const ops: Op[] = [];
    let y = pad;
    for (const line of lines) {
      const total = line.reduce((a, it) => a + it.wide, 0) + gap * (line.length - 1);
      let x = (w - total) / 2;
      for (const it of line) {
        const cx = x + it.wide / 2, top = y;
        ops.push((pen, ox, oy) => {
          drawFig(pen, it.f, ox + cx - it.fw / 2, oy + top, it.cell);
          it.lines.forEach((l, i) => {
            const ly = oy + top + it.fh + 5 * k + (i + 0.5) * lineH;
            const shift = i ? 0 : it.sign / 2;
            write(pen.ctx, l, ox + cx + shift, ly, px, true, '#fff', 'center');
            if (!i && it.f.k === 'board') drawMark(pen.ctx, it.f.mark, ox + cx + shift - this.measure(l, px, true) / 2 - it.sign / 2, ly, 6.5 * k);
          });
        });
        x += it.wide + gap;
      }
      y += Math.max(...line.map(it => it.h)) + 8 * k;
    }
    const h = y - 8 * k + pad * 0.7;
    return { h, ops: [({ ctx }, ox, oy) => {
      roundRect(ctx, ox, oy, w, h, 12 * k);
      ctx.fillStyle = SLATE;
      ctx.fill();
    }, ...ops] };
  }
}

function drawFig({ ctx, art }: Pen, f: Fig, x: number, y: number, cell: number): void {
  if (f.k === 'tile') {
    ctx.drawImage(art.block(0), x, y, cell, cell);
    ctx.drawImage(art.block(f.id), x, y, cell, cell);
    return;
  }
  if (f.k === 'button') {
    const img = art.button(f.id);
    if (img) ctx.drawImage(img, x, y, cell, cell);
    return;
  }
  f.rows.forEach((r, j) => [...r].forEach((c, i) => {
    ctx.drawImage(art.block(0), x + i * cell, y + j * cell, cell, cell);
    if (c === STONE || c === ICE) ctx.drawImage(art.cell(c === STONE ? 'wall' : 'ice'), x + i * cell, y + j * cell, cell, cell);
    if (BOARD_TILES[c]) ctx.drawImage(art.block(BOARD_TILES[c]), x + i * cell, y + j * cell, cell, cell);
  }));
  const mid = (v: number): number => (v + 0.5) * cell;
  const [tx, ty] = f.tap;
  ctx.strokeStyle = '#7fe7ff';
  ctx.lineWidth = Math.max(2, cell * 0.1);
  ctx.lineCap = 'round';
  for (const t of solve(f)) {
    // 그림을 가리지 않게 타일의 앞에서 멈춘다
    const dx = Math.sign(t.x - tx), dy = Math.sign(t.y - ty);
    ctx.beginPath();
    ctx.moveTo(x + mid(tx), y + mid(ty));
    ctx.lineTo(x + mid(t.x - dx * 0.45), y + mid(t.y - dy * 0.45));
    ctx.stroke();
  }
  // 누르는 칸
  ctx.strokeStyle = '#ffd23c';
  ctx.strokeRect(x + tx * cell + 1, y + ty * cell + 1, cell - 2, cell - 2);
  ctx.beginPath();
  ctx.arc(x + mid(tx), y + mid(ty), cell * 0.2, 0, Math.PI * 2);
  ctx.fillStyle = '#ffd23c';
  ctx.fill();
}

function drawMark(ctx: CanvasRenderingContext2D, mark: 'ok' | 'no', x: number, y: number, r: number): void {
  ctx.lineWidth = r * 0.45;
  ctx.lineCap = 'round';
  ctx.beginPath();
  if (mark === 'ok') {
    ctx.strokeStyle = '#6fe08a';
    ctx.arc(x, y, r * 0.8, 0, Math.PI * 2);
  } else {
    const d = r * 0.65;
    ctx.strokeStyle = '#ff7b7b';
    ctx.moveTo(x - d, y - d); ctx.lineTo(x + d, y + d);
    ctx.moveTo(x + d, y - d); ctx.lineTo(x - d, y + d);
  }
  ctx.stroke();
}
