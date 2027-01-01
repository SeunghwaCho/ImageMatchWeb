// 연출 그리기. 상태는 Effects 가 갖고 있다.
import { AssetGenerator } from '../ui/AssetGenerator';
import { Layout } from '../ui/Layout';
import { Effects, easeOutBack, flightPose } from './Effects';

const TAU = Math.PI * 2;

export function drawEffects(ctx: CanvasRenderingContext2D, fx: Effects, l: Layout, assets: AssetGenerator, real: number): void {
  const now = fx.now(real);
  const bs = l.blockSize;
  const px = (x: number): number => l.startX + x * bs;
  const py = (y: number): number => l.startY + y * bs;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';

  const f = fx.flight;
  if (f) {
    const t = now - f.born;
    const cx = px(f.x + 0.5);
    const cy = py(f.y + 0.5);
    ctx.lineCap = 'round';
    for (const tile of f.tiles) {
      const p = flightPose(tile, f, t);
      const x = px(p.x + 0.5);
      const y = py(p.y + 0.5);
      // A wide faint stroke under a thin bright one: a glow without shadowBlur, which is slow on phones
      for (const [w, c] of [[0.22, 'rgba(0, 255, 255, 0.3)'], [0.07, '#ffffff']] as const) {
        ctx.strokeStyle = c;
        ctx.lineWidth = bs * w;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(cx, cy);
        ctx.stroke();
      }
    }
    for (const tile of f.tiles) {
      const p = flightPose(tile, f, t);
      const s = bs * p.scale;
      ctx.drawImage(assets.getBlockImage(tile.type), px(p.x + 0.5) - s / 2, py(p.y + 0.5) - s / 2, s, s);
    }
  }

  for (const r of fx.rings) {
    const t = Math.max(0, (now - r.born) / r.ms);
    const k = 1 - (1 - t) ** 3;
    ctx.globalAlpha = 1 - t;
    ctx.strokeStyle = r.color;
    ctx.lineWidth = Math.max(1, bs * 0.16 * (1 - t));
    ctx.beginPath();
    ctx.arc(px(r.x), py(r.y), bs * (0.25 + r.size * 0.75 * k), 0, TAU);
    ctx.stroke();
  }

  for (const p of fx.particles) {
    const s = (now - p.born) / 1000;
    if (s < 0) continue;
    const size = p.size * bs;
    ctx.globalAlpha = Math.min(1, (1 - (now - p.born) / p.ms) * 2);
    ctx.fillStyle = p.color;
    ctx.save();
    ctx.translate(px(p.x + p.vx * s), py(p.y + p.vy * s + p.gravity * s * s / 2));
    ctx.rotate(p.spin * s);
    if (p.shape === 0) {
      ctx.beginPath();
      ctx.arc(0, 0, size * 0.6, 0, TAU);
      ctx.fill();
    } else if (p.shape === 1) {
      ctx.fillRect(-size / 2, -size / 2, size, size * 1.4);
    } else {
      ctx.rotate(Math.PI / 4);
      ctx.fillRect(-size / 2, -size / 2, size, size);
    }
    ctx.restore();
  }

  for (const t of fx.floats) {
    const k = (now - t.born) / t.ms;
    if (k < 0) continue;
    const size = bs * t.size * (k < 0.15 ? easeOutBack(k / 0.15) : 1);
    ctx.globalAlpha = Math.min(1, (1 - k) * 2.5);
    outlined(ctx, t.text, px(t.x), py(t.y) - bs * 0.9 * (1 - (1 - k) ** 2), size, t.color, l);
  }

  if (fx.banner) {
    const b = fx.banner;
    const k = (now - b.born) / b.ms;
    // 도장처럼 크게 떨어져 자리 잡고, 머물다 사라진다
    const scale = k < 0.14 ? 2 - easeOutBack(k / 0.14) : 1;
    ctx.globalAlpha = Math.min(1, k / 0.06, (1 - k) * 4);
    outlined(ctx, b.text, l.width / 2, py(5), bs * 1.05 * Math.max(0.2, scale), b.color, l);
  }
  ctx.restore();
}

/** 어두운 테두리를 두른 글자. 화면 밖으로 나가지 않게 한다. */
function outlined(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, color: string, l: Layout): void {
  if (size < 1) return;
  ctx.font = `900 ${size}px sans-serif`;
  const half = ctx.measureText(text).width / 2 + size * 0.15;
  const cx = half * 2 >= l.width ? l.width / 2 : Math.max(half, Math.min(l.width - half, x));
  ctx.strokeStyle = '#1a1a2e';
  ctx.lineWidth = size * 0.22;
  ctx.strokeText(text, cx, y);
  ctx.fillStyle = color;
  ctx.fillText(text, cx, y);
}
