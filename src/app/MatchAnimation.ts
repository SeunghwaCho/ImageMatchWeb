import { Tile } from '../game/GameSession';
import { MatchAnimationData } from '../ui/Renderer';

const DURATION = 450; // ms

/** 지운 짝이 이어졌다 사라지는 연출의 시간을 잰다. 그리기는 Renderer 가 한다. */
export class MatchAnimation {
  data: MatchAnimationData | null = null;

  get running(): boolean { return this.data !== null; }

  start(clickX: number, clickY: number, matchedBlocks: Tile[], onFrame: () => void, onDone: () => void): void {
    const startTime = performance.now();
    this.data = { clickX, clickY, matchedBlocks, progress: 0 };
    const step = (now: number): void => {
      const progress = Math.max(0, Math.min(1, (now - startTime) / DURATION));
      if (progress < 1) {
        this.data = { clickX, clickY, matchedBlocks, progress };
        onFrame();
        requestAnimationFrame(step);
      } else {
        this.data = null;
        onDone();
      }
    };
    requestAnimationFrame(step);
  }
}
