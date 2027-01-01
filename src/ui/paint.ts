// 마작 탁자의 모양: 천, 패, 단추. 판과 메뉴와 도움말이 같은 것을 쓴다.

// build.js 는 한 줄에 선언한 이름 가운데 첫째만 내보낸다: 한 줄에 하나씩 적는다.
/** 켤 때의 로고 화면의 바탕. */
export const NIGHT = '#000000';
export const FELT_DEEP = '#0d352c';
export const FELT = '#227561';
export const CELL = '#134a3d';
export const TRACK = '#08241e';
export const IVORY = '#f4efe2';
export const IVORY_EDGE = '#b9ad8c';
export const INK = '#20233f';
export const GOLD = '#ffd23c';
export const GOLD_EDGE = '#b98a12';
export const RED = '#ff5d5d';
export const SOFT = '#a9cfc2';
/** 처음부터 있던 그림들의 바탕색. 그런 패는 앞면도 이 색이라 그림과 이어진다. */
const OLD_FACE = '#404040';
const FACE = '#fffdf6';
/** 처음부터 있던 그림(60px)은 왼쪽과 위 가장자리에 밝은 줄이 한 화소 있다. */
const OLD_EDGE = 1;

const FAMILY = '"Pretendard", "Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", sans-serif';
export const font = (px: number, weight = 700): string => `${weight} ${px}px ${FAMILY}`;

type Ctx = CanvasRenderingContext2D;
export type Icon = 'pause' | 'hint' | 'sound' | 'muted';

export function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

const fillRound = (ctx: Ctx, color: string | CanvasGradient, x: number, y: number, w: number, h: number, r: number): void => {
  roundRect(ctx, x, y, w, h, r);
  ctx.fillStyle = color;
  ctx.fill();
};

/** 글자 한 줄. most 보다 넓으면 줄인다. */
export function write(ctx: Ctx, text: string, x: number, y: number, px: number, color: string, align: CanvasTextAlign = 'center', weight = 700, most = Infinity): void {
  ctx.font = font(px, weight);
  const w = ctx.measureText(text).width;
  if (w > most) ctx.font = font(px * most / w, weight);
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

/** 빈칸. */
export function paintCell(ctx: Ctx, s: number): void {
  ctx.fillStyle = FELT;
  ctx.fillRect(0, 0, s, s);
  fillRound(ctx, CELL, s * 0.03, s * 0.03, s * 0.94, s * 0.94, s * 0.1);
}

/** 패 하나: 상아색 몸통 위의 앞면에 그림을 놓는다. old 는 처음부터 있던 어두운 바탕의 그림. */
export function paintTile(ctx: Ctx, s: number, picture: CanvasImageSource, pw: number, ph: number, old: boolean): void {
  const inset = old ? OLD_EDGE : 0;
  const m = s * 0.025, rim = s * 0.035, thick = s * 0.085;
  const w = s - m * 2;
  fillRound(ctx, IVORY_EDGE, m, m, w, w, s * 0.14);
  fillRound(ctx, IVORY, m, m, w, w - thick * 0.55, s * 0.14);
  const fx = m + rim, fy = m + rim, fw = w - rim * 2, fh = w - rim - thick;
  ctx.save();
  fillRound(ctx, old ? OLD_FACE : FACE, fx, fy, fw, fh, s * 0.1);
  ctx.clip();
  const k = Math.min(fw / (pw - inset * 2), fh / (ph - inset * 2));
  const dw = (pw - inset * 2) * k, dh = (ph - inset * 2) * k;
  ctx.drawImage(picture, inset, inset, pw - inset * 2, ph - inset * 2, fx + (fw - dw) / 2, fy + (fh - dh) / 2, dw, dh);
  ctx.restore();
}

/** 별 하나. on 이 아니면 빈 자리. */
export function paintStar(ctx: Ctx, x: number, y: number, r: number, on: boolean): void {
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5, d = i % 2 ? r * 0.5 : r;
    ctx.lineTo(x + d * Math.cos(a), y + d * Math.sin(a));
  }
  ctx.closePath();
  ctx.lineJoin = 'round';
  ctx.lineWidth = r * 0.34;
  ctx.strokeStyle = on ? GOLD_EDGE : TRACK;
  ctx.fillStyle = on ? GOLD : TRACK;
  ctx.stroke();
  ctx.fill();
  ctx.restore();
}

