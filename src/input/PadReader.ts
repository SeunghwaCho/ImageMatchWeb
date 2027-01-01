// 조이패드의 단추와 스틱 → 명령. 화면도 브라우저도 모르는 순수 모듈(mahjong 의 pad.ts 를 옮겼다).
// 번호는 브라우저의 "standard" 배치다:
//   0 A/× 누르기   1 B/○ 일시정지   2 X/□ 힌트   3 Y/△ 음소거   8 Back 도움말   9 Start 일시정지   12~15 십자   축 0, 1 왼쪽 스틱
import { InputCommand } from './Command';

export interface PadSnapshot { buttons: boolean[]; axes: number[] }

const BUTTONS: [number, InputCommand][] = [
  [0, { t: 'press' }], [1, { t: 'pause' }], [2, { t: 'hint' }], [3, { t: 'mute' }],
  [8, { t: 'help' }], [9, { t: 'pause' }],
];
type Dir = 'up' | 'down' | 'left' | 'right';
const DIRS: [Dir, number, InputCommand][] = [
  ['up', 12, { t: 'move', dx: 0, dy: -1 }], ['down', 13, { t: 'move', dx: 0, dy: 1 }],
  ['left', 14, { t: 'move', dx: -1, dy: 0 }], ['right', 15, { t: 'move', dx: 1, dy: 0 }],
];

/** 다른 배치의 패드는 단추 번호의 뜻이 달라 읽지 않는다. */
export const isStandardPad = (mapping: string): boolean => mapping === 'standard';

export const STICK_DEAD = 0.5;
/** 누르고 있을 때 처음 되풀이까지, 그 뒤의 간격(ms). */
export const REPEAT_FIRST = 300;
export const REPEAT_EVERY = 90;

function heldDirs(s: PadSnapshot): Set<Dir> {
  const held = new Set<Dir>();
  for (const [dir, button] of DIRS) if (s.buttons[button]) held.add(dir);
  const x = s.axes[0] || 0;
  const y = s.axes[1] || 0;
  // 비스듬히 기울이면 더 센 쪽 하나로만 간다
  if (Math.max(Math.abs(x), Math.abs(y)) >= STICK_DEAD) {
    if (Math.abs(x) >= Math.abs(y)) held.add(x < 0 ? 'left' : 'right');
    else held.add(y < 0 ? 'up' : 'down');
  }
  return held;
}

/** 이어지는 스냅숏을 명령으로 바꾼다: 단추는 눌린 순간에, 방향은 누르고 있으면 되풀이해서. */
export class PadReader {
  private prev: boolean[] = [];
  private next = new Map<Dir, number>();

  /** 처음 본 패드의 지금 상태를 이미 눌려 있던 것으로 친다: 패드를 깨운 단추는 게임의 입력이 아니다. */
  constructor(first: PadSnapshot, now: number) {
    this.prev = first.buttons.slice();
    for (const d of heldDirs(first)) this.next.set(d, now + REPEAT_FIRST);
  }

  read(s: PadSnapshot, now: number): InputCommand[] {
    const out: InputCommand[] = [];
    for (const [i, c] of BUTTONS) if (s.buttons[i] && !this.prev[i]) out.push(c);
    this.prev = s.buttons.slice();

    const held = heldDirs(s);
    for (const [dir, , c] of DIRS) {
      const due = this.next.get(dir);
      if (!held.has(dir)) {
        this.next.delete(dir);
      } else if (due === undefined || now >= due) {
        this.next.set(dir, now + (due === undefined ? REPEAT_FIRST : REPEAT_EVERY));
        out.push(c);
      }
    }
    return out;
  }
}
