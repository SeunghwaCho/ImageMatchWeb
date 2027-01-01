// 화면 배치: 판과 단추가 어디에 있는가. 그리는 쪽(Renderer)과 누르는 쪽(InputRouter)이 같은 값을 쓴다.
import { BoardProfile } from '../game/BoardProfile';
import { GameStateType, GameStateValue } from '../game/GameState';
import { AppCommand } from '../input/Command';

export interface Point { x: number; y: number }
export interface Rect extends Point { w: number; h: number }

export type ButtonId =
  | 'pause' | 'hint' | 'mute' | 'start' | 'resume' | 'newgame' | 'tryagain' | 'challenge' | 'win' | 'help'
  | 'help-close' | 'help-prev' | 'help-next' | 'help-list' | `help-page-${number}`
  | 'character' | `char-${string}` | 'exit-stay' | 'exit-leave';

export interface Button extends Rect {
  id: ButtonId;
  command: AppCommand;
  /** 그림보다 넓게 눌리는 단추의 누르는 자리. */
  hit?: Rect;
  /** 그림이 없는 단추의 글. */
  text?: string;
  /** 커서가 처음 놓이는 단추. */
  primary?: boolean;
}

export interface Layout {
  width: number;
  height: number;
  blockSize: number;
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  /** 넓은 화면: 점수는 판의 왼쪽, 단추는 오른쪽. 아니면 판의 위와 아래. */
  wide: boolean;
  /** 스테이지와 점수를 적는 자리. */
  info: Rect;
  /** 시간 막대. 넓은 화면에서는 세로로 선다. */
  timer: Rect;
}

/** 판 말고 위아래로(좁은 화면), 좌우로(넓은 화면) 필요한 것까지 더한 칸 수. */
const TALL_ROWS = 15.9, WIDE_ROWS = 12.6, WIDE_COLS = 16.4;

/** 판이 더 커지는 쪽으로 놓는다. */
export function computeLayout(width: number, height: number): Layout {
  const { boardWidth, boardHeight } = BoardProfile;
  const tall = Math.min(Math.floor((width - 4) / boardWidth), Math.floor(height / TALL_ROWS));
  const side = Math.min(Math.floor(width / WIDE_COLS), Math.floor(height / WIDE_ROWS));
  const wide = side > tall;
  const bs = wide ? side : tall;
  const startX = Math.floor((width - bs * boardWidth) / 2);
  const top = (height - bs * TALL_ROWS) / 2;
  const startY = Math.floor(wide ? (height - bs * boardHeight) / 2 : top + bs * 2.15);
  const endX = startX + bs * boardWidth;
  const endY = startY + bs * boardHeight;
  const timer = wide
    ? { x: startX - bs * 0.85, y: startY, w: bs * 0.45, h: endY - startY }
    : { x: startX + bs * 0.1, y: startY - bs * 0.8, w: endX - startX - bs * 0.2, h: bs * 0.55 };
  const infoW = Math.min(bs * 5, timer.x - bs * 0.55);
  const info = wide
    ? { x: timer.x - bs * 0.35 - infoW, y: startY, w: infoW, h: endY - startY }
    : { x: timer.x, y: top + bs * 0.25, w: timer.w, h: bs };
  return { width, height, blockSize: bs, startX, startY, endX, endY, wide, info, timer };
}

export const contains = (r: Rect, p: Point): boolean =>
  p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;

/** 그 점에 있는 판의 칸. 판 밖이면 null. */
export function cellAt(l: Layout, p: Point): Point | null {
  if (p.x < l.startX || p.x >= l.endX || p.y < l.startY || p.y >= l.endY) return null;
  return { x: Math.floor((p.x - l.startX) / l.blockSize), y: Math.floor((p.y - l.startY) / l.blockSize) };
}

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

interface Menu {
  /** 제목과 글의 자리. */
  head: Rect;
  /** 그림의 자리: 시작 화면은 로고, 나머지는 내 캐릭터. */
  picture: Rect;
  at: (i: number) => Rect;
}

