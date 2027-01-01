/** 연속으로 맞힌 횟수. 소리와 글자에만 쓰고 점수에는 들어가지 않는다. */
export const COMBO_MS = 3000;

export class Combo {
  private count = 0;
  private until = 0;

  /** 맞혔다. 지금까지 몇 번 이어졌는지 돌려준다. */
  hit(now: number): number {
    this.count = now <= this.until ? this.count + 1 : 1;
    this.until = now + COMBO_MS;
    return this.count;
  }

  reset(): void { this.count = 0; this.until = 0; }
}
