// 조립: 진행(GameSession)에서 일어난 일을 화면, 소리, 저장, 시계에 전한다.
import { SecondTimer } from './app/SecondTimer';
import { buzz } from './app/haptics';
import { exitApp, inApp, legacyRecord, onAppBack } from './app/native';
import { isOn, splitBuzz, turn } from './app/prefs';
import { SoundManager, SoundName } from './audio/SoundManager';
import { CharacterScreen } from './character/CharacterScreen';
import { FaceArt } from './character/FaceArt';
import { Mood, Roster, firstRoster, pick, pickedOne, readRoster } from './character/roster';
import { CanvasDisplay, Display } from './display/Display';
import { Combo } from './fx/Combo';
import { Effects } from './fx/Effects';
import { BoardProfile, WALL } from './game/BoardProfile';
import { GameEvent, GameSession, Tile } from './game/GameSession';
import { GameStateType, GameStateValue } from './game/GameState';
import { Mahjong } from './game/Mahjong';
import { Records } from './game/Records';
import { Point } from './game/deal';
import { dailyLevel, dayKey } from './game/levels';
import { HelpBook, fontOf } from './help/HelpBook';
import { PolicyScreen } from './ui/PolicyScreen';
import { font } from './ui/paint';
import { AppCommand } from './input/Command';
import { InputRouter, InputView } from './input/InputRouter';
import { GamepadDevice } from './input/devices/gamepad';
import { KeyboardDevice } from './input/devices/keyboard';
import { PointerDevice } from './input/devices/pointer';
import { GameStorage } from './storage/GameStorage';
import { SaveKeeper } from './storage/SaveKeeper';
import { AssetGenerator } from './ui/AssetGenerator';
import { Layout, buttonsFor, computeLayout, exitButtons, settingButtons } from './ui/Layout';
import { Opening, surroundOf } from './ui/Opening';
import { Renderer } from './ui/Renderer';
import { StageScreen } from './ui/StageScreen';

type Matched = Extract<GameEvent, { t: 'matched' }>;
type Reshuffled = Extract<GameEvent, { t: 'reshuffled' }>;

const NOTICE_MS = 2200;
const COMBO_SOUNDS: SoundName[] = ['combo_1', 'combo_2', 'combo_3', 'combo_4', 'combo_5'];
/** 맞히거나 틀린 얼굴이 머무는 시간. */
const MOOD_MS = 1100;
/** 이만큼(초) 남으면 걱정스러운 얼굴이 된다. */
const WORRY_TIME = 5;
/** 마지막 짝이 터지는 것을 보여 준 뒤에 이긴 화면으로 간다. */
const CLEAR_PAUSE_MS = 480;
const COMMAND_SOUNDS: Partial<Record<AppCommand['type'], SoundName>> = {
  PLAY: 'start', PAUSE: 'pause', RESUME: 'click', NEW_GAME: 'click', TRY_AGAIN: 'click', STAGE: 'click', WIN_CONTINUE: 'click',
};

