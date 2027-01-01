// 화면 배치: 판과 단추가 어디에 있는가. 그리는 쪽(Renderer)과 누르는 쪽(InputRouter)이 같은 값을 쓴다.
import { BoardProfile } from '../game/BoardProfile';
import { GameStateType, GameStateValue } from '../game/GameState';
import { AppCommand } from '../input/Command';

export interface Point { x: number; y: number }
export interface Rect extends Point { w: number; h: number }

export type ButtonId =
  | 'pause' | 'hint' | 'mute' | 'start' | 'resume' | 'newgame' | 'tryagain' | 'win' | 'again' | 'help'
  | 'daily' | 'leave' | 'stages' | 'stages-close' | 'stages-prev' | 'stages-next' | `stage-${number}`
  | 'help-close' | 'help-prev' | 'help-next' | 'help-list' | `help-page-${number}`
  | 'character' | `char-${string}` | 'exit' | 'exit-stay' | 'exit-home' | 'exit-leave' | 'logo'
  | 'settings' | 'settings-close' | 'set-logo' | 'set-buzz'
  | 'policy' | 'policy-close' | 'policy-prev' | 'policy-next';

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
  /** 나가기(문) 단추의 자리: 오른쪽 위의 맨 끝. 닫을 수 있는 앱 안에서만 있다. */
  door: Rect | null;
}

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

/** 판 말고 위아래로(좁은 화면), 좌우로(넓은 화면) 필요한 것까지 더한 칸 수. */
const TALL_ROWS = 15.9, WIDE_ROWS = 12.6, WIDE_COLS = 16.4;

/** 판이 더 커지는 쪽으로 놓는다. app: 앱 안이라 나가기 단추가 있는가. */
export function computeLayout(width: number, height: number, app = false): Layout {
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
  let door: Rect | null = null;
  if (app && wide) {
    const s = clamp(bs * 1.1, 44, 64);
    door = { x: width - s - 10, y: 10, w: s, h: s };
  } else if (app) {
    // 점수가 그만큼 왼쪽으로 비켜난다
    const s = Math.min(bs, 60);
    door = { x: info.x + info.w - s, y: info.y + (info.h - s) / 2, w: s, h: s };
    info.w -= s + bs * 0.2;
  }
  return { width, height, blockSize: bs, startX, startY, endX, endY, wide, info, timer, door };
}

export const contains = (r: Rect, p: Point): boolean =>
  p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;

/** 그 점에 있는 판의 칸. 판 밖이면 null. */
export function cellAt(l: Layout, p: Point): Point | null {
  if (p.x < l.startX || p.x >= l.endX || p.y < l.startY || p.y >= l.endY) return null;
  return { x: Math.floor((p.x - l.startX) / l.blockSize), y: Math.floor((p.y - l.startY) / l.blockSize) };
}

interface Menu {
  /** 제목과 글의 자리. */
  head: Rect;
  /** 그림의 자리: 시작 화면은 로고, 나머지는 내 캐릭터. */
  picture: Rect;
  /** i 째 줄에서 of 개 가운데 j 째 자리. */
  at: (i: number, j?: number, of?: number) => Rect;
}

/** 메뉴 화면: 위에서부터 그림, 제목, 단추 count 줄. 넓은 화면에서는 그림이 왼쪽 절반에 따로 선다. */
function menu(state: GameStateValue, l: Layout, count: number): Menu {
  const idle = state === GameStateType.IDLE;
  const side = l.wide ? l.width * 0.46 : 0; // 그림이 차지하는 왼쪽
  const room = l.width - side;
  const w = Math.min(room * 0.84, 360);
  const h = clamp(l.height * 0.075, 44, 64);
  const step = h * 1.26;
  const buttons = step * count - (step - h);
  const roof = l.door ? l.door.y + l.door.h + 4 : 0; // 나가기 단추의 아래부터 쓴다
  // 그림이 옆에 서면 제목이 높이를 더 쓸 수 있다
  const headH = Math.min(clamp(l.height * (l.wide ? 0.38 : idle ? 0.22 : 0.25), 84, 230), l.height - buttons - 24 - roof);
  // 그림은 남는 높이만큼만 커진다
  const free = l.height - headH - buttons - 24 - roof;
  const pictureH = l.wide ? 0 : clamp(free, 0, idle ? Math.min(l.height * 0.34, (l.width - 32) * 0.72) : Math.min(l.height * 0.2, 190));
  const gap = pictureH > 0 ? 8 : 0;
  const top = Math.max((l.height - pictureH - gap - headH - buttons) / 2, roof);
  const x = side + (room - w) / 2;
  const tall = Math.min(l.height * (idle ? 0.8 : 0.5), 520);
  return {
    picture: l.wide ? { x: 16, y: (l.height - tall) / 2, w: side - 24, h: tall } : { x: 16, y: top, w: l.width - 32, h: pictureH },
    head: { x: side + 16, y: top + pictureH + gap, w: room - 32, h: headH },
    at: (i, j = 0, of = 1) => {
      const one = (w - (step - h) * (of - 1)) / of;
      return { x: x + (one + step - h) * j, y: top + pictureH + gap + headH + step * i, w: one, h };
    },
  };
}

/** 메뉴의 단추가 몇 줄인가. 나가기 단추는 메뉴의 것이 아니다. */
const rowsOf = (buttons: Button[]): number => new Set(buttons.filter(b => b.id !== 'exit').map(b => b.y)).size;

