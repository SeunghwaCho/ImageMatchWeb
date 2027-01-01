/** 1초마다 부른다. */
export class SecondTimer {
  private id: number | null = null;

  constructor(private onSecond: () => void) {}

  start(): void {
    this.stop();
    this.id = window.setInterval(this.onSecond, 1000);
  }

  stop(): void {
    if (this.id === null) return;
    clearInterval(this.id);
    this.id = null;
  }
}
