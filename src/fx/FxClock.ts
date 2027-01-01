/** 연출의 시계. stop 하면 그동안 멈춰 있다: 부딪힌 순간의 짧은 멈춤이 타격감을 만든다(gostop 의 fxclock.ts). */
export class FxClock {
  private lag = 0;          // how far this clock is behind real time
  private frozenUntil = 0;  // real time
  private frozenAt = 0;     // what the clock reads while frozen

  now(real: number): number {
    return real < this.frozenUntil ? this.frozenAt : real - this.lag;
  }

  stop(real: number, ms: number): void {
    const at = this.now(real);
    const end = real + ms;
    if (real < this.frozenUntil) {
      this.lag += Math.max(0, end - this.frozenUntil);
      this.frozenUntil = Math.max(this.frozenUntil, end);
    } else {
      this.frozenAt = at;
      this.frozenUntil = end;
      this.lag += ms;
    }
  }
}
