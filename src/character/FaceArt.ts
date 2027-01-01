// 얼굴 그림을 읽고 동그랗게 그린다. 그림을 아직 못 읽었으면 이름의 첫 글자를 그린다.
import { assetUrl } from '../assetUrl';
import { GOLD, INK, IVORY, write } from '../ui/paint';
import { Character, MOODS, Mood } from './roster';

export class FaceArt {
  private images = new Map<string, HTMLImageElement>();

  /** 그림 하나를 읽을 때마다 loaded 를 부른다. */
  constructor(private loaded: () => void) {}

  /** 세 표정을 미리 읽어 둔다: 표정이 바뀌는 순간 비지 않게 한다. */
  ready(c: Character): void {
    for (const mood of MOODS) this.image(c, mood);
  }

  draw(ctx: CanvasRenderingContext2D, c: Character, mood: Mood, x: number, y: number, size: number, ring = false): void {
    const r = size / 2;
    const rim = Math.max(1.5, size * 0.035);
    const img = this.image(c, mood) ?? this.image(c, 'normal');
    ctx.save();
    ctx.beginPath();
    ctx.arc(x + r, y + r, r, 0, Math.PI * 2);
    ctx.fillStyle = ring ? GOLD : IVORY;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x + r, y + r, r - rim, 0, Math.PI * 2);
    ctx.fillStyle = INK;
    ctx.fill();
    ctx.clip();
    if (img) ctx.drawImage(img, x + rim, y + rim, size - rim * 2, size - rim * 2);
    else write(ctx, Array.from(c.name)[0] ?? '?', x + r, y + r, size * 0.45, IVORY, 'center', 800);
    ctx.restore();
  }

  private image(c: Character, mood: Mood): HTMLImageElement | null {
    const src = c.picture ?? assetUrl(`assets/characters/${c.id}_${mood}.webp`);
    let img = this.images.get(src);
    if (!img) {
      img = new Image();
      img.onload = this.loaded;
      img.src = src;
      this.images.set(src, img);
    }
    return img.complete && img.naturalWidth > 0 ? img : null;
  }
}