/** 메뉴 화면의 제목 자리. */
export const menuHead = (state: GameStateValue, l: Layout, buttons: Button[]): Rect => menu(state, l, rowsOf(buttons)).head;
/** 메뉴 화면의 그림 자리. */
export const menuPicture = (state: GameStateValue, l: Layout, buttons: Button[]): Rect => menu(state, l, rowsOf(buttons)).picture;

/** 한 줄에 하나씩 놓은 단추. */
function column(l: Layout, list: Entry[], primary: ButtonId): Button[] {
  const { at } = menu(GameStateType.NONE, l, list.length);
  return list.map(([id, text, command], i) => ({ id, text, command, primary: id === primary, ...at(i) }));
}

/** 문 단추를 누르면 묻는 화면의 단추. 되돌릴 수 있는 쪽이 위다. home 은 첫 화면이 아닌 데서 물었는가. */
export function exitButtons(l: Layout, home: boolean): Button[] {
  return column(l, [
    ['exit-stay', '계속하기', { type: 'EXIT', to: 'stay' }],
    ...(home ? [['exit-home', '첫 화면으로', { type: 'HOME' }] as Entry] : []),
    ['exit-leave', '종료', { type: 'EXIT', to: 'leave' }],
  ], 'exit-stay');
}

/** 설정 화면의 단추. */
export function settingButtons(l: Layout, on: { sound: boolean; buzz: boolean; logo: boolean }): Button[] {
  const word = (v: boolean): string => (v ? '켬' : '끔');
  return column(l, [
    ['mute', `소리: ${word(on.sound)}`, { type: 'MUTE_TOGGLE' }],
    ['set-buzz', `진동: ${word(on.buzz)}`, { type: 'TOGGLE', what: 'buzz' }],
    ['set-logo', `시작할 때 로고: ${word(on.logo)}`, { type: 'TOGGLE', what: 'logo' }],
    ['policy', '개인정보 처리방침', { type: 'POLICY', to: 'open' }],
    ['settings-close', '닫기', { type: 'SETTINGS', to: 'close' }],
  ], 'settings-close');
}

/** 게임 중에 내 캐릭터가 지켜보는 자리. */
export function playFace(l: Layout): Rect {
  const { info, wide, blockSize: bs } = l;
  if (!wide) return { x: info.x, y: info.y, w: info.h, h: info.h };
  const s = Math.min(bs * 1.9, info.w);
  return { x: info.x + info.w - s, y: info.y + info.h - s, w: s, h: s };
}

/** 그 상태의 화면에 있는 단추들. 나가기 단추는 맨 끝이다. daily 는 오늘의 퍼즐을 하는 중인가, going 은 하던 판을 멈춰 두고 첫 화면에 왔는가. */
export function buttonsFor(state: GameStateValue, l: Layout, daily = false, going = false): Button[] {
  const { door } = l;
  const exit: Button[] = door ? [{ id: 'exit', command: { type: 'EXIT', to: 'ask' }, ...door, hit: { x: door.x - 6, y: door.y - 6, w: door.w + 12, h: door.h + 12 } }] : [];
  return [...screenButtons(state, l, daily, going), ...exit];
}

function screenButtons(state: GameStateValue, l: Layout, daily: boolean, going: boolean): Button[] {
  if (state === GameStateType.PLAY) return playButtons(l);

  const start: Entry = ['start', '시작', { type: 'PLAY' }], resume: Entry = ['resume', '이어 하기', { type: 'RESUME' }];
  const retry: Entry = ['tryagain', '한 번 더', { type: 'TRY_AGAIN' }], again: Entry = ['again', '다시 하기', { type: 'TRY_AGAIN' }];
  const leave: Entry = ['leave', '첫 화면', { type: 'HOME' }], help: Entry = ['help', '도움말', { type: 'HELP', to: 'open' }];
  const stages: Entry = ['stages', '스테이지', { type: 'STAGES', to: 'open' }], fresh: Entry = ['newgame', '새 게임', { type: 'NEW_GAME' }];
  const { PAUSE, END, GAMEOVER } = GameStateType;
  const rows: Entry[][] = daily
    ? (state === PAUSE ? [[resume], [leave]] : state === END ? [[leave], [again]] : state === GAMEOVER ? [[retry], [leave]] : [[start], [leave]])
    : state === PAUSE ? [[resume], [stages, fresh], [help, leave]]
    : state === END ? [[['win', '다음 스테이지', { type: 'WIN_CONTINUE' }]], [again]]
    : state === GAMEOVER ? [[retry], [stages, fresh], [help]]
    : [[going ? resume : start], [['daily', '오늘의 퍼즐', { type: 'DAILY' }], stages], [['character', '캐릭터', { type: 'CHARACTER', to: 'open' }], ['settings', '설정', { type: 'SETTINGS', to: 'open' }]], [help]];
  const { at } = menu(state, l, rows.length);
  return rows.flatMap((row, i) => row.map(([id, text, command], j) => ({
    id, text, command, primary: i === 0, ...at(i, j, row.length),
    // 단추 밖의 아무 데나 눌러도 넘어간다
    ...(id === 'win' ? { hit: { x: 0, y: 0, w: l.width, h: l.height } } : {}),
  })));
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
