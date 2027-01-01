// 글쇠 → 명령
import { Device, InputCommand, Sink } from '../Command';

/** 글쇠의 자리(e.code)로 읽는다: 한글 자판이어도 된다. */
const KEYS: Record<string, InputCommand> = {
  ArrowUp: { t: 'move', dx: 0, dy: -1 },
  ArrowDown: { t: 'move', dx: 0, dy: 1 },
  ArrowLeft: { t: 'move', dx: -1, dy: 0 },
  ArrowRight: { t: 'move', dx: 1, dy: 0 },
  KeyW: { t: 'move', dx: 0, dy: -1 },
  KeyS: { t: 'move', dx: 0, dy: 1 },
  KeyA: { t: 'move', dx: -1, dy: 0 },
  KeyD: { t: 'move', dx: 1, dy: 0 },
  Enter: { t: 'press' },
  NumpadEnter: { t: 'press' },
  Space: { t: 'press' },
  Escape: { t: 'pause' },
  KeyP: { t: 'pause' },
  KeyH: { t: 'hint' },
  KeyM: { t: 'mute' },
  F1: { t: 'help' },
};

/** 글쇠 하나의 뜻. 누르고 있어 되풀이된 것은 옮기기만 받는다. 게임의 글쇠가 아니면 null. */
export function keyCommand(code: string, repeat: boolean): InputCommand | null {
  const c = KEYS[code] ?? null;
  return c && repeat && c.t !== 'move' ? null : c;
}

export class KeyboardDevice implements Device {
  bind(sink: Sink): void {
    window.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.altKey || e.metaKey || !(e.code in KEYS)) return;
      e.preventDefault();
      const c = keyCommand(e.code, e.repeat);
      if (c) sink.emit(c);
    });
  }
}
