// 게임 진행: 행동(GameAction)을 받아 상태를 바꾸고 일어난 일(GameEvent)을 돌려준다.
// 화면, 소리, 저장, 입력 장치를 모른다. 무엇을 보여 주고 들려줄지는 사건을 받은 쪽이 정한다.
import { BoardProfile, GAME_RULES } from './BoardProfile';
import { GameStateValue } from './GameState';
import { Mahjong } from './Mahjong';
import { Point, meltsAt } from './deal';

export type GameAction =
  | { type: 'REMOVE'; x: number; y: number }
  | { type: 'PLAY' }
  | { type: 'PAUSE' }
  | { type: 'RESUME' }
  | { type: 'NEW_GAME' }
  | { type: 'TRY_AGAIN' }
  | { type: 'HINT' }
  /** 지나온 스테이지를 골라 한다. 하던 스테이지가 아니면 점수는 0부터다. */
  | { type: 'STAGE'; stage: number }
  | { type: 'WIN_CONTINUE' };

export interface Tile { x: number; y: number; type: number }

export type GameEvent =
  /** 짝을 지웠다. gain 은 실제로 는 만큼. cleared 면 판이 비었다(finish 를 부를 차례). */
  | {
    t: 'matched'; x: number; y: number; blocks: Tile[]; cleared: boolean;
    /** 짝을 지우기 전의 얼음과, 그 가운데 이번에 깨진 것. */
    ice: Point[]; melted: Point[];
    scoreGain: number; timeGain: number; hintGain: number;
  }
  | { t: 'missed'; x: number; y: number }
  /** 막힌 판을 다시 놓았다. before 는 짝만 지운 그 전의 판. nanhee 면 난희 타일이 나왔다. */
  | { t: 'reshuffled'; nanhee: boolean; before: number[][] }
  | { t: 'hint'; shown: boolean }
  | { t: 'timeLow'; time: number }
  | { t: 'state'; state: GameStateValue };

const TIME_LOW = 5;
const MAX_STAGE = 1123;

/** 웹으로 바뀌기 전의 안드로이드 앱이 남긴 기록. going 은 하던 스테이지. */
export interface LegacyRecord {
  highScore: number;
  highStage: number;
  going?: { stage: number; score: number; hint: number };
}

export class GameSession {
  private game: Mahjong;

  constructor(private create: () => Mahjong = () => new Mahjong()) {
    this.game = create();
  }

  /** 읽기 전용으로 쓴다. 바꾸는 일은 dispatch 로만 한다. */
  get model(): Mahjong { return this.game; }
  get state(): GameStateValue { return this.game.getState(); }

  dispatch(action: GameAction): GameEvent[] {
    const game = this.game;
    switch (action.type) {
      case 'PLAY':
        return game.isIdleState() ? this.moved(() => game.play()) : [];
      case 'PAUSE':
        return game.isPlayState() ? this.moved(() => game.pause()) : [];
      case 'RESUME':
        return game.isPauseState() ? this.moved(() => game.play()) : [];
      case 'NEW_GAME':
        return this.moved(() => game.newGame());
      case 'TRY_AGAIN':
        return this.moved(() => game.tryAgain());
      case 'STAGE':
        return this.pickStage(action.stage);
      case 'WIN_CONTINUE':
        return game.isEndState() ? this.moved(() => game.idle()) : [];
      case 'HINT':
        return game.isPlayState() ? [{ t: 'hint', shown: game.updateHint() }] : [];
      case 'REMOVE':
        return game.isPlayState() ? this.remove(action.x, action.y) : [];
    }
  }

  /** 1초가 지났다. */
  tick(): GameEvent[] {
    const game = this.game;
    if (!game.isPlayState() || game.isFinishGame()) return [];
    if (!game.tick()) return this.moved(() => game.gameoverState());
    const time = game.getTime();
    return time <= TIME_LOW ? [{ t: 'timeLow', time }] : [];
  }

  /** 판이 비었으면 이긴 것으로 한다. 마지막 짝의 연출이 끝난 뒤에 부른다. */
  finish(): GameEvent[] {
    const game = this.game;
    const playing = game.isPlayState() || game.isPauseState();
    return playing && game.isFinishGame() ? this.moved(() => game.winState()) : [];
  }

  toJSON(): object { return this.game.toJSON(); }

  /** 저장을 이어받는다. 실패하면 던지고, 하던 게임은 그대로다. */
  restore(data: Record<string, unknown>): void {
    const game = this.create();
    game.fromJSON(data);
    this.game = game;
    this.finish(); // the page was closed while the last pair was still fading out
  }

  /** 옛 앱의 기록을 이어받는다. 판은 남아 있지 않으므로 하던 스테이지의 처음부터다. */
  adopt(old: LegacyRecord): void {
    const game = this.create();
    const info = game.getGameInfo();
    const stage = (n: number): number => Math.max(1, Math.min(MAX_STAGE, n));
    if (old.going) {
      game.startAt(stage(old.going.stage));
      info.setScore(old.going.score);
      info.setHint(old.going.hint);
      info.backup();
    }
    info.setHighScore(Math.max(old.highScore, info.getScore()));
    info.setHighStage(stage(old.highStage));
    this.game = game;
  }

  private pickStage(stage: number): GameEvent[] {
    const game = this.game, info = game.getGameInfo();
    if (stage < 1 || stage > info.getHighStage()) return [];
    return this.moved(() => {
      const same = stage === info.getStage();
      if (same) info.revert(); // 그 스테이지를 시작할 때로
      const score = same ? info.getScore() : 0, hint = Math.max(GAME_RULES.firstHints, info.getHint());
      game.startAt(stage);
      info.setScore(score);
      info.setHint(hint);
      info.backup();
    });
  }

  private remove(x: number, y: number): GameEvent[] {
    const game = this.game;
    const board = game.getBoard();
    const blocks = game.previewRemovableBlocks(x, y).map(({ x, y, type }) => ({ x, y, type }));
    const expected = board.getBoard().map(row => [...row]);
    for (const b of blocks) expected[b.y][b.x] = 0;
    const nanheeBefore = this.hasNanhee();
    const score = game.getScore();
    const time = game.getTime();
    const hints = game.getHintCount();
    const frozen = board.getIce();

    game.removeBlock(x, y);

    const melts = meltsAt({ x, y }, blocks);
    const events: GameEvent[] = blocks.length === 0
      ? [{ t: 'missed', x, y }]
      : [{
        t: 'matched', x, y, blocks,
        cleared: game.isFinishGame(),
        ice: frozen,
        melted: frozen.filter(p => melts.has(`${p.x},${p.y}`)),
        scoreGain: game.getScore() - score,
        timeGain: game.getTime() - time,
        hintGain: game.getHintCount() - hints,
      }];
    // 지운 짝 말고도 달라졌으면 막힌 판을 다시 놓은 것이다
    if (board.getBoard().some((row, j) => row.some((t, i) => t !== expected[j][i]))) {
      events.push({ t: 'reshuffled', nanhee: !nanheeBefore && this.hasNanhee(), before: expected });
    }
    return events;
  }

  private hasNanhee(): boolean {
    return this.game.getBoard().getBoard().some(row => row.includes(BoardProfile.NANHEE));
  }

  private moved(change: () => unknown): GameEvent[] {
    change();
    return [{ t: 'state', state: this.game.getState() }];
  }
}
