// 글쇠와 조이패드의 커서. 판에서는 칸 사이를, 나머지 화면에서는 단추 사이를 옮겨 다닌다.
import { BoardProfile } from '../game/BoardProfile';
import { GameStateType, GameStateValue } from '../game/GameState';
import { Button, ButtonId, Layout, Point, Rect } from '../ui/Layout';
import { AppCommand } from './Command';

export interface CursorView {
  readonly state: GameStateValue;
  readonly layout: Layout;
  readonly buttons: Button[];
  /** 판 위에 다른 것(도움말)이 펼쳐져 있으면, 되돌아가는 명령. */
  readonly back?: AppCommand;
}

const clamp = (v: number, max: number): number => Math.max(0, Math.min(max, v));
const centerX = (r: Rect): number => r.x + r.w / 2;
const centerY = (r: Rect): number => r.y + r.h / 2;
const nearest = (list: Button[], x: number): Button =>
  list.reduce((a, b) => (Math.abs(centerX(b) - x) < Math.abs(centerX(a) - x) ? b : a));

export class Cursor {
  /** 글쇠나 조이패드를 쓰는 동안에만 보인다. */
  visible = false;
  private cell: Point = { x: 3, y: 5 };
  private buttonId: ButtonId | null = null;

  /** 커서가 있는 칸. 단추 위에 있거나 판이 없으면 null. */
  cellOn(v: CursorView): Point | null {
    return v.state === GameStateType.PLAY && !this.chosen(v) ? { ...this.cell } : null;
  }

  /** 커서가 있는 단추. 판이 없는 화면에서는 늘 하나가 골라져 있다. */
  buttonOn(v: CursorView): Button | null {
    return this.chosen(v) ?? (v.state === GameStateType.PLAY ? null : v.buttons.find(b => b.primary) ?? v.buttons[0] ?? null);
  }

  rect(v: CursorView): Rect | null {
    if (!this.visible) return null;
    const cell = this.cellOn(v);
    if (!cell) return this.buttonOn(v);
    const { startX, startY, blockSize: bs } = v.layout;
    return { x: startX + cell.x * bs, y: startY + cell.y * bs, w: bs, h: bs };
  }

  move(v: CursorView, dx: number, dy: number): void {
    const cell = this.cellOn(v);
    if (cell) {
      if (dy > 0 && cell.y === BoardProfile.boardHeight - 1) {
        this.buttonId = nearest(v.buttons, v.layout.startX + (cell.x + 0.5) * v.layout.blockSize).id;
        return;
      }
      this.cell = { x: clamp(cell.x + dx, BoardProfile.boardWidth - 1), y: clamp(cell.y + dy, BoardProfile.boardHeight - 1) };
      return;
    }
    const at = this.buttonOn(v);
    if (!at) return;
    if (v.state === GameStateType.PLAY && dy < 0) {
      const x = Math.floor((centerX(at) - v.layout.startX) / v.layout.blockSize);
      this.cell = { x: clamp(x, BoardProfile.boardWidth - 1), y: BoardProfile.boardHeight - 1 };
      this.buttonId = null;
      return;
    }
    // 그쪽에 있는 단추 가운데 가장 가까운 것으로. 옆으로 벗어난 만큼은 더 멀게 친다
    let best = Infinity;
    for (const b of v.buttons) {
      const x = centerX(b) - centerX(at);
      const y = centerY(b) - centerY(at);
      const along = x * dx + y * dy;
      const far = along + 2 * Math.abs(x * dy + y * dx);
      if (along > 1 && far < best) { best = far; this.buttonId = b.id; }
    }
  }

  private chosen(v: CursorView): Button | null {
    return v.buttons.find(b => b.id === this.buttonId) ?? null;
  }
}
