// 조립: 진행(GameSession)에서 일어난 일을 화면, 소리, 저장, 시계에 전한다.
import { MatchAnimation } from './app/MatchAnimation';
import { SecondTimer } from './app/SecondTimer';
import { SoundManager, SoundName } from './audio/SoundManager';
import { CanvasDisplay, Display } from './display/Display';
import { BoardProfile } from './game/BoardProfile';
import { GameEvent, GameSession } from './game/GameSession';
import { GameStateType } from './game/GameState';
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

const NOTICE_MS = 2200;
const COMMAND_SOUNDS: Partial<Record<AppCommand['type'], SoundName>> = {
  PLAY: 'start', PAUSE: 'pause', RESUME: 'click', NEW_GAME: 'click', TRY_AGAIN: 'click', CHALLENGE: 'click', WIN_CONTINUE: 'click',
};

export class App {
  private session = new GameSession();
  private saves = new SaveKeeper(new GameStorage());
  private sound = new SoundManager();
  private timer = new SecondTimer(() => this.onSecond());
  private matchAnimation = new MatchAnimation();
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
    const { state, canChallenge } = this.session;
    return { state, layout: this.layout, buttons: buttonsFor(state, this.layout, canChallenge) };
  }

  private handleCommand(cmd: AppCommand): void {
    if (cmd.type === 'MUTE_TOGGLE') {
      this.sound.toggleMute();
    } else if (cmd.type === 'NOTICE') {
      this.showNotice(cmd.text);
    } else {
      const sound = COMMAND_SOUNDS[cmd.type];
      if (sound) this.sound.play(sound);
      this.handleEvents(this.session.dispatch(cmd));
    }
    this.render();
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
    if (this.matchAnimation.running) return; // the clock waits for the animation
    this.handleEvents(this.session.tick());
    this.render();
  }

  private handleEvents(events: GameEvent[]): void {
    for (const e of events) {
      switch (e.t) {
        case 'matched':
          this.sound.play('hit_2');
          this.sound.play('combo_1', 0.03);
          if (e.timeGain > e.blocks.length) this.sound.play('item_time', 0.12);
          if (e.hintGain > 0) this.sound.play('item_hint', 0.12);
          this.input.blocked = true;
          this.matchAnimation.start(e.x, e.y, e.blocks, () => this.render(), () => {
            this.input.blocked = false;
            this.handleEvents(this.session.finish());
            this.render();
          });
          break;
        case 'missed':
          this.sound.play('miss');
          break;
        case 'hint':
          this.sound.play('hint');
          break;
        case 'timeLow':
          this.sound.play('tick');
          break;
        case 'reshuffled':
          this.sound.play(e.nanhee ? 'nanhee' : 'reshuffle', 0.2);
          break;
        case 'state':
          if (e.state === GameStateType.PLAY) this.timer.start();
          else this.timer.stop();
          if (e.state === GameStateType.END) this.sound.play('win');
          if (e.state === GameStateType.GAMEOVER) this.sound.play('gameover');
          this.saveGame();
          break;
      }
    }
  }

  private render(): void {
    if (this.frameId !== null) return;
    this.frameId = requestAnimationFrame(() => {
      this.frameId = null;
      const game = this.session.model;
      const { state, buttons } = this.view();
      this.renderer.render({
        board: game.getBoard().getBoard(),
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
        matchAnimation: this.matchAnimation.data,
        muted: this.sound.muted,
        buttons,
        cursor: this.input.cursorRect,
        notice: this.notice,
      });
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