/** 돌: 칸을 꽉 채운 잿빛 덩어리. 상아색 패와 헷갈리지 않게 그림을 넣지 않는다. */
export function paintWall(ctx: Ctx, s: number): void {
  const m = s * 0.03, w = s - m * 2;
  fillRound(ctx, '#3b4652', m, m, w, w, s * 0.12);
  fillRound(ctx, '#8b98a5', m, m, w, w * 0.9, s * 0.12);
  fillRound(ctx, '#6c7985', m + s * 0.05, m + s * 0.05, w - s * 0.1, w * 0.9 - s * 0.1, s * 0.08);
  ctx.strokeStyle = '#4a5663';
  ctx.lineWidth = s * 0.035;
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.beginPath();
  for (const [a, b, c, d] of [[0.1, 0.36, 0.9, 0.36], [0.1, 0.64, 0.9, 0.64], [0.36, 0.1, 0.36, 0.36], [0.64, 0.36, 0.64, 0.64], [0.3, 0.64, 0.3, 0.87]]) {
    ctx.moveTo(a * s, b * s);
    ctx.lineTo(c * s, d * s);
  }
  ctx.stroke();
}

/** 얼음: 빈칸 위에 덮는 반투명한 판과 눈 결정. */
export function paintIce(ctx: Ctx, s: number): void {
  const m = s * 0.04, w = s - m * 2;
  const g = ctx.createLinearGradient(0, 0, s, s);
  g.addColorStop(0, '#e9fbff'); g.addColorStop(0.5, '#a9e2f5'); g.addColorStop(1, '#6fbfe0');
  fillRound(ctx, '#4f9fc4', m, m, w, w, s * 0.14);
  fillRound(ctx, g, m, m, w, w * 0.92, s * 0.14);
  ctx.strokeStyle = '#ffffff';
  ctx.lineCap = 'round';
  ctx.lineWidth = s * 0.055;
  ctx.beginPath();
  for (let i = 0; i < 3; i++) {
    const a = Math.PI / 6 + (i * Math.PI) / 3, dx = Math.cos(a) * s * 0.27, dy = Math.sin(a) * s * 0.27;
    ctx.moveTo(s / 2 - dx, s * 0.48 - dy);
    ctx.lineTo(s / 2 + dx, s * 0.48 + dy);
  }
  ctx.stroke();
}

/** 패처럼 생긴 단추의 몸통. 돌려주는 것은 앞면의 가운데 높이. */
export function paintKey(ctx: Ctx, x: number, y: number, w: number, h: number, gold: boolean, down: boolean): number {
  const thick = h * 0.1, r = Math.min(h * 0.24, 18);
  const shift = down ? thick * 0.75 : 0;
  fillRound(ctx, gold ? GOLD_EDGE : IVORY_EDGE, x, y + shift, w, h - shift, r);
  fillRound(ctx, gold ? GOLD : IVORY, x, y + shift, w, h - thick, r);
  return y + shift + (h - thick) / 2;
}

/** (x, y) 를 가운데로, 대략 s 크기. */
export function paintIcon(ctx: Ctx, icon: Icon, x: number, y: number, s: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.fillStyle = ctx.strokeStyle = INK;
  ctx.lineWidth = 0.1;
  ctx.lineCap = ctx.lineJoin = 'round';
  if (icon === 'pause') {
    fillRound(ctx, INK, -0.32, -0.38, 0.22, 0.76, 0.06);
    fillRound(ctx, INK, 0.1, -0.38, 0.22, 0.76, 0.06);
  } else if (icon === 'hint') {
    ctx.beginPath();
    ctx.arc(0, -0.12, 0.33, Math.PI * 0.75, Math.PI * 0.25);
    ctx.lineTo(0.14, 0.24);
    ctx.lineTo(-0.14, 0.24);
    ctx.closePath();
    ctx.fill();
    fillRound(ctx, INK, -0.14, 0.3, 0.28, 0.08, 0.04);
    fillRound(ctx, INK, -0.09, 0.42, 0.18, 0.07, 0.03);
  } else {
    ctx.beginPath();
    ctx.moveTo(-0.44, -0.14); ctx.lineTo(-0.26, -0.14); ctx.lineTo(-0.02, -0.36);
    ctx.lineTo(-0.02, 0.36); ctx.lineTo(-0.26, 0.14); ctx.lineTo(-0.44, 0.14);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    if (icon === 'sound') {
      ctx.arc(0, 0, 0.2, -0.8, 0.8);
      ctx.moveTo(0.4 * Math.cos(0.8), -0.4 * Math.sin(0.8));
      ctx.arc(0, 0, 0.4, -0.8, 0.8);
    } else {
      ctx.moveTo(0.16, -0.14); ctx.lineTo(0.44, 0.14);
      ctx.moveTo(0.44, -0.14); ctx.lineTo(0.16, 0.14);
    }
    ctx.stroke();
  }
  ctx.restore();
}
