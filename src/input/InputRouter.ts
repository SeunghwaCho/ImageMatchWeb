// 장치가 내보낸 명령의 뜻을 지금 화면에 맞춰 푼다. 상태를 따로 기억하지 않고 늘 물어본다.
import { GameStateType } from '../game/GameState';
import { Point, Rect, cellAt, contains } from '../ui/Layout';
import { AppCommand, Device, InputCommand, Sink } from './Command';
import { Cursor, CursorView } from './Cursor';

/** 지금 화면에 무엇이 있는가. */
export type InputView = CursorView;

/** 누른 채 이만큼(칸의 배수) 넘게 움직이면 누르기가 아니다. */
const TAP_SLOP = 0.6;

export class InputRouter implements Sink {
  private _blocked = false;
  /** 막혀 있는 동안 마지막으로 고른 칸. 풀리면 바로 이어서 한다. */
  private waiting: AppCommand | null = null;
  private pressed: Point | null = null;
  private cursor = new Cursor();

  /** changed: 커서가 달라져 다시 그려야 할 때 부른다. */
  constructor(
    private view: () => InputView,
    private send: (c: AppCommand) => void,
    private changed: () => void = () => undefined,
  ) {}

  listen(...devices: Device[]): void {
    for (const d of devices) d.bind(this);
  }

  /** 연출이나 불러오기 동안 게임에 보내지 않는다. 커서는 움직이고, 고른 칸은 기억해 둔다. */
  get blocked(): boolean { return this._blocked; }
  set blocked(on: boolean) {
    this._blocked = on;
    const next = this.waiting;
    this.waiting = null;
    if (!on && next && this.view().state === GameStateType.PLAY) this.send(next);
  }

  /** 지금 누르고 있는 칸이나 단추의 자리. */
  get pressedRect(): Rect | null {
    if (!this.pressed) return null;
    const view = this.view();
    const { startX, startY, blockSize: bs } = view.layout;
    const cell = view.state === GameStateType.PLAY ? cellAt(view.layout, this.pressed) : null;
    if (cell) return { x: startX + cell.x * bs, y: startY + cell.y * bs, w: bs, h: bs };
    return view.buttons.find(b => contains(b, this.pressed!)) ?? null;
  }

  /** 커서 테두리를 그릴 자리. 보이지 않을 때는 null. */
  get cursorRect(): Rect | null { return this.cursor.rect(this.view()); }

  emit(c: InputCommand): void {
    switch (c.t) {
      case 'down':
        this.pressed = { x: c.x, y: c.y };
        this.cursor.visible = false;
        this.changed();
        break;
      case 'cancel':
        this.pressed = null;
        this.changed();
        break;
      case 'up': {
        const from = this.pressed;
        this.pressed = null;
        this.changed();
        if (!from) return;
        const view = this.view();
        if (Math.hypot(c.x - from.x, c.y - from.y) <= view.layout.blockSize * TAP_SLOP) this.tap(from, view);
        break;
      }
      case 'move':
        // 처음에는 어디 있는지만 보여 준다
        if (this.cursor.visible) this.cursor.move(this.view(), c.dx, c.dy);
        this.cursor.visible = true;
        this.send({ type: 'CURSOR_MOVED' });
        break;
      case 'press':
        this.press();
        break;
      case 'pause': {
        const { state, back } = this.view();
        if (back) this.act(back);
        else if (state === GameStateType.PLAY) this.act({ type: 'PAUSE' });
        else if (state === GameStateType.PAUSE) this.act({ type: 'RESUME' });
        break;
      }
      case 'hint':
        if (this.view().state === GameStateType.PLAY) this.act({ type: 'HINT' });
        break;
      case 'mute':
        this.act({ type: 'MUTE_TOGGLE' });
        break;
      case 'help':
        this.act(this.view().back ?? { type: 'HELP', to: 'open' });
        break;
      case 'notice':
        this.send({ type: 'NOTICE', text: c.text });
        break;
    }
  }

  private act(c: AppCommand): void {
    if (!this._blocked) this.send(c);
    else if (c.type === 'REMOVE') this.waiting = c;
  }

  private press(): void {
    const view = this.view();
    const cell = this.cursor.cellOn(view);
    if (cell && !this.cursor.visible) {
      // 보이지 않는 칸을 눌러 시간을 잃지 않게 한다
      this.cursor.visible = true;
      this.changed();
      return;
    }
    if (cell) this.act({ type: 'REMOVE', ...cell });
    else {
      const button = this.cursor.buttonOn(view);
      if (button) this.act(button.command);
    }
  }

  private tap(p: Point, view: InputView): void {
    const cell = view.state === GameStateType.PLAY ? cellAt(view.layout, p) : null;
    if (cell) {
      this.act({ type: 'REMOVE', ...cell });
      return;
    }
    const button = view.buttons.find(b => contains(b, p)) ?? view.buttons.find(b => b.hit && contains(b.hit, p));
    if (button) this.act(button.command);
  }
}
