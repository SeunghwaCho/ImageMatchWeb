import { BoardProfile } from '../game/BoardProfile';
import { assetUrl } from '../assetUrl';
import { Icon, paintCell, paintIcon, paintKey, paintTile } from './paint';

const HINT_FRAME = 66;
/** 처음부터 있던 그림(60px)은 왼쪽과 위 가장자리에 밝은 줄이 한 화소 있다. */
const OLD_EDGE = 1;

export class AssetGenerator {
  private blockImages: CanvasImageSource[] = [];
  private buttonImages: Map<string, CanvasImageSource> = new Map();
  private blockSize: number;
  private dpr: number;

  // Raw loaded PNG images (originals, not resized)
  private rawBlockImages: (HTMLImageElement | null)[] = [];
  private imagesLoaded = false;

  // Color palette for block types (65 unique colors + special) — used as fallback
  private static readonly COLORS: string[] = [
    '#333333', // 0: empty/background
    '#FF6B6B', '#4ECDC4', '#45B7D1', '#96CEB4', '#FFEAA7',
    '#DDA0DD', '#98D8C8', '#F7DC6F', '#BB8FCE', '#85C1E9',
    '#F0B27A', '#82E0AA', '#F1948A', '#85929E', '#D7BDE2',
    '#A3E4D7', '#F9E79F', '#FADBD8', '#D5F5E3', '#EBDEF0',
    '#D4E6F1', '#FCF3CF', '#D5D8DC', '#ABEBC6', '#F5B7B1',
    '#AED6F1', '#A9DFBF', '#F5CBA7', '#D2B4DE', '#A2D9CE',
    '#FAD7A0', '#A9CCE3', '#D7DBDD', '#F9E79F', '#ABEBC6',
    '#F5B7B1', '#AED6F1', '#A9DFBF', '#F5CBA7', '#D2B4DE',
    '#E74C3C', '#3498DB', '#2ECC71', '#F39C12', '#9B59B6',
    '#1ABC9C', '#E67E22', '#2980B9', '#27AE60', '#8E44AD',
    '#D35400', '#C0392B', '#16A085', '#2C3E50', '#7D3C98',
    '#1A5276', '#D4AC0D', '#CA6F1E', '#117A65', '#6C3483',
    '#1B4F72', '#7E5109', '#784212', '#0E6655', '#4A235A',
    '#154360', // 65
  ];

  // Symbols for card types — used as fallback
  private static readonly SYMBOLS: string[] = [
    '', '\u2660', '\u2665', '\u2666', '\u2663', '\u2605', '\u25CF', '\u25B2', '\u25A0', '\u25C6',
    '\u266A', '\u266B', '\u2600', '\u2601', '\u2602', '\u26A1', '\u2764', '\u273F', '\u2618', '\u2726',
    '\u25CE', '\u2295', '\u2297', '\u25B3', '\u25BD', '\u25C7', '\u25A1', '\u25CB', '\u2606', '\u2664',
    '\u2661', '\u2662', '\u2667', '\u2680', '\u2681', '\u2682', '\u2683', '\u2684', '\u2685', '\u2720',
    '\u2721', '\u2722', '\u2723', '\u2724', '\u2725', '\u2B1F', '\u2B21', '\u2B22', '\u2BC3', '\u2BC2',
    '\u25C8', '\u25C9', '\u25CA', '\u2B23', '\u2B20', '\u2B24', '\u25B6', '\u25C0', '\u25BC', '\u25B2',
    '\u2B25', '\u2B26', '\u2B27', '\u2B28', '\u2B29', '\u2B2A',
  ];

  constructor(blockSize: number) {
    this.blockSize = blockSize;
    this.dpr = window.devicePixelRatio || 1;
    this.paintAll(() => null);
  }

  /**
   * Load all PNG images from the assets/ directory.
   * After loading, call updateSize() to redraw at the correct size.
   */
  async loadImages(): Promise<void> {
    const blockPromises: Promise<HTMLImageElement | null>[] = [];

    // Load block images: block0..block65, hint (66), block99 (67/NANHEE)
    for (let i = 0; i <= 65; i++) {
      blockPromises.push(this.loadImage(`assets/blocks/block${i}.png`));
    }
    blockPromises.push(this.loadImage('assets/blocks/hint.png'));       // index 66
    blockPromises.push(this.loadImage('assets/blocks/block99.png'));    // index 67 (NANHEE)

    for (let i = BoardProfile.ADDED_FIRST; i <= BoardProfile.LAST_TILE; i++) {
      // A folder of their own: assets/blocks/block99.png is the picture of tile 67, not of tile 99
      blockPromises.push(this.loadImage(`assets/tiles/${i}.png`));
    }

    this.rawBlockImages = await Promise.all(blockPromises);
    this.imagesLoaded = true;

    // Redraw at current block size using loaded images
    this.rebuildFromLoaded();
  }

  updateSize(blockSize: number): void {
    this.blockSize = blockSize;
    this.dpr = window.devicePixelRatio || 1;
    if (this.imagesLoaded) {
      this.rebuildFromLoaded();
    } else {
      this.paintAll(() => null);
    }
  }

  getBlockImage(index: number): CanvasImageSource {
    if (index < 0 || index >= this.blockImages.length) return this.blockImages[0];
    return this.blockImages[index];
  }

  getButtonImage(name: string): CanvasImageSource | undefined {
    return this.buttonImages.get(name);
  }

  getBlockSize(): number {
    return this.blockSize;
  }

  // ------- Private helpers -------

