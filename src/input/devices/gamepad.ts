// 조이패드 → 명령. 이어진 패드가 있는 동안만 프레임마다 읽는다.
import { Device, Sink } from '../Command';
import { PadReader, PadSnapshot, isStandardPad } from '../PadReader';

const snapshot = (p: Gamepad): PadSnapshot => ({ buttons: p.buttons.map(b => b.pressed), axes: [...p.axes] });

export class GamepadDevice implements Device {
  private readers = new Map<number, PadReader>();
  private polling = false;

  bind(sink: Sink): void {
    window.addEventListener('gamepadconnected', ({ gamepad }) => {
      if (!isStandardPad(gamepad.mapping)) {
        sink.emit({ t: 'notice', text: '단추 배치가 표준이 아닌 조이패드라 쓸 수 없습니다' });
        return;
      }
      this.readers.set(gamepad.index, new PadReader(snapshot(gamepad), performance.now()));
      sink.emit({ t: 'notice', text: '조이패드가 연결되었습니다' });
      if (!this.polling) this.poll(sink);
    });
    window.addEventListener('gamepaddisconnected', ({ gamepad }) => {
      if (this.readers.delete(gamepad.index)) sink.emit({ t: 'notice', text: '조이패드 연결이 끊어졌습니다' });
    });
  }

  private poll(sink: Sink): void {
    this.polling = this.readers.size > 0;
    if (!this.polling) return;
    const now = performance.now();
    for (const p of navigator.getGamepads()) {
      const reader = p && this.readers.get(p.index);
      if (p && reader) for (const c of reader.read(snapshot(p), now)) sink.emit(c);
    }
    requestAnimationFrame(() => this.poll(sink));
  }
}
