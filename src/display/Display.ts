// 그릴 곳. 그리기와 입력은 이 인터페이스만 알고 window 와 캔버스 요소를 직접 만지지 않는다.
// 좌표는 CSS 픽셀이고, 화소 배율은 여기서 숨긴다.
export interface Display {
  readonly ctx: CanvasRenderingContext2D;
  /** 눌림을 듣는 요소. */
  readonly surface: HTMLElement;
  readonly width: number;
  readonly height: number;
  /** 바깥의 크기에 맞춘다. 그린 것은 지워진다. */
  resize(): void;
  /** 창의 한 점 → 이 디스플레이의 점. */
  toLocal(clientX: number, clientY: number): { x: number; y: number };
}

/** 창을 가득 채운 캔버스. */
export class CanvasDisplay implements Display {
  readonly ctx: CanvasRenderingContext2D;
  readonly surface: HTMLCanvasElement;
  width = 0;
  height = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.surface = canvas;
    this.ctx = canvas.getContext('2d')!;
    this.resize();
  }

  resize(): void {
    const dpr = window.devicePixelRatio || 1;
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.surface.style.width = this.width + 'px';
    this.surface.style.height = this.height + 'px';
    this.surface.width = this.width * dpr;
    this.surface.height = this.height * dpr;
    this.ctx.scale(dpr, dpr);
    this.ctx.imageSmoothingEnabled = true;
    this.ctx.imageSmoothingQuality = 'high';
  }

  toLocal(clientX: number, clientY: number): { x: number; y: number } {
    const rect = this.surface.getBoundingClientRect();
    return { x: clientX - rect.left, y: clientY - rect.top };
  }
}