  /** 읽은 그림으로 패를 다시 만든다. 그림은 한 번만 그려 두고 프레임마다 옮겨 찍는다. */
  private rebuildFromLoaded(): void {
    this.paintAll(i => this.rawBlockImages[i] ?? null);
  }

  private paintAll(picture: (i: number) => HTMLImageElement | null): void {
    const bs = this.blockSize;
    this.blockImages = Array.from({ length: BoardProfile.LAST_TILE + 1 }, (_, i) => {
      const raw = picture(i);
      return this.canvas(bs, ctx => {
        if (i === 0) paintCell(ctx, bs);
        else if (i === HINT_FRAME) ctx.drawImage(raw ?? this.createFallbackBlock(i, bs), 0, 0, bs, bs);
        else if (raw) paintTile(ctx, bs, raw, raw.naturalWidth, raw.naturalHeight, i <= BoardProfile.NANHEE ? OLD_EDGE : 0);
        else {
          const made = this.createFallbackBlock(i, bs);
          paintTile(ctx, bs, made, made.width, made.height, 0);
        }
      });
    });
    this.buttonImages.clear();
    for (const icon of ['pause', 'hint'] as Icon[]) {
      this.buttonImages.set(icon, this.canvas(bs, ctx => paintIcon(ctx, icon, bs / 2, paintKey(ctx, 0, 0, bs, bs, false, false), bs * 0.56)));
    }
  }

  private canvas(size: number, paint: (ctx: CanvasRenderingContext2D) => void): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = Math.ceil(size * this.dpr);
    const ctx = canvas.getContext('2d')!;
    ctx.scale(canvas.width / size, canvas.height / size);
    ctx.imageSmoothingQuality = 'high';
    paint(ctx);
    return canvas;
  }

  /**
   * Load a single image, returning null on failure.
   */
  private loadImage(src: string): Promise<HTMLImageElement | null> {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => {
        console.warn(`AssetGenerator: failed to load ${src}, will use fallback`);
        resolve(null);
      };
      img.src = assetUrl(src);
    });
  }

  /**
   * Create a colored fallback block canvas (procedural) for missing images.
   */
  private createFallbackBlock(i: number, bs: number): HTMLCanvasElement {
    const dpr = this.dpr;
    const canvas = document.createElement('canvas');
    canvas.width = bs * dpr;
    canvas.height = bs * dpr;
    const ctx = canvas.getContext('2d')!;
    ctx.scale(dpr, dpr);

    if (i === 66) {
      ctx.fillStyle = 'rgba(255, 255, 0, 0.4)';
      ctx.fillRect(0, 0, bs, bs);
      ctx.strokeStyle = '#FFD700';
      ctx.lineWidth = 3;
      ctx.strokeRect(2, 2, bs - 4, bs - 4);
    } else if (i === 67) {
      ctx.fillStyle = '#FF69B4';
      ctx.fillRect(2, 2, bs - 4, bs - 4);
      ctx.strokeStyle = '#FF1493';
      ctx.lineWidth = 2;
      ctx.strokeRect(2, 2, bs - 4, bs - 4);
      ctx.fillStyle = '#FFF';
      ctx.font = `bold ${Math.floor(bs * 0.5)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('\u2661', bs / 2, bs / 2);
    } else {
      const colorIdx = i < AssetGenerator.COLORS.length ? i : (i % (AssetGenerator.COLORS.length - 1)) + 1;
      const color = AssetGenerator.COLORS[colorIdx];

      const gradient = ctx.createLinearGradient(0, 0, bs, bs);
      gradient.addColorStop(0, color);
      gradient.addColorStop(1, this.darkenColor(color, 30));
      ctx.fillStyle = gradient;

      const r = Math.floor(bs * 0.1);
      ctx.beginPath();
      ctx.moveTo(r + 2, 2);
      ctx.lineTo(bs - r - 2, 2);
      ctx.quadraticCurveTo(bs - 2, 2, bs - 2, r + 2);
      ctx.lineTo(bs - 2, bs - r - 2);
      ctx.quadraticCurveTo(bs - 2, bs - 2, bs - r - 2, bs - 2);
      ctx.lineTo(r + 2, bs - 2);
      ctx.quadraticCurveTo(2, bs - 2, 2, bs - r - 2);
      ctx.lineTo(2, r + 2);
      ctx.quadraticCurveTo(2, 2, r + 2, 2);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = this.darkenColor(color, 50);
      ctx.lineWidth = 2;
      ctx.stroke();

      const symbolIdx = i < AssetGenerator.SYMBOLS.length ? i : (i % (AssetGenerator.SYMBOLS.length - 1)) + 1;
      const symbol = AssetGenerator.SYMBOLS[symbolIdx];
      if (symbol) {
        ctx.fillStyle = '#FFFFFF';
        ctx.font = `bold ${Math.floor(bs * 0.45)}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(symbol, bs / 2, bs / 2);
      }

      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      ctx.font = `${Math.floor(bs * 0.18)}px sans-serif`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(String(i), 6, 4);
    }

    return canvas;
  }

  private darkenColor(hex: string, amount: number): string {
    const num = parseInt(hex.replace('#', ''), 16);
    const r = Math.max(0, (num >> 16) - amount);
    const g = Math.max(0, ((num >> 8) & 0x00FF) - amount);
    const b = Math.max(0, (num & 0x0000FF) - amount);
    return `#${(r << 16 | g << 8 | b).toString(16).padStart(6, '0')}`;
  }
}
