// 마우스·터치·펜 → 명령. 한 번에 하나만 누른다: 두 번째 손가락은 무시한다.
import { Display } from '../../display/Display';
import { Device, Sink } from '../Command';

export class PointerDevice implements Device {
  constructor(private display: Display) {}

  bind(sink: Sink): void {
    const el = this.display.surface;
    let held: number | null = null;
    el.addEventListener('pointerdown', (e) => {
      if (held !== null || e.button !== 0) return;
      held = e.pointerId;
      try { el.setPointerCapture(e.pointerId); } catch { /* the pointer is already gone */ }
      sink.emit({ t: 'down', ...this.display.toLocal(e.clientX, e.clientY) });
    });
    el.addEventListener('pointerup', (e) => {
      if (held !== e.pointerId) return;
      held = null;
      sink.emit({ t: 'up', ...this.display.toLocal(e.clientX, e.clientY) });
    });
    el.addEventListener('pointercancel', (e) => {
      if (held !== e.pointerId) return;
      held = null;
      sink.emit({ t: 'cancel' });
    });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    // iOS: no double-tap zoom or scrolling
    el.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
    el.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });
  }
}
