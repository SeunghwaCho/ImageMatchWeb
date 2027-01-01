// 조립: 진행(GameSession)에서 일어난 일을 화면, 소리, 저장, 시계에 전한다.
import { SecondTimer } from './app/SecondTimer';
import { buzz } from './app/haptics';
import { SoundManager, SoundName } from './audio/SoundManager';
import { CanvasDisplay, Display } from './display/Display';
import { Combo } from './fx/Combo';
import { Effects } from './fx/Effects';
import { BoardProfile } from './game/BoardProfile';
import { GameEvent, GameSession, Tile } from './game/GameSession';
import { GameStateType, GameStateValue } from './game/GameState';
import { HelpBook, fontOf } from './help/HelpBook';
import { AppCommand } from './input/Command';
import { InputRouter, InputView } from './input/InputRouter';
import { GamepadDevice } from './input/devices/gamepad';
import { KeyboardDevice } from './input/devices/keyboard';
import { PointerDevice } from './input/devices/pointer';
import { GameStorage } from './storage/GameStorage';
import { SaveKeeper } from './storage/SaveKeeper';
import { AssetGenerator } from './ui/AssetGenerator';
import { Layout, buttonsFor, computeLayout } from './ui/Layout';
import { Renderer } from './ui/Renderer';

type Matched = Extract<GameEvent, { t: 'matched' }>;
type Reshuffled = Extract<GameEvent, { t: 'reshuffled' }>;

const NOTICE_MS = 2200;
const COMBO_SOUNDS: SoundName[] = ['combo_1', 'combo_2', 'combo_3', 'combo_4', 'combo_5'];
/** 마지막 짝이 터지는 것을 보여 준 뒤에 이긴 화면으로 간다. */
const CLEAR_PAUSE_MS = 480;
const COMMAND_SOUNDS: Partial<Record<AppCommand['type'], SoundName>> = {
  PLAY: 'start', PAUSE: 'pause', RESUME: 'click', NEW_GAME: 'click', TRY_AGAIN: 'click', CHALLENGE: 'click', WIN_CONTINUE: 'click',
};

