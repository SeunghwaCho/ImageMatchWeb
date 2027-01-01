// 화면 배치: 판과 단추가 어디에 있는가. 그리는 쪽(Renderer)과 누르는 쪽(InputRouter)이 같은 값을 쓴다.
import { BoardProfile } from '../game/BoardProfile';
import { GameStateType, GameStateValue } from '../game/GameState';
import { AppCommand } from '../input/Command';

export interface Point { x: number; y: number }
export interface Rect extends Point { w: number; h: number }

export type ButtonId =
  | 'pause' | 'hint' | 'mute' | 'start' | 'resume' | 'newgame' | 'tryagain' | 'challenge' | 'win' | 'help'
  | 'help-close' | 'help-prev' | 'help-next' | 'help-list' | `help-page-${number}`;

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
  buttonX: number;
  buttonY: number;
  buttonW: number;
  buttonH: number;
}

export function computeLayout(width: number, height: number): Layout {
  const { boardWidth, boardHeight } = BoardProfile;
  const blockSize = Math.min(Math.floor(width / boardWidth), Math.floor(height / (boardHeight + 5.5)));
  const startX = Math.floor((width - blockSize * boardWidth) / 2);
  const startY = Math.floor(blockSize * 1.5);
  const buttonW = blockSize * 4;
  return {
    width, height, blockSize, startX, startY,
    endX: startX + blockSize * boardWidth,
    endY: startY + blockSize * boardHeight,
    buttonX: Math.floor((width - buttonW) / 2),
    buttonY: blockSize * 2,
    buttonW,
    buttonH: Math.floor(blockSize * 1.5),
  };
}

export const contains = (r: Rect, p: Point): boolean =>
  p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;

/** 그 점에 있는 판의 칸. 판 밖이면 null. */
export function cellAt(l: Layout, p: Point): Point | null {
  if (p.x < l.startX || p.x >= l.endX || p.y < l.startY || p.y >= l.endY) return null;
  return { x: Math.floor((p.x - l.startX) / l.blockSize), y: Math.floor((p.y - l.startY) / l.blockSize) };
}

/** 그 상태의 화면에 있는 단추들. */
export function buttonsFor(state: GameStateValue, l: Layout, canChallenge: boolean): Button[] {
  const bs = l.blockSize;
  const big = (id: ButtonId, row: number, command: AppCommand): Button =>
    ({ id, command, x: l.buttonX, y: l.buttonY + bs * row, w: l.buttonW, h: l.buttonH });
  const challenge = (row: number): Button[] => (canChallenge ? [big('challenge', row, { type: 'CHALLENGE' })] : []);

  const help = (row: number): Button => big('help', row, { type: 'HELP', to: 'open' });

  switch (state) {
    case GameStateType.PLAY: {
      const y = l.endY + Math.floor(bs * 0.2);
      const mute = bs * 0.7;
      return [
        { id: 'mute', command: { type: 'MUTE_TOGGLE' }, x: l.endX - bs * 5, y: y + (bs - mute) / 2, w: mute, h: mute },
        { id: 'hint', command: { type: 'HINT' }, x: l.endX - bs * 3, y, w: bs, h: bs },
        { id: 'pause', command: { type: 'PAUSE' }, x: l.endX - bs, y, w: bs, h: bs },
      ];
    }
    case GameStateType.PAUSE:
      return [big('resume', 1, { type: 'RESUME' }), big('newgame', 4, { type: 'NEW_GAME' }), ...challenge(7), help(canChallenge ? 10 : 7)];
    case GameStateType.END:
      // Anywhere on the screen continues
      return [{ ...big('win', 5, { type: 'WIN_CONTINUE' }), hit: { x: 0, y: 0, w: l.width, h: l.height } }];
    case GameStateType.GAMEOVER:
      return [big('tryagain', 4, { type: 'TRY_AGAIN' }), big('newgame', 6, { type: 'NEW_GAME' }), ...challenge(8), help(canChallenge ? 10 : 8)];
    default:
      return [big('start', 2, { type: 'PLAY' }), help(5)];
  }
}