export class App {
  /** 스테이지를 차례로 깨는 게임. 저장하는 것은 이것뿐이다. */
  private main = new GameSession();
  /** 하고 있는 오늘의 퍼즐. 자정이 지나도 연 날의 퍼즐이다. 한 판이 1분이라 저장하지 않는다. */
  private daily: { day: string; session: GameSession } | null = null;
  private records = new Records();
  /** 기록을 읽지 못했으면 덮어쓰지 않는다. */
  private recordsReadable = false;
  /** 방금 이긴 판에서 전보다 별을 더 받았다. */
  private better = false;
  private stages = new StageScreen();
  private policy = new PolicyScreen((text, px, bold) => {
    this.display.ctx.font = font(px, bold ? 800 : 500);
    return this.display.ctx.measureText(text).width;
  });
  private storage = new GameStorage();
  private saves = new SaveKeeper(this.storage);
  private sound = new SoundManager();
  private timer = new SecondTimer(() => this.onSecond());
  private reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  private fx = new Effects(() => this.reducedMotion.matches);
  private combo = new Combo();
  /** 짝이 날아가는 동안 보여 줄 판. 그사이 다시 섞인 판이 미리 보이지 않게 한다. */
  private shownBoard: number[][] | null = null;
  /** 그때의 얼음. 짝이 부딪힐 때 깨진다. */
  private shownIce: Point[] | null = null;
  /** 짝의 연출이 끝나지 않아 시계가 기다린다. */
  private matching = false;
  private help = new HelpBook((text, px, bold) => {
    this.display.ctx.font = fontOf(px, bold);
    return this.display.ctx.measureText(text).width;
  });
  private roster: Roster = firstRoster();
  private characters = new CharacterScreen();
  private faces = new FaceArt(() => this.render());
  private mood: Mood | null = null;
  private moodTimer = 0;
  /** 앱을 닫을지 묻는 중이다. 웹에서는 묻지 않는다. */
  private asking = false;
  /** 하던 스테이지를 멈춰 둔 채 첫 화면에 와 있다. */
  private home = false;
  private configuring = false;
  /** 켤 때의 로고. 끝나면 null. */
  private opening: Opening | null = new Opening(isOn('logo'));
  /** 그림과 저장된 게임을 다 읽었다. */
  private ready = false;
  /** 하던 판에서 물었다. 계속하기를 고르면 바로 이어 한다. */
  private askedInPlay = false;
  private display: Display;
  private layout: Layout;
  private renderer: Renderer;
  private input: InputRouter;
  private frameId: number | null = null;
  private notice: string | null = null;
  private noticeTimer = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.display = new CanvasDisplay(canvas);
    this.layout = computeLayout(this.display.width, this.display.height, inApp());
    this.renderer = new Renderer(this.display, this.faces, () => this.render());
    this.renderer.setLayout(this.layout);
    this.input = new InputRouter(() => this.view(), (c) => this.handleCommand(c), () => this.render());
    this.input.listen(new PointerDevice(this.display), new KeyboardDevice(), new GamepadDevice());
    this.watchPage();
    onAppBack(() => this.goBack());
    splitBuzz(this.sound.muted);
    this.render();
    this.init();
  }

  /** 지금 화면에 있는 게임. */
  private get session(): GameSession { return this.daily?.session ?? this.main; }

  private watchPage(): void {
    window.addEventListener('resize', () => {
      this.display.resize();
      this.layout = computeLayout(this.display.width, this.display.height, inApp());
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
    await this.loadRoster();
    await this.loadRecords();
    const result = await this.saves.restore((data) => this.main.restore(data));
    const old = inApp() && result === 'none' ? legacyRecord(location.hash) : null;
    if (old) {
      this.main.adopt(old);
      this.saveGame();
    }
    if (result === 'unreadable' || result === 'unavailable') {
      console.error('Failed to load game:', result);
    }
    // 마지막 짝의 연출 중에 닫혔으면 별을 아직 적지 못했다
    if (this.session.state === GameStateType.END) this.recordWin();
    // 켜면 언제나 첫 화면이다. 하던 판은 거기서 이어 한다
    this.handleEvents(this.session.dispatch({ type: 'PAUSE' }));
    this.toFirst();
    this.ready = true;
    this.render();
  }

  /** 읽지 못했으면 이번에는 첫 사람으로 하고, 저장된 것은 건드리지 않는다. */
  private async loadRoster(): Promise<void> {
    try {
      this.roster = readRoster(await this.storage.get('characters'));
    } catch (e) {
      console.error('Failed to load characters:', e);
    }
    this.faces.ready(pickedOne(this.roster));
  }

  private async loadRecords(): Promise<void> {
    try {
      this.records = Records.from(await this.storage.get('records'));
      this.recordsReadable = true;
    } catch (e) {
      console.error('Failed to load records:', e);
    }
  }

  /** 이긴 판의 별을 적는다. 여러 번 불러도 같다. */
  private recordWin(): void {
    const stars = this.session.model.getStars();
    this.better = this.daily ? this.records.winDaily(this.daily.day, stars) : this.records.winStage(this.main.model.getStage(), stars);
    if (!this.better || !this.recordsReadable) return;
    this.storage.put('records', this.records.toJSON()).catch((e) => {
      console.error('Failed to save records:', e);
      this.showNotice('별을 저장하지 못했어요');
      this.render();
    });
  }

  /** 앱의 뒤로 가기: 열린 것부터 한 단계씩 닫고, 닫을 것이 없으면 묻는다. 묻는 중에 또 누르면 닫는다. */
  private goBack(): 'done' | 'exit' {
    if (this.opening) {
      this.handleCommand({ type: 'SKIP_LOGO' });
      return 'done';
    }
    if (this.asking) return 'exit';
    if (this.help.isOpen) this.handleCommand({ type: 'HELP', to: this.help.at.page === 0 ? 'close' : 'contents' });
    else if (this.characters.isOpen) this.handleCommand({ type: 'CHARACTER', to: 'close' });
    else if (this.stages.isOpen) this.handleCommand({ type: 'STAGES', to: 'close' });
    else if (this.policy.isOpen) this.handleCommand({ type: 'POLICY', to: 'close' });
    else if (this.configuring) this.handleCommand({ type: 'SETTINGS', to: 'close' });
    else if (this.session.state === GameStateType.PLAY) this.handleCommand({ type: 'PAUSE' });
    else if (this.daily) this.handleCommand({ type: 'HOME' });
    else this.handleCommand({ type: 'EXIT', to: 'ask' });
    return 'done';
  }

  private view(): InputView {
    // 로고가 있는 동안에는 어디를 눌러도 넘기기다. 저장된 게임을 읽기 전의 입력도 여기서 막힌다
    if (this.opening) {
      const skip: AppCommand = { type: 'SKIP_LOGO' };
      const { width: w, height: h } = this.layout;
      return { state: GameStateType.NONE, layout: this.layout, buttons: [{ id: 'logo', x: 0, y: 0, w, h, command: skip }], back: skip };
    }
    return this.screen();
  }

  /** 로고를 걷어 낸 화면. */
  private screen(): InputView {
    const { width, height } = this.layout;
    if (this.asking) return { state: GameStateType.NONE, layout: this.layout, buttons: exitButtons(this.layout, !this.atFirst), back: { type: 'EXIT', to: 'stay' } };
    if (this.characters.isOpen) {
      return { state: GameStateType.NONE, layout: this.layout, buttons: this.characters.buttons(width, height), back: { type: 'CHARACTER', to: 'close' } };
    }
    if (this.help.isOpen) {
      return { state: GameStateType.NONE, layout: this.layout, buttons: this.help.buttons(width, height), back: { type: 'HELP', to: 'close' } };
    }
    if (this.stages.isOpen) {
      return { state: GameStateType.NONE, layout: this.layout, buttons: this.stages.buttons(width, height, this.highStage), back: { type: 'STAGES', to: 'close' } };
    }
    if (this.policy.isOpen) {
      return { state: GameStateType.NONE, layout: this.layout, buttons: this.policy.buttons(width, height), back: { type: 'POLICY', to: 'close' } };
    }
    if (this.configuring) {
      return { state: GameStateType.NONE, layout: this.layout, buttons: settingButtons(this.layout, { sound: !this.sound.muted, buzz: isOn('buzz'), logo: isOn('logo') }), back: { type: 'SETTINGS', to: 'close' } };
    }
    const state = this.going ? GameStateType.IDLE : this.session.state;
    return { state, layout: this.layout, buttons: buttonsFor(state, this.layout, this.daily !== null, this.going) };
  }

  /** 멈춰 둔 판이 있는 첫 화면. */
  private get going(): boolean { return this.home && !this.daily && this.session.state === GameStateType.PAUSE; }
  private get atFirst(): boolean { return this.going || (!this.daily && this.session.state === GameStateType.IDLE); }

  private get highStage(): number { return this.main.model.getGameInfo().getHighStage(); }

  private handleCommand(cmd: AppCommand): void {
    if (cmd.type === 'CURSOR_MOVED') {
      this.sound.play('cursor');
    } else if (cmd.type === 'MUTE_TOGGLE') {
      this.sound.toggleMute();
    } else if (cmd.type === 'HELP') {
      this.turnHelp(cmd.to);
    } else if (cmd.type === 'NOTICE') {
      this.showNotice(cmd.text);
    } else if (cmd.type === 'CHARACTER') {
      this.changeCharacter(cmd);
    } else if (cmd.type === 'STAGES') {
      this.turnStages(cmd.to);
    } else if (cmd.type === 'DAILY') {
      this.openDaily();
    } else if (cmd.type === 'HOME') {
      this.goHome();
    } else if (cmd.type === 'SETTINGS') {
      this.sound.play(cmd.to === 'close' ? 'pause' : 'click');
      this.configuring = cmd.to === 'open';
    } else if (cmd.type === 'POLICY') {
      this.turnPolicy(cmd.to);
    } else if (cmd.type === 'TOGGLE') {
      this.sound.play('click');
      turn(cmd.what, !isOn(cmd.what));
      if (cmd.what === 'buzz') this.buzz(40); // 켰으면 떨어서 알린다
    } else if (cmd.type === 'EXIT') {
      this.answerExit(cmd.to);
    } else if (cmd.type === 'SKIP_LOGO') {
      this.opening?.skip(performance.now());
    } else {
      const sound = COMMAND_SOUNDS[cmd.type];
      if (sound) this.sound.play(sound);
      if (cmd.type === 'STAGE') this.stages.close();
      this.handleEvents(this.session.dispatch(cmd));
    }
    this.render();
  }

  /** 문 단추는 게임 중에도 눌린다: 묻는 동안 시계를 멈춘다. */
  private answerExit(to: Extract<AppCommand, { type: 'EXIT' }>['to']): void {
    if (to === 'leave') {
      exitApp();
      return;
    }
    this.sound.play(to === 'ask' ? 'pause' : 'click');
    this.asking = to === 'ask';
    if (to === 'ask') {
      this.askedInPlay = this.session.state === GameStateType.PLAY;
      this.handleEvents(this.session.dispatch({ type: 'PAUSE' }));
    } else if (this.askedInPlay) this.handleEvents(this.session.dispatch({ type: 'RESUME' }));
  }

  private turnStages(to: Extract<AppCommand, { type: 'STAGES' }>['to']): void {
    this.sound.play(to === 'close' ? 'pause' : 'click');
    if (to === 'open') this.stages.open(this.highStage);
    else if (to === 'close') this.stages.close();
    else this.stages.turn(to === 'next' ? 1 : -1, this.highStage);
  }

  private turnPolicy(to: Extract<AppCommand, { type: 'POLICY' }>['to']): void {
    this.sound.play(to === 'close' ? 'pause' : 'click');
    if (to === 'open') this.policy.open();
    else if (to === 'close') this.policy.close();
    else this.policy.turn(to === 'next' ? 1 : -1, this.layout.width, this.layout.height);
  }

  /** 하던 스테이지는 main 에 그대로 있다. */
  private openDaily(): void {
    this.sound.play('click');
    const day = dayKey(new Date());
    this.daily = { day, session: new GameSession(() => new Mahjong(undefined, undefined, undefined, undefined, undefined, () => dailyLevel(day))) };
    this.enter(this.session.state);
  }

  private goHome(): void {
    this.sound.play('pause');
    this.asking = this.askedInPlay = false;
    this.toFirst();
  }

  /** 멈춘 판은 그대로 두고, 이긴 판은 다음 스테이지로, 진 판은 그 스테이지의 처음으로 돌려놓는다. */
  private toFirst(): void {
    if (this.daily) {
      this.daily = null;
      this.enter(this.session.state);
    } else if (this.session.state === GameStateType.END) this.handleEvents(this.session.dispatch({ type: 'WIN_CONTINUE' }));
    else if (this.session.state === GameStateType.GAMEOVER) this.handleEvents(this.session.dispatch({ type: 'TRY_AGAIN' }));
    this.home = true;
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

  private changeCharacter(cmd: Extract<AppCommand, { type: 'CHARACTER' }>): void {
    this.sound.play(cmd.to === 'close' ? 'pause' : 'click');
    if (cmd.to === 'pick') this.setRoster(pick(this.roster, cmd.id));
    else if (cmd.to === 'open') this.characters.open();
    else this.characters.close();
  }

  private setRoster(next: Roster): void {
    if (next === this.roster) return;
    this.roster = next;
    this.faces.ready(pickedOne(next));
    this.storage.put('characters', next).catch((e) => {
      console.error('Failed to save characters:', e);
      this.showNotice('캐릭터를 저장하지 못했어요');
      this.render();
    });
  }

  private feel(mood: Mood): void {
    this.mood = mood;
    clearTimeout(this.moodTimer);
    this.moodTimer = window.setTimeout(() => {
      this.mood = null;
      this.render();
    }, MOOD_MS);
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
          this.feel('sad');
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
    this.home = false;
    if (state === GameStateType.PLAY) this.timer.start();
    else this.timer.stop();
    if (state === GameStateType.IDLE) {
      this.fx.clear();
      this.combo.reset();
      this.shownBoard = this.shownIce = null;
    }
    if (state === GameStateType.END) {
      this.recordWin();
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
    this.shownIce = m.ice;
    this.fx.fly(performance.now(), m.x, m.y, m.blocks, () => this.land(m, reshuffled));
  }

  private land(m: Matched, reshuffled?: Reshuffled): void {
    const now = performance.now();
    const combo = this.combo.hit(now);
    this.feel('happy');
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

    this.shownBoard = this.shownIce = null;
    if (m.melted.length > 0) {
      this.sound.play('ice', 0.05);
      this.fx.crack(now, m.melted);
    }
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
      .filter(t => t.type !== 0 && t.type !== WALL);
  }

  private shake(amp: number, ms: number, punch = 0): void {
    if (!this.reducedMotion.matches) this.display.shake(amp, ms, punch);
  }

  private buzz(ms: number): void {
    if (isOn('buzz')) buzz(ms);
  }

  private render(): void {
    if (this.frameId !== null) return;
    this.frameId = requestAnimationFrame(() => {
      this.frameId = null;
      const now = performance.now();
      const opening = this.opening?.look(now, this.renderer.logoSettled, this.ready) ?? null;
      if (!opening) this.opening = null;
      this.display.surround(surroundOf(opening));
      const moving = this.fx.update(now);
      const game = this.session.model;
      const { state, buttons } = this.screen();
      this.renderer.render({
        board: this.shownBoard ?? game.getBoard().getBoard(),
        boardWidth: BoardProfile.boardWidth,
        boardHeight: BoardProfile.boardHeight,
        state,
        score: game.getScore(),
        highScore: game.getHighScore(),
        stage: game.getStage(),
        time: game.getTime(),
        maxTime: game.getMaxTime(),
        ice: this.shownIce ?? game.getBoard().getIce(),
        stars: game.getStars(),
        better: this.better,
        highStage: this.highStage,
        records: this.records,
        stages: this.stages.isOpen ? this.stages : null,
        daily: this.daily?.day ?? null,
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
        roster: this.roster,
        mood: this.mood ?? (game.getTime() <= WORRY_TIME ? 'sad' : 'normal'),
        characters: this.characters.isOpen ? this.characters : null,
        asking: this.asking,
        settings: this.configuring,
        policy: this.policy.isOpen ? this.policy : null,
        going: this.going,
        opening,
      });
      if (moving || opening) this.render();
    });
  }

  private async saveGame(): Promise<void> {
    try {
      await this.saves.save(this.main.toJSON());
    } catch (e) {
      console.error('Failed to save game:', e);
    }
  }
}