export class App {
  private session = new GameSession();
  private saves = new SaveKeeper(new GameStorage());
  private sound = new SoundManager();
  private timer = new SecondTimer(() => this.onSecond());
  private reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  private fx = new Effects(() => this.reducedMotion.matches);
  private combo = new Combo();
  /** 짝이 날아가는 동안 보여 줄 판. 그사이 다시 섞인 판이 미리 보이지 않게 한다. */
  private shownBoard: number[][] | null = null;
  /** 짝의 연출이 끝나지 않아 시계가 기다린다. */
  private matching = false;
  private help = new HelpBook((text, px, bold) => {
    this.display.ctx.font = fontOf(px, bold);
    return this.display.ctx.measureText(text).width;
  });
  private display: Display;
  private layout: Layout;
  private renderer: Renderer;
  private input: InputRouter;
  private frameId: number | null = null;
  private notice: string | null = null;
  private noticeTimer = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.display = new CanvasDisplay(canvas);
    this.layout = computeLayout(this.display.width, this.display.height);
    this.renderer = new Renderer(this.display);
    this.input = new InputRouter(() => this.view(), (c) => this.handleCommand(c), () => this.render());
    this.input.blocked = true; // until the saved game is restored
    this.input.listen(new PointerDevice(this.display), new KeyboardDevice(), new GamepadDevice());
    this.watchPage();
    this.init();
  }

  private watchPage(): void {
    window.addEventListener('resize', () => {
      this.display.resize();
      this.layout = computeLayout(this.display.width, this.display.height);
      this.renderer.setLayout(this.layout);
      this.render();
    });
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) return;
      this.handleEvents(this.session.dispatch({ type: 'PAUSE' }));
      this.saveGame();
      this.render();
    });
    // pagehide is more reliable on mobile, beforeunload is the desktop fallback
    window.addEventListener('pagehide', () => this.saveGame());
    window.addEventListener('beforeunload', () => this.saveGame());
  }

  private async init(): Promise<void> {
    this.sound.load();
    try {
      const assets = new AssetGenerator(50);
      await assets.loadImages();
      this.renderer.setAssets(assets);
    } catch {
      // Keep the default renderer with fallback assets
    }
    const result = await this.saves.restore((data) => this.session.restore(data));
    if (result === 'unreadable' || result === 'unavailable') {
      console.error('Failed to load game:', result);
    }
    if (this.session.state === GameStateType.PLAY) this.timer.start();
    this.input.blocked = false;
    this.render();
  }

  private view(): InputView {
    if (this.help.isOpen) {
      const { width, height } = this.layout;
      return { state: GameStateType.NONE, layout: this.layout, buttons: this.help.buttons(width, height), back: { type: 'HELP', to: 'close' } };
    }
    const { state, canChallenge } = this.session;
    return { state, layout: this.layout, buttons: buttonsFor(state, this.layout, canChallenge) };
  }

  private handleCommand(cmd: AppCommand): void {
    if (cmd.type === 'CURSOR_MOVED') {
      this.sound.play('cursor');
    } else if (cmd.type === 'MUTE_TOGGLE') {
      this.sound.toggleMute();
    } else if (cmd.type === 'HELP') {
      this.turnHelp(cmd.to);
    } else if (cmd.type === 'NOTICE') {
      this.showNotice(cmd.text);
    } else {
      const sound = COMMAND_SOUNDS[cmd.type];
      if (sound) this.sound.play(sound);
      this.handleEvents(this.session.dispatch(cmd));
    }
    this.render();
  }

  private turnHelp(to: Extract<AppCommand, { type: 'HELP' }>['to']): void {
    const { width, height } = this.layout;
    this.sound.play(to === 'close' ? 'pause' : 'click');
    if (to === 'open') {
      this.handleEvents(this.session.dispatch({ type: 'PAUSE' })); // the clock must not run behind the help
      this.renderer.loadHelpArt(() => this.render());
      this.help.open();
    } else if (to === 'close') this.help.close();
    else if (to === 'contents') this.help.go(0);
    else if (to === 'next') this.help.turn(1, width, height);
    else if (to === 'prev') this.help.turn(-1, width, height);
    else this.help.go(to);
  }

  private showNotice(text: string): void {
    this.notice = text;
    clearTimeout(this.noticeTimer);
    this.noticeTimer = window.setTimeout(() => {
      this.notice = null;
      this.render();
    }, NOTICE_MS);
  }

  private onSecond(): void {
    if (this.matching) return; // the clock waits for the animation
    this.handleEvents(this.session.tick());
    this.render();
  }

  private handleEvents(events: GameEvent[]): void {
    for (const e of events) {
      const now = performance.now();
      switch (e.t) {
        case 'matched':
          this.startMatch(e, events.find((o): o is Reshuffled => o.t === 'reshuffled'));
          break;
        case 'missed':
          this.combo.reset();
          this.sound.play('miss');
          this.fx.refuse(now, e.x, e.y);
          this.fx.text(now, e.x, e.y, '-1초', '#ff8a80', 0.42);
          this.shake(2, 140);
          this.buzz(28);
          break;
        case 'hint':
          this.sound.play(e.shown ? 'hint' : 'cursor');
          break;
        case 'timeLow':
          this.sound.play('tick');
          break;
        case 'reshuffled':
          break; // shown when the pair lands
        case 'state':
          this.enter(e.state);
          break;
      }
    }
  }

  private enter(state: GameStateValue): void {
    const now = performance.now();
    if (state === GameStateType.PLAY) this.timer.start();
    else this.timer.stop();
    if (state === GameStateType.IDLE) {
      this.fx.clear();
      this.combo.reset();
      this.shownBoard = null;
    }
    if (state === GameStateType.END) {
      this.sound.play('win');
      this.fx.clear(); // the last pair's words would lie over the result
      this.fx.celebrate(now);
      this.buzz(60);
    }
    if (state === GameStateType.GAMEOVER) {
      this.sound.play('gameover');
      this.fx.clear();
      this.shake(8, 420);
      this.buzz(80);
    }
    this.saveGame();
  }

  /** 짝이 누른 칸으로 날아가 부딪힌다. 점수와 판은 이미 바뀌어 있고 여기서는 보여 주기만 한다. */
  private startMatch(m: Matched, reshuffled?: Reshuffled): void {
    this.matching = true;
    this.input.blocked = true;
    this.shownBoard = reshuffled?.before ?? null;
    this.fx.fly(performance.now(), m.x, m.y, m.blocks, () => this.land(m, reshuffled));
  }

  private land(m: Matched, reshuffled?: Reshuffled): void {
    const now = performance.now();
    const combo = this.combo.hit(now);
    const power = Math.min(3, Math.ceil(combo / 2) + (m.blocks.length > 2 ? 1 : 0));
    this.sound.play(power === 1 ? 'hit_1' : power === 2 ? 'hit_2' : 'hit_3');
    this.sound.play(COMBO_SOUNDS[Math.min(combo, COMBO_SOUNDS.length) - 1], 0.02);
    this.fx.impact(now, m.x, m.y, power);
    this.shake(1 + 1.6 * power, 120 + 50 * power, power === 3 ? 0.012 : 0);
    this.buzz(8 + 8 * power);

    this.fx.text(now, m.x, m.y, `+${m.scoreGain}`, '#ffffff', 0.46);
    if (combo > 1) this.fx.text(now, m.x, m.y - 0.75, `${combo} 콤보!`, '#ffd23c', Math.min(0.9, 0.5 + 0.06 * combo));
    if (m.timeGain > m.blocks.length) {
      this.sound.play('item_time', 0.12);
      this.fx.text(now, m.x, m.y + 0.6, `+${m.timeGain}초`, '#7fe7ff', 0.5, 90);
    }
    if (m.hintGain > 0) {
      this.sound.play('item_hint', 0.12);
      this.fx.text(now, m.x, m.y + 1.2, `힌트 +${m.hintGain}`, '#b6ff9a', 0.5, 160);
    }

    this.shownBoard = null;
    if (reshuffled) this.showNewBoard(now, reshuffled.nanhee);

    if (m.cleared) {
      window.setTimeout(() => {
        this.handleEvents(this.session.finish());
        this.release();
      }, CLEAR_PAUSE_MS);
    } else {
      this.release();
    }
  }

  private release(): void {
    this.matching = false;
    this.input.blocked = false; // may send the cell picked meanwhile
    this.render();
  }

  private showNewBoard(now: number, nanhee: boolean): void {
    const cells = this.tilesOnBoard();
    this.fx.popIn(now, cells);
    if (!nanhee) {
      this.sound.play('reshuffle', 0.12);
      this.fx.announce(now, '다시 섞기!', '#7fe7ff');
      return;
    }
    this.sound.play('nanhee', 0.12);
    this.fx.announce(now, '난희 등장!', '#e3a6ff');
    for (const c of cells) if (c.type === BoardProfile.NANHEE) this.fx.sparkle(now, c.x, c.y);
  }

  private tilesOnBoard(): Tile[] {
    return this.session.model.getBoard().getBoard()
      .flatMap((row, y) => row.map((type, x) => ({ x, y, type })))
      .filter(t => t.type !== 0);
  }

  private shake(amp: number, ms: number, punch = 0): void {
    if (!this.reducedMotion.matches) this.display.shake(amp, ms, punch);
  }

  private buzz(ms: number): void {
    if (!this.sound.muted) buzz(ms);
  }

  private render(): void {
    if (this.frameId !== null) return;
    this.frameId = requestAnimationFrame(() => {
      this.frameId = null;
      const now = performance.now();
      const moving = this.fx.update(now);
      const game = this.session.model;
      const { state, buttons } = this.view();
      this.renderer.render({
        board: this.shownBoard ?? game.getBoard().getBoard(),
        boardWidth: BoardProfile.boardWidth,
        boardHeight: BoardProfile.boardHeight,
        state,
        score: game.getScore(),
        highScore: game.getHighScore(),
        stage: game.getStage(),
        time: game.getTime(),
        maxTime: 60,
        hintCount: game.getHintCount(),
        hintBlocks: game.getBoard().getHintBlocks().map(({ x, y, type }) => ({ x, y, type })),
        muted: this.sound.muted,
        buttons,
        fx: this.fx,
        now,
        pressed: this.input.pressedRect,
        cursor: this.input.cursorRect,
        help: this.help.isOpen ? this.help : null,
        notice: this.notice,
      });
      if (moving) this.render();
    });
  }

  private async saveGame(): Promise<void> {
    try {
      await this.saves.save(this.session.toJSON());
    } catch (e) {
      console.error('Failed to save game:', e);
    }
  }
}
