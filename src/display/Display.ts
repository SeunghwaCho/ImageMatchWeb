// 그릴 곳. 그리기와 입력은 이 인터페이스만 알고 window 와 캔버스 요소를 직접 만지지 않는다.
// 좌표는 CSS 픽셀이고, 화소 배율은 여기서 숨긴다.
export interface Display {
  readonly ctx: CanvasRenderingContext2D;
  /** 눌림을 듣는 요소. */
  readonly surface: HTMLElement;
  readonly width: number;
  readonly height: number;
  /** 캔버스 바깥(카메라 구멍의 둘레)의 색. */
  surround(color: string): void;
  /** 바깥의 크기에 맞춘다. 그린 것은 지워진다. */
  resize(): void;
  /** 창의 한 점 → 이 디스플레이의 점. */
  toLocal(clientX: number, clientY: number): { x: number; y: number };
  /** 화면 전체가 amp(px)만큼 흔들리고 punch(0.02 = 2%)만큼 튀었다 돌아온다. 더 센 것이 진행 중이면 그것을 둔다. */
  shake(amp: number, ms: number, punch?: number): void;
}

/** 창을 가득 채운 캔버스. */
export class CanvasDisplay implements Display {
  readonly ctx: CanvasRenderingContext2D;
  readonly surface: HTMLCanvasElement;
  width = 0;
  height = 0;
  private around = '';
  private shaking: { power: number; animation: Animation } | null = null;

  constructor(canvas: HTMLCanvasElement) {
    this.surface = canvas;
    this.ctx = canvas.getContext('2d')!;
    this.resize();
  }

  resize(): void {
    const dpr = window.devicePixelRatio || 1;
    // 카메라 구멍과 둥근 모서리를 피한다(index.html 의 --safe-*). 바깥은 같은 색의 바탕이 채운다
    const css = getComputedStyle(document.documentElement);
    const safe = (side: string): number => parseFloat(css.getPropertyValue(`--safe-${side}`)) || 0;
    const left = safe('left'), top = safe('top');
    this.width = Math.max(1, window.innerWidth - left - safe('right'));
    this.height = Math.max(1, window.innerHeight - top - safe('bottom'));
    this.surface.style.left = left + 'px';
    this.surface.style.top = top + 'px';
    this.surface.style.width = this.width + 'px';
    this.surface.style.height = this.height + 'px';
    this.surface.width = this.width * dpr;
    this.surface.height = this.height * dpr;
    this.ctx.scale(dpr, dpr);
    this.ctx.imageSmoothingEnabled = true;
    this.ctx.imageSmoothingQuality = 'high';
  }

  surround(color: string): void {
    if (this.around === color) return;
    this.around = color;
    document.body.style.background = color;
  }

  toLocal(clientX: number, clientY: number): { x: number; y: number } {
    const rect = this.surface.getBoundingClientRect();
    return { x: clientX - rect.left, y: clientY - rect.top };
  }

  // The finished canvas is moved by the compositor, so nothing is redrawn for it
  shake(amp: number, ms: number, punch = 0): void {
    if (!this.surface.animate) return;
    const power = amp + punch * 300;
    if (this.shaking?.animation.playState === 'running') {
      if (this.shaking.power > power) return;
      this.shaking.animation.cancel();
    }
    const steps = Math.max(4, Math.round(ms / 28));
    const frames: Keyframe[] = [];
    for (let i = 0; i <= steps; i++) {
      const left = 1 - i / steps;
      const a = amp * left * left;
      const x = (Math.random() * 2 - 1) * a;
      const y = (Math.random() * 2 - 1) * a;
      frames.push({ transform: `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) scale(${(1 + punch * left ** 3).toFixed(4)})` });
    }
    this.shaking = { power, animation: this.surface.animate(frames, { duration: ms }) };
  }
}
