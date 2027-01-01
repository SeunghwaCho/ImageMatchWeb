// 장치가 내보낸 명령의 뜻을 지금 화면에 맞춰 푼다. 상태를 따로 기억하지 않고 늘 물어본다.
import { GameStateType, GameStateValue } from '../game/GameState';
import { Button, Layout, Point, cellAt, contains } from '../ui/Layout';
import { AppCommand, Device, InputCommand, Sink } from './Command';

/** 지금 화면에 무엇이 있는가. */
export interface InputView {
  readonly state: GameStateValue;
  readonly layout: Layout;
  readonly buttons: Button[];
}

/** 누른 채 이만큼(칸의 배수) 넘게 움직이면 누르기가 아니다. */
const TAP_SLOP = 0.6;

export class InputRouter implements Sink {
  /** 연출이나 불러오기 동안 입력을 받지 않는다. */
  blocked = false;
  private pressed: Point | null = null;

  constructor(private view: () => InputView, private send: (c: AppCommand) => void) {}

  listen(...devices: Device[]): void {
    for (const d of devices) d.bind(this);
  }

  emit(c: InputCommand): void {
    switch (c.t) {
      case 'down':
        this.pressed = { x: c.x, y: c.y };
        break;
      case 'cancel':
        this.pressed = null;
        break;
      case 'up': {
        const from = this.pressed;
        this.pressed = null;
        if (!from || this.blocked) return;
        const view = this.view();
        if (Math.hypot(c.x - from.x, c.y - from.y) <= view.layout.blockSize * TAP_SLOP) this.tap(from, view);
        break;
      }
    }
  }

  private tap(p: Point, view: InputView): void {
    const cell = view.state === GameStateType.PLAY ? cellAt(view.layout, p) : null;
    if (cell) {
      this.send({ type: 'REMOVE', ...cell });
      return;
    }
    const button = view.buttons.find(b => contains(b.hit ?? b, p));
    if (button) this.send(button.command);
  }
}
