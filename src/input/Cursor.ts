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
const nearest = (list: Button[], center: (r: Rect) => number, to: number): Button =>
  list.reduce((a, b) => (Math.abs(center(b) - to) < Math.abs(center(a) - to) ? b : a));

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
    const { wide, startX, startY, blockSize: bs } = v.layout;
    const lastX = BoardProfile.boardWidth - 1, lastY = BoardProfile.boardHeight - 1;
    const cell = this.cellOn(v);
    if (cell) {
      // 단추는 넓은 화면에서는 판의 오른쪽, 아니면 아래에 있다. 나가기만 위에 있다
      const edge = wide ? dx > 0 && cell.x === lastX : (dy > 0 && cell.y === lastY) || (dy < 0 && cell.y === 0);
      const there = wide ? v.buttons : v.buttons.filter(b => (b.y < startY) === dy < 0);
      if (edge && there.length > 0) {
        this.buttonId = (wide
          ? nearest(there, centerY, startY + (cell.y + 0.5) * bs)
          : nearest(there, centerX, startX + (cell.x + 0.5) * bs)).id;
        return;
      }
      this.cell = { x: clamp(cell.x + dx, lastX), y: clamp(cell.y + dy, lastY) };
      return;
    }
    const at = this.buttonOn(v);
    if (!at) return;
    const above = at.y < startY;
    if (v.state === GameStateType.PLAY && (wide ? dx < 0 : above ? dy > 0 : dy < 0)) {
      this.cell = wide
        ? { x: lastX, y: clamp(Math.floor((centerY(at) - startY) / bs), lastY) }
        : { x: clamp(Math.floor((centerX(at) - startX) / bs), lastX), y: above ? 0 : lastY };
      this.buttonId = null;
      return;
    }
    // 그쪽에 있는 단추 가운데 가장 가까운 것으로. 위아래로는 바로 다음 줄에서 고르고(가운데에 있는 먼 단추로 건너뛰지 않게),
    // 옆으로는 줄을 벗어난 만큼 더 멀게 친다
    let best = Infinity;
    for (const b of v.buttons) {
      const x = centerX(b) - centerX(at);
      const y = centerY(b) - centerY(at);
      const along = x * dx + y * dy;
      const aside = Math.abs(x * dy + y * dx);
      const far = dy ? along * 1e4 + aside : along + 2 * aside;
      if (along > 1 && far < best) { best = far; this.buttonId = b.id; }
    }
  }

  private chosen(v: CursorView): Button | null {
    return v.buttons.find(b => b.id === this.buttonId) ?? null;
  }
}