/** 메뉴 화면: 위에서부터 그림, 제목, 단추 count 개. 넓은 화면에서는 그림이 왼쪽 절반에 따로 선다. */
function menu(state: GameStateValue, l: Layout, count: number): Menu {
  const idle = state === GameStateType.IDLE;
  const side = l.wide ? l.width * 0.46 : 0; // 그림이 차지하는 왼쪽
  const room = l.width - side;
  const w = Math.min(room * 0.74, 340);
  const h = clamp(l.height * 0.075, 44, 64);
  const step = h * 1.26;
  const buttons = step * count - (step - h);
  const headH = idle ? clamp(l.height * 0.2, 84, 190) : clamp(l.height * 0.2, 84, 170);
  // 그림은 남는 높이만큼만 커진다
  const free = l.height - headH - buttons - 24;
  const pictureH = l.wide ? 0 : clamp(free, 0, idle ? Math.min(l.height * 0.34, (l.width - 32) * 0.72) : Math.min(l.height * 0.2, 190));
  const gap = pictureH > 0 ? 8 : 0;
  const top = (l.height - pictureH - gap - headH - buttons) / 2;
  const x = side + (room - w) / 2;
  const tall = Math.min(l.height * (idle ? 0.8 : 0.5), 520);
  return {
    picture: l.wide ? { x: 16, y: (l.height - tall) / 2, w: side - 24, h: tall } : { x: 16, y: top, w: l.width - 32, h: pictureH },
    head: { x: side + 16, y: top + pictureH + gap, w: room - 32, h: headH },
    at: i => ({ x, y: top + pictureH + gap + headH + step * i, w, h }),
  };
}

/** 메뉴 화면의 제목 자리. */
export const menuHead = (state: GameStateValue, l: Layout, buttons: Button[]): Rect => menu(state, l, buttons.length).head;
/** 메뉴 화면의 그림 자리. */
export const menuPicture = (state: GameStateValue, l: Layout, buttons: Button[]): Rect => menu(state, l, buttons.length).picture;

/** 앱을 닫을지 묻는 화면의 단추. 되돌릴 수 있는 쪽이 위다. */
export function exitButtons(l: Layout): Button[] {
  const { at } = menu(GameStateType.NONE, l, 2);
  return [
    { id: 'exit-stay', text: '계속하기', command: { type: 'EXIT', to: 'stay' }, primary: true, ...at(0) },
    { id: 'exit-leave', text: '종료', command: { type: 'EXIT', to: 'leave' }, ...at(1) },
  ];
}

/** 게임 중에 내 캐릭터가 지켜보는 자리. */
export function playFace(l: Layout): Rect {
  const { info, wide, blockSize: bs } = l;
  if (!wide) return { x: info.x, y: info.y, w: info.h, h: info.h };
  const s = Math.min(bs * 1.9, info.w);
  return { x: info.x + info.w - s, y: info.y + info.h - s, w: s, h: s };
}

/** 그 상태의 화면에 있는 단추들. */
export function buttonsFor(state: GameStateValue, l: Layout, canChallenge: boolean): Button[] {
  if (state === GameStateType.PLAY) return playButtons(l);

  const newGame: Entry = ['newgame', '새 게임', { type: 'NEW_GAME' }];
  const rest: Entry[] = [
    ...(canChallenge ? [['challenge', '도전', { type: 'CHALLENGE' }] as Entry] : []),
    ['help', '도움말', { type: 'HELP', to: 'open' }],
  ];
  const list: Entry[] =
    state === GameStateType.PAUSE ? [['resume', '이어 하기', { type: 'RESUME' }], newGame, ...rest]
    : state === GameStateType.END ? [['win', '다음 스테이지', { type: 'WIN_CONTINUE' }]]
    : state === GameStateType.GAMEOVER ? [['tryagain', '한 번 더', { type: 'TRY_AGAIN' }], newGame, ...rest]
    : [['start', '시작', { type: 'PLAY' }], ['character', '캐릭터', { type: 'CHARACTER', to: 'open' }], rest[rest.length - 1]];
  const { at } = menu(state, l, list.length);
  return list.map(([id, text, command], i) => ({
    id, text, command, primary: i === 0, ...at(i),
    // Anywhere on the screen continues
    ...(id === 'win' ? { hit: { x: 0, y: 0, w: l.width, h: l.height } } : {}),
  }));
}

type Entry = [ButtonId, string, AppCommand];

function playButtons(l: Layout): Button[] {
  const bs = l.blockSize;
  const mute: Entry = ['mute', '소리', { type: 'MUTE_TOGGLE' }];
  const hint: Entry = ['hint', '힌트', { type: 'HINT' }];
  const pause: Entry = ['pause', '멈춤', { type: 'PAUSE' }];
  if (l.wide) {
    const h = Math.max(44, bs * 1.25);
    const step = h + bs * 0.5;
    const top = (l.height - h - step * 2) / 2;
    return [pause, hint, mute].map(([id, text, command], i) =>
      ({ id, text, command, x: l.endX + bs * 0.7, y: top + step * i, w: Math.max(104, bs * 3.1), h }));
  }
  const y = l.endY + bs * 0.35, h = bs * 1.2, small = bs * 1.6;
  const left = l.timer.x, w = l.timer.w, gap = bs * 0.25;
  const place: [Entry, number, number][] = [[mute, left, small], [hint, left + small + gap, w - (small + gap) * 2], [pause, left + w - small, small]];
  return place.map(([[id, text, command], x, bw]) => ({ id, text, command, x, y, w: bw, h }));
}
