(function() {
"use strict";

const __modules = {};
const __exports = {};

function __require(name) {
  if (__exports[name]) return __exports[name];
  __exports[name] = {};
  __modules[name](__exports[name]);
  return __exports[name];
}

// --- main.js ---
__modules['main'] = function(exports) {
var App = __require('App').App;
window.addEventListener('DOMContentLoaded', () => {
    const canvas = document.getElementById('gameCanvas');
    if (!canvas) {
        console.error('Canvas element not found');
        return;
    }
    new App(canvas);
});
//# sourceMappingURL=main.js.map
};

// --- App.js ---
__modules['App'] = function(exports) {
// 조립: 진행(GameSession)에서 일어난 일을 화면, 소리, 저장, 시계에 전한다.
var SecondTimer = __require('app/SecondTimer').SecondTimer;
var buzz = __require('app/haptics').buzz;
var exitApp = __require('app/native').exitApp;
var inApp = __require('app/native').inApp;
var legacyRecord = __require('app/native').legacyRecord;
var onAppBack = __require('app/native').onAppBack;
var SoundManager = __require('audio/SoundManager').SoundManager;
var AddBox = __require('character/AddBox').AddBox;
var CharacterScreen = __require('character/CharacterScreen').CharacterScreen;
var FaceArt = __require('character/FaceArt').FaceArt;
var add = __require('character/roster').add;
var firstRoster = __require('character/roster').firstRoster;
var pick = __require('character/roster').pick;
var pickedOne = __require('character/roster').pickedOne;
var readRoster = __require('character/roster').readRoster;
var remove = __require('character/roster').remove;
var CanvasDisplay = __require('display/Display').CanvasDisplay;
var Combo = __require('fx/Combo').Combo;
var Effects = __require('fx/Effects').Effects;
var BoardProfile = __require('game/BoardProfile').BoardProfile;
var GameSession = __require('game/GameSession').GameSession;
var GameStateType = __require('game/GameState').GameStateType;
var HelpBook = __require('help/HelpBook').HelpBook;
var fontOf = __require('help/HelpBook').fontOf;
var InputRouter = __require('input/InputRouter').InputRouter;
var GamepadDevice = __require('input/devices/gamepad').GamepadDevice;
var KeyboardDevice = __require('input/devices/keyboard').KeyboardDevice;
var PointerDevice = __require('input/devices/pointer').PointerDevice;
var GameStorage = __require('storage/GameStorage').GameStorage;
var SaveKeeper = __require('storage/SaveKeeper').SaveKeeper;
var AssetGenerator = __require('ui/AssetGenerator').AssetGenerator;
var buttonsFor = __require('ui/Layout').buttonsFor;
var computeLayout = __require('ui/Layout').computeLayout;
var exitButtons = __require('ui/Layout').exitButtons;
var Renderer = __require('ui/Renderer').Renderer;
const NOTICE_MS = 2200;
const COMBO_SOUNDS = ['combo_1', 'combo_2', 'combo_3', 'combo_4', 'combo_5'];
/** 맞히거나 틀린 얼굴이 머무는 시간. */
const MOOD_MS = 1100;
/** 이만큼(초) 남으면 걱정스러운 얼굴이 된다. */
const WORRY_TIME = 5;
/** 마지막 짝이 터지는 것을 보여 준 뒤에 이긴 화면으로 간다. */
const CLEAR_PAUSE_MS = 480;
const COMMAND_SOUNDS = {
    PLAY: 'start', PAUSE: 'pause', RESUME: 'click', NEW_GAME: 'click', TRY_AGAIN: 'click', CHALLENGE: 'click', WIN_CONTINUE: 'click',
};
class App {
    constructor(canvas) {
        this.session = new GameSession();
        this.storage = new GameStorage();
        this.saves = new SaveKeeper(this.storage);
        this.sound = new SoundManager();
        this.timer = new SecondTimer(() => this.onSecond());
        this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
        this.fx = new Effects(() => this.reducedMotion.matches);
        this.combo = new Combo();
        /** 짝이 날아가는 동안 보여 줄 판. 그사이 다시 섞인 판이 미리 보이지 않게 한다. */
        this.shownBoard = null;
        /** 짝의 연출이 끝나지 않아 시계가 기다린다. */
        this.matching = false;
        this.help = new HelpBook((text, px, bold) => {
            this.display.ctx.font = fontOf(px, bold);
            return this.display.ctx.measureText(text).width;
        });
        this.roster = firstRoster();
        this.characters = new CharacterScreen();
        this.addBox = new AddBox();
        this.faces = new FaceArt(() => this.render());
        this.mood = null;
        this.moodTimer = 0;
        /** 앱을 닫을지 묻는 중이다. 웹에서는 묻지 않는다. */
        this.asking = false;
        this.frameId = null;
        this.notice = null;
        this.noticeTimer = 0;
        this.display = new CanvasDisplay(canvas);
        this.layout = computeLayout(this.display.width, this.display.height);
        this.renderer = new Renderer(this.display, this.faces, () => this.render());
        this.input = new InputRouter(() => this.view(), (c) => this.handleCommand(c), () => this.render());
        this.input.blocked = true; // until the saved game is restored
        this.input.listen(new PointerDevice(this.display), new KeyboardDevice(), new GamepadDevice());
        this.watchPage();
        onAppBack(() => this.goBack());
        this.init();
    }
    watchPage() {
        window.addEventListener('resize', () => {
            this.display.resize();
            this.layout = computeLayout(this.display.width, this.display.height);
            this.renderer.setLayout(this.layout);
            this.render();
        });
        document.addEventListener('visibilitychange', () => {
            if (!document.hidden)
                return;
            this.handleEvents(this.session.dispatch({ type: 'PAUSE' }));
            this.saveGame();
            this.render();
        });
        // pagehide is more reliable on mobile, beforeunload is the desktop fallback
        window.addEventListener('pagehide', () => this.saveGame());
        window.addEventListener('beforeunload', () => this.saveGame());
    }
    async init() {
        this.sound.load();
        try {
            const assets = new AssetGenerator(50);
            await assets.loadImages();
            this.renderer.setAssets(assets);
        }
        catch {
            // Keep the default renderer with fallback assets
        }
        await this.loadRoster();
        const result = await this.saves.restore((data) => this.session.restore(data));
        const old = inApp() && result === 'none' ? legacyRecord(location.hash) : null;
        if (old) {
            this.session.adopt(old);
            this.saveGame();
        }
        if (result === 'unreadable' || result === 'unavailable') {
            console.error('Failed to load game:', result);
        }
        if (this.session.state === GameStateType.PLAY)
            this.timer.start();
        this.input.blocked = false;
        this.render();
    }
    /** 읽지 못했으면 이번에는 첫 사람으로 하고, 저장된 것은 건드리지 않는다. */
    async loadRoster() {
        try {
            this.roster = readRoster(await this.storage.get('characters'));
        }
        catch (e) {
            console.error('Failed to load characters:', e);
        }
        this.faces.ready(pickedOne(this.roster));
    }
    /** 앱의 뒤로 가기: 열린 것부터 한 단계씩 닫고, 닫을 것이 없으면 묻는다. 묻는 중에 또 누르면 닫는다. */
    goBack() {
        if (this.addBox.cancel())
            return 'done';
        if (this.asking)
            return 'exit';
        if (this.help.isOpen)
            this.handleCommand({ type: 'HELP', to: this.help.at.page === 0 ? 'close' : 'contents' });
        else if (this.characters.isOpen)
            this.handleCommand({ type: 'CHARACTER', to: 'close' });
        else if (this.session.state === GameStateType.PLAY)
            this.handleCommand({ type: 'PAUSE' });
        else {
            this.asking = true;
            this.render();
        }
        return 'done';
    }
    view() {
        const { width, height } = this.layout;
        if (this.asking)
            return { state: GameStateType.NONE, layout: this.layout, buttons: exitButtons(this.layout), back: { type: 'EXIT', to: 'stay' } };
        if (this.characters.isOpen) {
            return { state: GameStateType.NONE, layout: this.layout, buttons: this.characters.buttons(width, height, this.roster), back: { type: 'CHARACTER', to: 'close' } };
        }
        if (this.help.isOpen) {
            return { state: GameStateType.NONE, layout: this.layout, buttons: this.help.buttons(width, height), back: { type: 'HELP', to: 'close' } };
        }
        const { state, canChallenge } = this.session;
        return { state, layout: this.layout, buttons: buttonsFor(state, this.layout, canChallenge) };
    }
    handleCommand(cmd) {
        if (cmd.type === 'CURSOR_MOVED') {
            this.sound.play('cursor');
        }
        else if (cmd.type === 'MUTE_TOGGLE') {
            this.sound.toggleMute();
        }
        else if (cmd.type === 'HELP') {
            this.turnHelp(cmd.to);
        }
        else if (cmd.type === 'NOTICE') {
            this.showNotice(cmd.text);
        }
        else if (cmd.type === 'CHARACTER') {
            this.changeCharacter(cmd);
        }
        else if (cmd.type === 'EXIT') {
            if (cmd.to === 'leave')
                exitApp();
            else
                this.asking = false;
        }
        else {
            const sound = COMMAND_SOUNDS[cmd.type];
            if (sound)
                this.sound.play(sound);
            this.handleEvents(this.session.dispatch(cmd));
        }
        this.render();
    }
    turnHelp(to) {
        const { width, height } = this.layout;
        this.sound.play(to === 'close' ? 'pause' : 'click');
        if (to === 'open') {
            this.handleEvents(this.session.dispatch({ type: 'PAUSE' })); // the clock must not run behind the help
            this.renderer.loadHelpArt(() => this.render());
            this.help.open();
        }
        else if (to === 'close')
            this.help.close();
        else if (to === 'contents')
            this.help.go(0);
        else if (to === 'next')
            this.help.turn(1, width, height);
        else if (to === 'prev')
            this.help.turn(-1, width, height);
        else
            this.help.go(to);
    }
    changeCharacter(cmd) {
        const erase = cmd.to === 'remove' && this.characters.armed;
        this.sound.play(cmd.to === 'close' ? 'pause' : 'click');
        this.characters.armed = cmd.to === 'remove' && !erase;
        if (cmd.to === 'open')
            this.characters.open();
        else if (cmd.to === 'close')
            this.characters.close();
        else if (cmd.to === 'pick')
            this.setRoster(pick(this.roster, cmd.id));
        else if (erase)
            this.setRoster(remove(this.roster, this.roster.picked));
        else if (cmd.to === 'add') {
            this.input.blocked = true; // the keys belong to the box now
            this.addBox.open((made) => {
                this.input.blocked = false;
                if (made)
                    this.setRoster(add(this.roster, made.name, made.picture));
                this.render();
            });
        }
    }
    setRoster(next) {
        if (next === this.roster)
            return;
        this.roster = next;
        this.faces.ready(pickedOne(next));
        this.storage.put('characters', next).catch((e) => {
            console.error('Failed to save characters:', e);
            this.showNotice('캐릭터를 저장하지 못했어요');
            this.render();
        });
    }
    feel(mood) {
        this.mood = mood;
        clearTimeout(this.moodTimer);
        this.moodTimer = window.setTimeout(() => {
            this.mood = null;
            this.render();
        }, MOOD_MS);
    }
    showNotice(text) {
        this.notice = text;
        clearTimeout(this.noticeTimer);
        this.noticeTimer = window.setTimeout(() => {
            this.notice = null;
            this.render();
        }, NOTICE_MS);
    }
    onSecond() {
        if (this.matching)
            return; // the clock waits for the animation
        this.handleEvents(this.session.tick());
        this.render();
    }
    handleEvents(events) {
        for (const e of events) {
            const now = performance.now();
            switch (e.t) {
                case 'matched':
                    this.startMatch(e, events.find((o) => o.t === 'reshuffled'));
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
    enter(state) {
        const now = performance.now();
        if (state === GameStateType.PLAY)
            this.timer.start();
        else
            this.timer.stop();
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
    startMatch(m, reshuffled) {
        this.matching = true;
        this.input.blocked = true;
        this.shownBoard = reshuffled?.before ?? null;
        this.fx.fly(performance.now(), m.x, m.y, m.blocks, () => this.land(m, reshuffled));
    }
    land(m, reshuffled) {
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
        if (combo > 1)
            this.fx.text(now, m.x, m.y - 0.75, `${combo} 콤보!`, '#ffd23c', Math.min(0.9, 0.5 + 0.06 * combo));
        if (m.timeGain > m.blocks.length) {
            this.sound.play('item_time', 0.12);
            this.fx.text(now, m.x, m.y + 0.6, `+${m.timeGain}초`, '#7fe7ff', 0.5, 90);
        }
        if (m.hintGain > 0) {
            this.sound.play('item_hint', 0.12);
            this.fx.text(now, m.x, m.y + 1.2, `힌트 +${m.hintGain}`, '#b6ff9a', 0.5, 160);
        }
        this.shownBoard = null;
        if (reshuffled)
            this.showNewBoard(now, reshuffled.nanhee);
        if (m.cleared) {
            window.setTimeout(() => {
                this.handleEvents(this.session.finish());
                this.release();
            }, CLEAR_PAUSE_MS);
        }
        else {
            this.release();
        }
    }
    release() {
        this.matching = false;
        this.input.blocked = false; // may send the cell picked meanwhile
        this.render();
    }
    showNewBoard(now, nanhee) {
        const cells = this.tilesOnBoard();
        this.fx.popIn(now, cells);
        if (!nanhee) {
            this.sound.play('reshuffle', 0.12);
            this.fx.announce(now, '다시 섞기!', '#7fe7ff');
            return;
        }
        this.sound.play('nanhee', 0.12);
        this.fx.announce(now, '난희 등장!', '#e3a6ff');
        for (const c of cells)
            if (c.type === BoardProfile.NANHEE)
                this.fx.sparkle(now, c.x, c.y);
    }
    tilesOnBoard() {
        return this.session.model.getBoard().getBoard()
            .flatMap((row, y) => row.map((type, x) => ({ x, y, type })))
            .filter(t => t.type !== 0);
    }
    shake(amp, ms, punch = 0) {
        if (!this.reducedMotion.matches)
            this.display.shake(amp, ms, punch);
    }
    buzz(ms) {
        if (!this.sound.muted)
            buzz(ms);
    }
    render() {
        if (this.frameId !== null)
            return;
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
                roster: this.roster,
                mood: this.mood ?? (game.getTime() <= WORRY_TIME ? 'sad' : 'normal'),
                characters: this.characters.isOpen ? this.characters : null,
                asking: this.asking,
            });
            if (moving)
                this.render();
        });
    }
    async saveGame() {
        try {
            await this.saves.save(this.session.toJSON());
        }
        catch (e) {
            console.error('Failed to save game:', e);
        }
    }
}
//# sourceMappingURL=App.js.map
  try { exports.NOTICE_MS = NOTICE_MS; } catch(e) {}
  try { exports.COMBO_SOUNDS = COMBO_SOUNDS; } catch(e) {}
  try { exports.MOOD_MS = MOOD_MS; } catch(e) {}
  try { exports.WORRY_TIME = WORRY_TIME; } catch(e) {}
  try { exports.CLEAR_PAUSE_MS = CLEAR_PAUSE_MS; } catch(e) {}
  try { exports.COMMAND_SOUNDS = COMMAND_SOUNDS; } catch(e) {}
  try { exports.App = App; } catch(e) {}
};

// --- app/SecondTimer.js ---
__modules['app/SecondTimer'] = function(exports) {
/** 1초마다 부른다. */
class SecondTimer {
    constructor(onSecond) {
        this.onSecond = onSecond;
        this.id = null;
    }
    start() {
        this.stop();
        this.id = window.setInterval(this.onSecond, 1000);
    }
    stop() {
        if (this.id === null)
            return;
        clearInterval(this.id);
        this.id = null;
    }
}
//# sourceMappingURL=SecondTimer.js.map
  try { exports.SecondTimer = SecondTimer; } catch(e) {}
};

// --- app/haptics.js ---
__modules['app/haptics'] = function(exports) {
/** 진동. 조이패드가 이어져 있으면 패드를, 아니면 전화기를 떤다. 지원하지 않으면 아무 일도 없다. */
function buzz(ms) {
    try {
        const pads = navigator.getGamepads ? [...navigator.getGamepads()].filter(p => p?.connected) : [];
        if (pads.length > 0) {
            const strong = Math.min(1, ms / 60);
            for (const p of pads)
                p?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms * 2, strongMagnitude: strong, weakMagnitude: strong })?.catch(() => undefined);
        }
        else {
            navigator.vibrate?.(ms);
        }
    }
    catch {
        // not allowed here
    }
}
//# sourceMappingURL=haptics.js.map
  try { exports.buzz = buzz; } catch(e) {}
};

// --- app/native.js ---
__modules['app/native'] = function(exports) {
const inApp = () => globalThis.ImageMatchApp !== undefined;
const exitApp = () => globalThis.ImageMatchApp?.postMessage('exit');
const onAppBack = (handle) => { globalThis.imagematchBack = handle; };
/** 옛 앱의 기록. 없거나 이상하면 null. */
function legacyRecord(hash) {
    const m = /^#legacy=(\d{1,9}(?:,\d{1,9}){1,4})$/.exec(hash);
    if (!m)
        return null;
    const n = m[1].split(',').map(Number);
    if (n.length !== 2 && n.length !== 5)
        return null;
    const [highScore, highStage, stage, score, hint] = n;
    return n.length === 5 ? { highScore, highStage, going: { stage, score, hint } } : { highScore, highStage };
}
//# sourceMappingURL=native.js.map
  try { exports.inApp = inApp; } catch(e) {}
  try { exports.exitApp = exitApp; } catch(e) {}
  try { exports.onAppBack = onAppBack; } catch(e) {}
  try { exports.legacyRecord = legacyRecord; } catch(e) {}
};

// --- audio/SoundManager.js ---
__modules['audio/SoundManager'] = function(exports) {
// 효과음. gamemaker 로 만든 WAV(assets/sounds)를 쓰고, 아직 못 읽었거나 없으면 짧은 합성음으로 대신한다.
var assetUrl = __require('assetUrl').assetUrl;
const SOUNDS = {
    cursor: { volume: 0.18, fallback: [{ freq: 1000, duration: 0.03, volume: 0.04 }] },
    click: { volume: 0.5, fallback: [{ freq: 800, duration: 0.04, volume: 0.08 }] },
    start: { volume: 0.5, fallback: [{ freq: 784, duration: 0.1 }, { freq: 1047, duration: 0.2, delay: 0.09 }] },
    pause: { volume: 0.4, fallback: [{ freq: 494, duration: 0.05 }, { freq: 330, duration: 0.1, delay: 0.05 }] },
    hit_1: { volume: 0.55, fallback: [{ freq: 160, duration: 0.08, type: 'triangle' }] },
    hit_2: { volume: 0.55, fallback: [{ freq: 150, duration: 0.1, type: 'triangle' }] },
    hit_3: { volume: 0.55, fallback: [{ freq: 130, duration: 0.14, type: 'triangle', volume: 0.2 }] },
    combo_1: { volume: 0.5, fallback: [{ freq: 1047, duration: 0.2 }] },
    combo_2: { volume: 0.5, fallback: [{ freq: 1175, duration: 0.2 }] },
    combo_3: { volume: 0.5, fallback: [{ freq: 1319, duration: 0.2 }] },
    combo_4: { volume: 0.5, fallback: [{ freq: 1568, duration: 0.2 }] },
    combo_5: { volume: 0.55, fallback: [{ freq: 1760, duration: 0.25 }] },
    miss: { volume: 0.25, fallback: [{ freq: 180, duration: 0.15, type: 'triangle', volume: 0.12 }] },
    hint: {
        volume: 0.45,
        fallback: [
            { freq: 1200, duration: 0.08, volume: 0.08 }, { freq: 1600, duration: 0.08, volume: 0.06, delay: 0.06 },
            { freq: 2000, duration: 0.1, volume: 0.04, delay: 0.12 },
        ],
    },
    item_time: { volume: 0.4, fallback: [{ freq: 660, duration: 0.1 }, { freq: 1320, duration: 0.2, delay: 0.1 }] },
    item_hint: { volume: 0.45, fallback: [{ freq: 1568, duration: 0.1 }, { freq: 2350, duration: 0.2, delay: 0.1 }] },
    reshuffle: { volume: 0.5, fallback: [{ freq: 300, duration: 0.1 }, { freq: 500, duration: 0.1, delay: 0.08 }] },
    nanhee: { volume: 0.6, fallback: [{ freq: 659, duration: 0.2 }, { freq: 1319, duration: 0.4, delay: 0.2 }] },
    tick: { volume: 0.5, fallback: [{ freq: 880, duration: 0.08, type: 'square', volume: 0.06 }] },
    win: {
        volume: 0.55,
        fallback: [
            { freq: 523, duration: 0.15 }, { freq: 659, duration: 0.15, delay: 0.12 },
            { freq: 784, duration: 0.15, delay: 0.24 }, { freq: 1047, duration: 0.3, volume: 0.18, delay: 0.36 },
        ],
    },
    gameover: {
        volume: 0.55,
        fallback: [
            { freq: 440, duration: 0.25, volume: 0.12 }, { freq: 370, duration: 0.25, volume: 0.12, delay: 0.2 },
            { freq: 330, duration: 0.25, volume: 0.12, delay: 0.4 }, { freq: 262, duration: 0.5, type: 'triangle', volume: 0.1, delay: 0.6 },
        ],
    },
};
const SOUND_NAMES = Object.keys(SOUNDS);
/** 같은 소리는 이 안에 다시 나지 않는다(초). */
const REPEAT_GUARD = 0.04;
const MUTE_KEY = 'imagematch_muted';
class SoundManager {
    constructor() {
        this.ctx = null;
        this._muted = localStorage.getItem(MUTE_KEY) === 'true';
        this.buffers = new Map();
        this.lastAt = new Map();
    }
    get muted() { return this._muted; }
    toggleMute() {
        this._muted = !this._muted;
        localStorage.setItem(MUTE_KEY, String(this._muted));
    }
    /** 소리 파일을 읽어 둔다. 못 읽은 것은 합성음이 대신하므로 기다리지 않아도 된다. */
    async load(base = 'assets/sounds/') {
        if (typeof OfflineAudioContext === 'undefined')
            return;
        // Decoding here does not need the user gesture a real AudioContext waits for
        const decoder = new OfflineAudioContext(1, 1, 44100);
        await Promise.all(SOUND_NAMES.map(async (name) => {
            try {
                const res = await fetch(assetUrl(`${base}${name}.wav`));
                if (res.ok)
                    this.buffers.set(name, await decoder.decodeAudioData(await res.arrayBuffer()));
            }
            catch {
                // file:// or offline: keep the tones
            }
        }));
    }
    play(name, delay = 0) {
        const ctx = this.getCtx();
        if (!ctx)
            return;
        const at = ctx.currentTime + delay;
        if (at - (this.lastAt.get(name) ?? -1) < REPEAT_GUARD)
            return;
        this.lastAt.set(name, at);
        const sound = SOUNDS[name];
        const buffer = this.buffers.get(name);
        if (!buffer) {
            for (const tone of sound.fallback)
                this.playTone(ctx, tone, at);
            return;
        }
        const source = ctx.createBufferSource();
        const gain = ctx.createGain();
        source.buffer = buffer;
        gain.gain.value = sound.volume;
        source.connect(gain);
        gain.connect(ctx.destination);
        source.start(at);
    }
    getCtx() {
        if (this._muted)
            return null;
        if (!this.ctx) {
            try {
                this.ctx = new (window.AudioContext || window.webkitAudioContext)();
            }
            catch {
                return null;
            }
        }
        if (this.ctx.state === 'suspended')
            this.ctx.resume();
        return this.ctx;
    }
    playTone(ctx, t, at) {
        const start = at + (t.delay ?? 0);
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = t.type ?? 'sine';
        osc.frequency.value = t.freq;
        gain.gain.setValueAtTime(t.volume ?? 0.15, start);
        gain.gain.exponentialRampToValueAtTime(0.001, start + t.duration);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + t.duration);
    }
}
//# sourceMappingURL=SoundManager.js.map
  try { exports.SOUNDS = SOUNDS; } catch(e) {}
  try { exports.SOUND_NAMES = SOUND_NAMES; } catch(e) {}
  try { exports.REPEAT_GUARD = REPEAT_GUARD; } catch(e) {}
  try { exports.MUTE_KEY = MUTE_KEY; } catch(e) {}
  try { exports.SoundManager = SoundManager; } catch(e) {}
};

// --- assetUrl.js ---
__modules['assetUrl'] = function(exports) {
// 그림과 소리의 주소. 한 파일 배포본(release.js)은 파일 내용을 data: 주소로 미리 넣어 둔다.
/** 넣어 둔 것이 있으면 그것을, 없으면 path 를 그대로 돌려준다. */
function assetUrl(path) {
    return globalThis.__ASSETS__?.[path] ?? path;
}
//# sourceMappingURL=assetUrl.js.map
  try { exports.assetUrl = assetUrl; } catch(e) {}
};

// --- character/AddBox.js ---
__modules['character/AddBox'] = function(exports) {
// 사진과 이름을 받아 새 캐릭터를 만드는 창.
// 캔버스에는 글자판도 한글 조합도 파일 고르기도 없으므로 이 창만 DOM 으로 띄운다. 닫으면 지운다.
// 사진은 이 기기 안에서 줄여 저장할 뿐 어디에도 보내지 않는다.
var NAME_MAX = __require('character/roster').NAME_MAX;
var cleanName = __require('character/roster').cleanName;
/** 저장하는 그림의 한 변(px). */
const SIZE = 256;
const ZOOM_MAX = 4;
const CSS = `
.addbox{position:fixed;inset:0;z-index:10;display:flex;align-items:center;justify-content:center;background:rgba(4,20,16,.78);touch-action:manipulation;
  padding:max(8px,env(safe-area-inset-top)) max(8px,env(safe-area-inset-right)) max(8px,env(safe-area-inset-bottom)) max(8px,env(safe-area-inset-left));
  font-family:"Pretendard","Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR",sans-serif;color:#20233f}
.addbox form{width:min(340px,100%);max-height:100%;overflow:auto;background:#f4efe2;border-radius:18px;border-bottom:6px solid #b9ad8c;padding:16px;display:grid;gap:10px;justify-items:center}
.addbox h2{font-size:20px;font-weight:900}
.addbox canvas{display:block;position:static;width:min(180px,42vh);height:auto;aspect-ratio:1;border-radius:50%;background:#dcd5c0;touch-action:none;cursor:grab;outline-offset:3px}
.addbox p{white-space:pre-line;font-size:13px;line-height:1.45;text-align:center;color:#4a4f6b}
.addbox p.bad{color:#b3261e;font-weight:700}
.addbox input[type=range]{width:180px;accent-color:#17745d}
.addbox input[type=text]{width:100%;min-height:46px;font:inherit;font-size:17px;padding:8px 12px;border:2px solid #b9ad8c;border-radius:10px;background:#fff;color:inherit;user-select:text;-webkit-user-select:text}
.addbox button{min-height:46px;font:inherit;font-size:16px;font-weight:800;border:0;border-radius:12px;padding:0 16px;background:#dcd5c0;color:inherit;cursor:pointer}
.addbox button.main{background:#ffd23c}
.addbox button:disabled{opacity:.45}
.addbox :focus-visible{outline:3px solid #17745d}
.addbox .row{display:flex;gap:10px;width:100%}.addbox .row button{flex:1}
.addbox input[type=file]{display:none}
@media (max-height:480px) and (min-width:520px){
  .addbox form{width:min(600px,100%);grid-template-columns:180px 1fr;padding:12px 16px;gap:8px 18px}
  .addbox form>*{grid-column:2}
  .addbox .photo{grid-column:1;grid-row:1/span 5}
}
.addbox .photo{display:grid;gap:8px;justify-items:center}`;
function make(tag, props = {}, ...children) {
    const el = Object.assign(document.createElement(tag), props);
    el.append(...children);
    return el;
}
class AddBox {
    constructor() {
        this.root = null;
        this.done = null;
    }
    get isOpen() { return this.root !== null; }
    /** done 은 만든 것을 받는다. 그만두면 null. */
    open(done) {
        if (this.root)
            return;
        this.done = done;
        let photo = null;
        // 사진의 가운데에서 벗어난 만큼(사진의 화소)과 키운 배율
        let dx = 0, dy = 0, zoom = 1;
        const view = make('canvas', { width: SIZE, height: SIZE });
        view.setAttribute('role', 'img');
        view.setAttribute('aria-label', '사진 미리 보기');
        const file = make('input', { type: 'file', accept: 'image/*' });
        const choose = make('button', { type: 'button', textContent: '사진 고르기' });
        const slider = make('input', { type: 'range', min: '1', max: String(ZOOM_MAX), step: '0.01', value: '1', disabled: true });
        slider.setAttribute('aria-label', '사진 크기');
        const name = make('input', { type: 'text', placeholder: `이름 (${NAME_MAX}자까지)`, autocomplete: 'off', spellcheck: false });
        name.setAttribute('aria-label', '이름');
        name.setAttribute('enterkeyhint', 'done');
        const note = make('p', { textContent: '사진은 이 기기에만 저장돼요.' });
        note.setAttribute('aria-live', 'polite');
        const cancel = make('button', { type: 'button', textContent: '취소' });
        const ok = make('button', { type: 'submit', textContent: '추가', className: 'main', disabled: true });
        const form = make('form', { noValidate: true }, make('h2', { textContent: '캐릭터 추가' }), make('div', { className: 'photo' }, view, slider), choose, file, name, note, make('div', { className: 'row' }, cancel, ok));
        const root = make('div', { className: 'addbox' }, make('style', { textContent: CSS }), form);
        root.setAttribute('role', 'dialog');
        root.setAttribute('aria-modal', 'true');
        root.setAttribute('aria-label', '캐릭터 추가');
        const ctx = view.getContext('2d');
        ctx.imageSmoothingQuality = 'high';
        const say = (text, bad = false) => { note.textContent = text; note.className = bad ? 'bad' : ''; };
        const paint = () => {
            ctx.clearRect(0, 0, SIZE, SIZE);
            if (photo) {
                const side = Math.min(photo.naturalWidth, photo.naturalHeight) / zoom;
                const mx = (photo.naturalWidth - side) / 2, my = (photo.naturalHeight - side) / 2;
                dx = Math.max(-mx, Math.min(mx, dx));
                dy = Math.max(-my, Math.min(my, dy));
                ctx.fillStyle = '#fff'; // a see-through picture gets a white ground
                ctx.fillRect(0, 0, SIZE, SIZE);
                ctx.drawImage(photo, mx + dx, my + dy, side, side, 0, 0, SIZE, SIZE);
            }
            ok.disabled = !photo || !cleanName(name.value);
        };
        choose.onclick = () => file.click();
        file.onchange = () => {
            const f = file.files?.[0];
            file.value = ''; // picking the same file again must count
            if (!f)
                return;
            const url = URL.createObjectURL(f);
            const img = new Image();
            img.onload = () => {
                URL.revokeObjectURL(url);
                photo = img;
                dx = dy = 0;
                zoom = 1;
                slider.value = '1';
                slider.disabled = false;
                say('사진을 끌어 얼굴을 가운데로 맞추세요.\n사진은 이 기기에만 저장돼요.');
                paint();
            };
            img.onerror = () => { URL.revokeObjectURL(url); say('이 파일은 그림으로 읽을 수 없어요.', true); };
            img.src = url;
        };
        slider.oninput = () => { zoom = Number(slider.value); paint(); };
        let held = null;
        view.onpointerdown = (e) => {
            if (!photo) {
                file.click();
                return;
            }
            held = { id: e.pointerId, x: e.clientX, y: e.clientY };
            view.setPointerCapture(e.pointerId);
        };
        view.onpointermove = (e) => {
            if (!photo || held?.id !== e.pointerId)
                return;
            const k = Math.min(photo.naturalWidth, photo.naturalHeight) / zoom / view.clientWidth;
            dx -= (e.clientX - held.x) * k;
            dy -= (e.clientY - held.y) * k;
            held = { id: e.pointerId, x: e.clientX, y: e.clientY };
            paint();
        };
        view.onpointerup = view.onpointercancel = () => { held = null; };
        name.oninput = paint;
        form.onsubmit = (e) => {
            e.preventDefault();
            if (!photo || !cleanName(name.value)) {
                say(photo ? '이름을 적어 주세요.' : '사진을 먼저 골라 주세요.', true);
                return;
            }
            // A browser that cannot write WebP gives a PNG, which is stored just the same
            this.finish({ name: cleanName(name.value), picture: view.toDataURL('image/webp', 0.88) });
        };
        cancel.onclick = () => this.cancel();
        root.onkeydown = (e) => {
            e.stopPropagation(); // the game's keys must not hear the typing
            if (e.isComposing)
                return;
            if (e.key === 'Escape') {
                e.preventDefault();
                this.cancel();
            }
        };
        this.root = root;
        document.body.append(root);
        paint();
        choose.focus({ preventScroll: true });
    }
    /** 열려 있었으면 닫고 true. */
    cancel() {
        if (!this.root)
            return false;
        this.finish(null);
        return true;
    }
    finish(result) {
        this.root?.remove();
        this.root = null;
        const done = this.done;
        this.done = null;
        done?.(result);
    }
}
//# sourceMappingURL=AddBox.js.map
  try { exports.SIZE = SIZE; } catch(e) {}
  try { exports.ZOOM_MAX = ZOOM_MAX; } catch(e) {}
  try { exports.CSS = CSS; } catch(e) {}
  try { exports.make = make; } catch(e) {}
  try { exports.AddBox = AddBox; } catch(e) {}
};

// --- character/roster.js ---
__modules['character/roster'] = function(exports) {
// 내 캐릭터: 열 사람 가운데 고르거나, 사진과 이름으로 새로 더한다.
// 여기에는 규칙만 있다. 그리기는 CharacterScreen, 사진을 받는 창은 AddBox, 저장은 GameStorage 가 한다.
const MOODS = ['normal', 'happy', 'sad'];
/** 처음부터 있는 사람. id 는 저장과 그림 파일의 이름에 쓰이므로 바꾸지 않는다. 새 사람은 끝에 더한다. */
const BUILT_IN = [
    { id: 'bohee', name: '보희' }, { id: 'jihee', name: '지희' }, { id: 'younghee', name: '영희' }, { id: 'cheolsu', name: '철수' },
    { id: 'dongsu', name: '동수' }, { id: 'seunghwa', name: '승화' }, { id: 'chaewon', name: '채원' }, { id: 'doyun', name: '도윤' },
    { id: 'jia', name: '지아' }, { id: 'seojun', name: '서준' },
];
const NAME_MAX = 8;
const ADDED_MAX = 6;
/** 줄여서 저장한 그림은 수십 KB 다. 이보다 크면 우리가 만든 것이 아니다. */
const PICTURE_MAX = 400000;
const PICTURE = /^data:image\/(webp|png|jpeg);base64,[A-Za-z0-9+/=]+$/;
const isObject = (v) => typeof v === 'object' && v !== null;
/** 빈칸을 하나로, 제어 문자와 글의 방향을 바꾸는 문자는 빼고, 눈에 보이는 글자로 여덟 자. */
function cleanName(v) {
    if (typeof v !== 'string')
        return '';
    const text = v.replace(/\s+/g, ' ').replace(/[\p{Cc}\p{Co}\p{Cs}\u200b\u200e\u200f\u2028-\u202e\u2060-\u206f\ufeff]/gu, '').trim();
    return Array.from(new Intl.Segmenter('ko', { granularity: 'grapheme' }).segment(text), s => s.segment).slice(0, NAME_MAX).join('').trim();
}
const firstRoster = () => ({ picked: BUILT_IN[0].id, added: [] });
/** 저장에서 읽은 것을 다듬는다. 알 수 없는 것은 버리고, 고른 사람이 없으면 첫 사람으로 한다. */
function readRoster(v) {
    if (!isObject(v))
        return firstRoster();
    const added = [];
    for (const c of Array.isArray(v.added) ? v.added : []) {
        if (!isObject(c) || typeof c.id !== 'string' || !/^my-\d+$/.test(c.id) || added.some(o => o.id === c.id))
            continue;
        const name = cleanName(c.name);
        if (!name || typeof c.picture !== 'string' || c.picture.length > PICTURE_MAX || !PICTURE.test(c.picture))
            continue;
        if (added.length < ADDED_MAX)
            added.push({ id: c.id, name, picture: c.picture });
    }
    const r = { picked: BUILT_IN[0].id, added };
    return typeof v.picked === 'string' ? pick(r, v.picked) : r;
}
const everyone = (r) => [...BUILT_IN, ...r.added];
const isAdded = (id) => id.startsWith('my-');
const canAdd = (r) => r.added.length < ADDED_MAX;
const pickedOne = (r) => everyone(r).find(c => c.id === r.picked) ?? BUILT_IN[0];
/** 없는 사람을 고르면 그대로다. */
function pick(r, id) {
    return everyone(r).some(c => c.id === id) ? { ...r, picked: id } : r;
}
/** 새 사람을 더하고 바로 고른다. 자리나 이름이나 그림이 없으면 그대로다. */
function add(r, name, picture) {
    const clean = cleanName(name);
    if (!canAdd(r) || !clean || picture.length > PICTURE_MAX || !PICTURE.test(picture))
        return r;
    const id = `my-${Math.max(0, ...r.added.map(c => Number(c.id.slice(3)))) + 1}`;
    return { picked: id, added: [...r.added, { id, name: clean, picture }] };
}
/** 더한 사람만 지울 수 있다. 고른 사람을 지우면 첫 사람으로 돌아간다. */
function remove(r, id) {
    if (!r.added.some(c => c.id === id))
        return r;
    return { picked: r.picked === id ? BUILT_IN[0].id : r.picked, added: r.added.filter(c => c.id !== id) };
}
//# sourceMappingURL=roster.js.map
  try { exports.MOODS = MOODS; } catch(e) {}
  try { exports.BUILT_IN = BUILT_IN; } catch(e) {}
  try { exports.NAME_MAX = NAME_MAX; } catch(e) {}
  try { exports.ADDED_MAX = ADDED_MAX; } catch(e) {}
  try { exports.PICTURE_MAX = PICTURE_MAX; } catch(e) {}
  try { exports.PICTURE = PICTURE; } catch(e) {}
  try { exports.isObject = isObject; } catch(e) {}
  try { exports.cleanName = cleanName; } catch(e) {}
  try { exports.firstRoster = firstRoster; } catch(e) {}
  try { exports.readRoster = readRoster; } catch(e) {}
  try { exports.everyone = everyone; } catch(e) {}
  try { exports.isAdded = isAdded; } catch(e) {}
  try { exports.canAdd = canAdd; } catch(e) {}
  try { exports.pickedOne = pickedOne; } catch(e) {}
  try { exports.pick = pick; } catch(e) {}
  try { exports.add = add; } catch(e) {}
  try { exports.remove = remove; } catch(e) {}
};

// --- character/CharacterScreen.js ---
__modules['character/CharacterScreen'] = function(exports) {
var FELT = __require('ui/paint').FELT;
var GOLD = __require('ui/paint').GOLD;
var INK = __require('ui/paint').INK;
var IVORY = __require('ui/paint').IVORY;
var SOFT = __require('ui/paint').SOFT;
var paintKey = __require('ui/paint').paintKey;
var roundRect = __require('ui/paint').roundRect;
var write = __require('ui/paint').write;
var ADDED_MAX = __require('character/roster').ADDED_MAX;
var canAdd = __require('character/roster').canAdd;
var everyone = __require('character/roster').everyone;
var isAdded = __require('character/roster').isAdded;
var pickedOne = __require('character/roster').pickedOne;
const GAP = 10;
class CharacterScreen {
    constructor() {
        this.isOpen = false;
        /** 지우기를 한 번 눌렀다. 한 번 더 눌러야 지운다. */
        this.armed = false;
    }
    open() { this.isOpen = true; this.armed = false; }
    close() { this.isOpen = false; this.armed = false; }
    buttons(w, h, r) {
        const people = everyone(r);
        const g = this.grid(w, h, people.length + (canAdd(r) ? 1 : 0));
        const at = (i) => ({
            x: g.x + (i % g.cols) * g.stepX, y: g.y + Math.floor(i / g.cols) * g.stepY, w: g.cell, h: g.cell + g.label,
        });
        const list = people.map((c, i) => ({
            id: `char-${c.id}`, text: c.name, command: { type: 'CHARACTER', to: 'pick', id: c.id }, ...at(i),
        }));
        if (canAdd(r))
            list.push({ id: 'char-add', text: '추가', command: { type: 'CHARACTER', to: 'add' }, ...at(people.length) });
        const foot = this.foot(w, h);
        const erasable = isAdded(r.picked);
        const bw = Math.min((foot.w - GAP) / 2, 260);
        const close = { id: 'char-close', text: '확인', command: { type: 'CHARACTER', to: 'close' }, primary: true, x: (w - bw) / 2, y: foot.y, w: bw, h: foot.h };
        if (erasable) {
            const left = (w - bw * 2 - GAP) / 2;
            list.push({ id: 'char-remove', text: this.armed ? '정말 지우기' : '지우기', command: { type: 'CHARACTER', to: 'remove' }, x: left, y: foot.y, w: bw, h: foot.h });
            close.x = left + bw + GAP;
        }
        list.push(close);
        return list;
    }
    draw(ctx, w, h, r, buttons, faces, pressed) {
        const low = h < 480;
        const me = pickedOne(r);
        const title = low ? 22 : Math.min(30, w * 0.07);
        write(ctx, '내 캐릭터', w / 2, low ? 22 : this.head(h) * 0.38, title, IVORY, 'center', 900, w - 24);
        write(ctx, `${me.name} · 사진으로 ${ADDED_MAX}명까지 더할 수 있어요`, w / 2, low ? 45 : this.head(h) * 0.74, low ? 12 : 14, SOFT, 'center', 600, w - 24);
        const people = new Map(everyone(r).map(c => [`char-${c.id}`, c]));
        for (const b of buttons) {
            const c = people.get(b.id);
            if (c)
                this.drawOne(ctx, b, c, c.id === r.picked, faces);
            else if (b.id === 'char-add')
                this.drawAdd(ctx, b);
            else {
                const down = pressed !== null && pressed.x === b.x && pressed.y === b.y;
                const cy = paintKey(ctx, b.x, b.y, b.w, b.h, !!b.primary, down);
                write(ctx, b.text ?? '', b.x + b.w / 2, cy + 1, b.h * 0.38, b.id === 'char-remove' && this.armed ? '#c62828' : INK, 'center', 800, b.w * 0.9);
            }
        }
    }
    drawOne(ctx, b, c, picked, faces) {
        if (picked) {
            roundRect(ctx, b.x - 3, b.y - 3, b.w + 6, b.h + 5, b.w * 0.14);
            ctx.fillStyle = FELT;
            ctx.fill();
        }
        faces.draw(ctx, c, picked ? 'happy' : 'normal', b.x + b.w * 0.04, b.y + b.w * 0.04, b.w * 0.92, picked);
        write(ctx, b.text ?? '', b.x + b.w / 2, b.y + b.w + (b.h - b.w) * 0.42, (b.h - b.w) * 0.68, picked ? GOLD : IVORY, 'center', picked ? 800 : 600, b.w);
    }
    drawAdd(ctx, b) {
        const x = b.x + b.w / 2, y = b.y + b.w / 2, s = b.w * 0.17;
        ctx.save();
        ctx.strokeStyle = SOFT;
        ctx.lineCap = 'round';
        ctx.lineWidth = Math.max(2, b.w * 0.03);
        ctx.setLineDash([b.w * 0.09, b.w * 0.09]);
        ctx.beginPath();
        ctx.arc(x, y, b.w * 0.44, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.lineWidth = Math.max(3, b.w * 0.07);
        ctx.strokeStyle = GOLD;
        ctx.beginPath();
        ctx.moveTo(x - s, y);
        ctx.lineTo(x + s, y);
        ctx.moveTo(x, y - s);
        ctx.lineTo(x, y + s);
        ctx.stroke();
        ctx.restore();
        write(ctx, b.text ?? '', x, b.y + b.w + (b.h - b.w) * 0.42, (b.h - b.w) * 0.68, GOLD, 'center', 700, b.w);
    }
    head(h) { return h < 480 ? 60 : Math.min(120, Math.max(84, h * 0.13)); }
    foot(w, h) {
        const bh = h < 480 ? 44 : Math.min(60, Math.max(48, h * 0.07));
        return { x: 12, y: h - bh - (h < 480 ? 8 : 18), w: w - 24, h: bh };
    }
    /** 얼굴이 가장 커지는 칸 수로 놓는다. */
    grid(w, h, n) {
        const top = this.head(h), room = this.foot(w, h).y - top - GAP;
        const wide = Math.min(w - 28, 1100);
        let best = null;
        for (let cols = 2; cols <= n; cols++) {
            const rows = Math.ceil(n / cols);
            const cell = Math.min((wide - GAP * (cols - 1)) / cols, ((room - GAP * (rows - 1)) / rows) / 1.24, 150);
            if (best && cell <= best.cell)
                continue;
            const label = cell * 0.24, stepX = cell + GAP, stepY = cell + label + GAP;
            best = {
                cols, cell, label, stepX, stepY,
                x: (w - (stepX * cols - GAP)) / 2, y: top + Math.max(0, (room - (stepY * rows - GAP)) / 2),
            };
        }
        return best;
    }
}
//# sourceMappingURL=CharacterScreen.js.map
  try { exports.GAP = GAP; } catch(e) {}
  try { exports.CharacterScreen = CharacterScreen; } catch(e) {}
};

// --- ui/paint.js ---
__modules['ui/paint'] = function(exports) {
// 마작 탁자의 모양: 천, 패, 단추. 판과 메뉴와 도움말이 같은 것을 쓴다.
// build.js 는 한 줄에 선언한 이름 가운데 첫째만 내보낸다: 한 줄에 하나씩 적는다.
const FELT_DEEP = '#0d352c';
const FELT = '#227561';
const CELL = '#134a3d';
const TRACK = '#08241e';
const IVORY = '#f4efe2';
const IVORY_EDGE = '#b9ad8c';
const INK = '#20233f';
const GOLD = '#ffd23c';
const GOLD_EDGE = '#b98a12';
const RED = '#ff5d5d';
const SOFT = '#a9cfc2';
/** 처음부터 있던 그림들의 바탕색. 패의 앞면도 이 색이라 그림과 이어진다. */
const FACE = '#404040';
const FAMILY = '"Pretendard", "Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", sans-serif';
const font = (px, weight = 700) => `${weight} ${px}px ${FAMILY}`;
function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
}
const fillRound = (ctx, color, x, y, w, h, r) => {
    roundRect(ctx, x, y, w, h, r);
    ctx.fillStyle = color;
    ctx.fill();
};
/** 글자 한 줄. most 보다 넓으면 줄인다. */
function write(ctx, text, x, y, px, color, align = 'center', weight = 700, most = Infinity) {
    ctx.font = font(px, weight);
    const w = ctx.measureText(text).width;
    if (w > most)
        ctx.font = font(px * most / w, weight);
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
}
/** 빈칸. */
function paintCell(ctx, s) {
    ctx.fillStyle = FELT;
    ctx.fillRect(0, 0, s, s);
    fillRound(ctx, CELL, s * 0.03, s * 0.03, s * 0.94, s * 0.94, s * 0.1);
}
/** 패 하나: 상아색 몸통 위의 앞면에 그림을 놓는다. inset 은 그림 가장자리에서 버릴 화소. */
function paintTile(ctx, s, picture, pw, ph, inset) {
    const m = s * 0.025, rim = s * 0.035, thick = s * 0.085;
    const w = s - m * 2;
    fillRound(ctx, IVORY_EDGE, m, m, w, w, s * 0.14);
    fillRound(ctx, IVORY, m, m, w, w - thick * 0.55, s * 0.14);
    const fx = m + rim, fy = m + rim, fw = w - rim * 2, fh = w - rim - thick;
    ctx.save();
    fillRound(ctx, FACE, fx, fy, fw, fh, s * 0.1);
    ctx.clip();
    const k = Math.min(fw / (pw - inset * 2), fh / (ph - inset * 2));
    const dw = (pw - inset * 2) * k, dh = (ph - inset * 2) * k;
    ctx.drawImage(picture, inset, inset, pw - inset * 2, ph - inset * 2, fx + (fw - dw) / 2, fy + (fh - dh) / 2, dw, dh);
    ctx.restore();
}
/** 패처럼 생긴 단추의 몸통. 돌려주는 것은 앞면의 가운데 높이. */
function paintKey(ctx, x, y, w, h, gold, down) {
    const thick = h * 0.1, r = Math.min(h * 0.24, 18);
    const shift = down ? thick * 0.75 : 0;
    fillRound(ctx, gold ? GOLD_EDGE : IVORY_EDGE, x, y + shift, w, h - shift, r);
    fillRound(ctx, gold ? GOLD : IVORY, x, y + shift, w, h - thick, r);
    return y + shift + (h - thick) / 2;
}
/** (x, y) 를 가운데로, 대략 s 크기. */
function paintIcon(ctx, icon, x, y, s) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    ctx.fillStyle = ctx.strokeStyle = INK;
    ctx.lineWidth = 0.1;
    ctx.lineCap = ctx.lineJoin = 'round';
    if (icon === 'pause') {
        fillRound(ctx, INK, -0.32, -0.38, 0.22, 0.76, 0.06);
        fillRound(ctx, INK, 0.1, -0.38, 0.22, 0.76, 0.06);
    }
    else if (icon === 'hint') {
        ctx.beginPath();
        ctx.arc(0, -0.12, 0.33, Math.PI * 0.75, Math.PI * 0.25);
        ctx.lineTo(0.14, 0.24);
        ctx.lineTo(-0.14, 0.24);
        ctx.closePath();
        ctx.fill();
        fillRound(ctx, INK, -0.14, 0.3, 0.28, 0.08, 0.04);
        fillRound(ctx, INK, -0.09, 0.42, 0.18, 0.07, 0.03);
    }
    else {
        ctx.beginPath();
        ctx.moveTo(-0.44, -0.14);
        ctx.lineTo(-0.26, -0.14);
        ctx.lineTo(-0.02, -0.36);
        ctx.lineTo(-0.02, 0.36);
        ctx.lineTo(-0.26, 0.14);
        ctx.lineTo(-0.44, 0.14);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        if (icon === 'sound') {
            ctx.arc(0, 0, 0.2, -0.8, 0.8);
            ctx.moveTo(0.4 * Math.cos(0.8), -0.4 * Math.sin(0.8));
            ctx.arc(0, 0, 0.4, -0.8, 0.8);
        }
        else {
            ctx.moveTo(0.16, -0.14);
            ctx.lineTo(0.44, 0.14);
            ctx.moveTo(0.44, -0.14);
            ctx.lineTo(0.16, 0.14);
        }
        ctx.stroke();
    }
    ctx.restore();
}
//# sourceMappingURL=paint.js.map
  try { exports.FELT_DEEP = FELT_DEEP; } catch(e) {}
  try { exports.FELT = FELT; } catch(e) {}
  try { exports.CELL = CELL; } catch(e) {}
  try { exports.TRACK = TRACK; } catch(e) {}
  try { exports.IVORY = IVORY; } catch(e) {}
  try { exports.IVORY_EDGE = IVORY_EDGE; } catch(e) {}
  try { exports.INK = INK; } catch(e) {}
  try { exports.GOLD = GOLD; } catch(e) {}
  try { exports.GOLD_EDGE = GOLD_EDGE; } catch(e) {}
  try { exports.RED = RED; } catch(e) {}
  try { exports.SOFT = SOFT; } catch(e) {}
  try { exports.FACE = FACE; } catch(e) {}
  try { exports.FAMILY = FAMILY; } catch(e) {}
  try { exports.font = font; } catch(e) {}
  try { exports.roundRect = roundRect; } catch(e) {}
  try { exports.fillRound = fillRound; } catch(e) {}
  try { exports.write = write; } catch(e) {}
  try { exports.paintCell = paintCell; } catch(e) {}
  try { exports.paintTile = paintTile; } catch(e) {}
  try { exports.paintKey = paintKey; } catch(e) {}
  try { exports.paintIcon = paintIcon; } catch(e) {}
};

// --- character/FaceArt.js ---
__modules['character/FaceArt'] = function(exports) {
// 얼굴 그림을 읽고 동그랗게 그린다. 그림을 아직 못 읽었으면 이름의 첫 글자를 그린다.
var assetUrl = __require('assetUrl').assetUrl;
var GOLD = __require('ui/paint').GOLD;
var INK = __require('ui/paint').INK;
var IVORY = __require('ui/paint').IVORY;
var write = __require('ui/paint').write;
var MOODS = __require('character/roster').MOODS;
class FaceArt {
    /** 그림 하나를 읽을 때마다 loaded 를 부른다. */
    constructor(loaded) {
        this.loaded = loaded;
        this.images = new Map();
    }
    /** 세 표정을 미리 읽어 둔다: 표정이 바뀌는 순간 비지 않게 한다. */
    ready(c) {
        for (const mood of MOODS)
            this.image(c, mood);
    }
    draw(ctx, c, mood, x, y, size, ring = false) {
        const r = size / 2;
        const rim = Math.max(1.5, size * 0.035);
        const img = this.image(c, mood) ?? this.image(c, 'normal');
        ctx.save();
        ctx.beginPath();
        ctx.arc(x + r, y + r, r, 0, Math.PI * 2);
        ctx.fillStyle = ring ? GOLD : IVORY;
        ctx.fill();
        ctx.beginPath();
        ctx.arc(x + r, y + r, r - rim, 0, Math.PI * 2);
        ctx.fillStyle = INK;
        ctx.fill();
        ctx.clip();
        if (img)
            ctx.drawImage(img, x + rim, y + rim, size - rim * 2, size - rim * 2);
        else
            write(ctx, Array.from(c.name)[0] ?? '?', x + r, y + r, size * 0.45, IVORY, 'center', 800);
        ctx.restore();
    }
    image(c, mood) {
        const src = c.picture ?? assetUrl(`assets/characters/${c.id}_${mood}.webp`);
        let img = this.images.get(src);
        if (!img) {
            img = new Image();
            img.onload = this.loaded;
            img.src = src;
            this.images.set(src, img);
        }
        return img.complete && img.naturalWidth > 0 ? img : null;
    }
}
//# sourceMappingURL=FaceArt.js.map
  try { exports.FaceArt = FaceArt; } catch(e) {}
};

// --- display/Display.js ---
__modules['display/Display'] = function(exports) {
/** 창을 가득 채운 캔버스. */
class CanvasDisplay {
    constructor(canvas) {
        this.width = 0;
        this.height = 0;
        this.shaking = null;
        this.surface = canvas;
        this.ctx = canvas.getContext('2d');
        this.resize();
    }
    resize() {
        const dpr = window.devicePixelRatio || 1;
        // 카메라 구멍과 둥근 모서리를 피한다(index.html 의 --safe-*). 바깥은 같은 색의 바탕이 채운다
        const css = getComputedStyle(document.documentElement);
        const safe = (side) => parseFloat(css.getPropertyValue(`--safe-${side}`)) || 0;
        const left = safe('left'), top = safe('top');
        this.width = Math.max(1, window.innerWidth - left - safe('right'));
        this.height = Math.max(1, window.innerHeight - top - safe('bottom'));
        this.surface.style.left = left + 'px';
        this.surface.style.top = top + 'px';
        this.surface.style.width = this.width + 'px';
        this.surface.style.height = this.height + 'px';
        this.surface.width = this.width * dpr;
        this.surface.height = this.height * dpr;
        this.ctx.scale(dpr, dpr);
        this.ctx.imageSmoothingEnabled = true;
        this.ctx.imageSmoothingQuality = 'high';
    }
    toLocal(clientX, clientY) {
        const rect = this.surface.getBoundingClientRect();
        return { x: clientX - rect.left, y: clientY - rect.top };
    }
    // The finished canvas is moved by the compositor, so nothing is redrawn for it
    shake(amp, ms, punch = 0) {
        if (!this.surface.animate)
            return;
        const power = amp + punch * 300;
        if (this.shaking?.animation.playState === 'running') {
            if (this.shaking.power > power)
                return;
            this.shaking.animation.cancel();
        }
        const steps = Math.max(4, Math.round(ms / 28));
        const frames = [];
        for (let i = 0; i <= steps; i++) {
            const left = 1 - i / steps;
            const a = amp * left * left;
            const x = (Math.random() * 2 - 1) * a;
            const y = (Math.random() * 2 - 1) * a;
            frames.push({ transform: `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) scale(${(1 + punch * left ** 3).toFixed(4)})` });
        }
        this.shaking = { power, animation: this.surface.animate(frames, { duration: ms }) };
    }
}
//# sourceMappingURL=Display.js.map
  try { exports.CanvasDisplay = CanvasDisplay; } catch(e) {}
};

// --- fx/Combo.js ---
__modules['fx/Combo'] = function(exports) {
/** 연속으로 맞힌 횟수. 소리와 글자에만 쓰고 점수에는 들어가지 않는다. */
const COMBO_MS = 3000;
class Combo {
    constructor() {
        this.count = 0;
        this.until = 0;
    }
    /** 맞혔다. 지금까지 몇 번 이어졌는지 돌려준다. */
    hit(now) {
        this.count = now <= this.until ? this.count + 1 : 1;
        this.until = now + COMBO_MS;
        return this.count;
    }
    reset() { this.count = 0; this.until = 0; }
}
//# sourceMappingURL=Combo.js.map
  try { exports.COMBO_MS = COMBO_MS; } catch(e) {}
  try { exports.Combo = Combo; } catch(e) {}
};

// --- fx/Effects.js ---
__modules['fx/Effects'] = function(exports) {
// 연출의 상태: 날아가는 짝, 파편, 고리, 떠오르는 글자, 배너. 시간과 수만 다루고 그리기는 drawEffects.ts 가 한다.
// 자리는 모두 칸 단위다(0,0 이 판의 왼쪽 위 모서리): 창의 크기가 바뀌어도 어긋나지 않는다.
var BoardProfile = __require('game/BoardProfile').BoardProfile;
var FxClock = __require('fx/FxClock').FxClock;
/** 짝이 움츠렸다가(READY) 누른 칸으로 날아가 부딪힐 때까지(ms). */
const READY_MS = 90;
const IMPACT_MS = 250;
const RING_MS = 320;
const FLOAT_MS = 950;
const POP_MS = 260;
const BANNER_MS = 1300;
const SHAKE_CELL_MS = 260;
const MAX_PARTICLES = 260;
const SPARKS = ['#ffffff', '#ffe9a8', '#ffd76a', '#7fe7ff'];
const CONFETTI = ['#ff5d73', '#ffd23c', '#4fc3ff', '#63c44a', '#a77af5', '#ffffff'];
const clamp01 = (v) => Math.max(0, Math.min(1, v));
/** 끝에서 살짝 넘쳤다 돌아온다. */
const easeOutBack = (t) => 1 + 2.70158 * (t - 1) ** 3 + 1.70158 * (t - 1) ** 2;
class Effects {
    /** calm: 움직임을 줄여 달라고 한 사람. 파편과 멈춤을 빼고 알림만 남긴다. */
    constructor(calm = () => false, random = Math.random) {
        this.calm = calm;
        this.random = random;
        this.flight = null;
        this.particles = [];
        this.rings = [];
        this.floats = [];
        this.banner = null;
        this.pops = new Map();
        this.shakes = new Map();
        this.onImpact = null;
        this.clock = new FxClock();
    }
    now(real) { return this.clock.now(real); }
    /** 짝이 (x, y) 로 날아간다. 부딪히면 onImpact. */
    fly(real, x, y, tiles, onImpact) {
        this.flight = { x, y, tiles, born: this.now(real) };
        this.onImpact = onImpact;
    }
    /** 프레임마다 부른다. 끝난 것을 치우고, 아직 움직이는 것이 있으면 true. */
    update(real) {
        if (this.flight && this.now(real) - this.flight.born >= IMPACT_MS) {
            const done = this.onImpact;
            this.flight = null;
            this.onImpact = null;
            if (done)
                done();
        }
        const now = this.now(real);
        const alive = (e) => now - e.born < e.ms;
        this.particles = this.particles.filter(alive);
        this.rings = this.rings.filter(alive);
        this.floats = this.floats.filter(alive);
        if (this.banner && !alive(this.banner))
            this.banner = null;
        for (const [k, born] of this.pops)
            if (now - born >= POP_MS)
                this.pops.delete(k);
        for (const [k, born] of this.shakes)
            if (now - born >= SHAKE_CELL_MS)
                this.shakes.delete(k);
        return this.flight !== null || this.banner !== null
            || this.particles.length + this.rings.length + this.floats.length + this.pops.size + this.shakes.size > 0;
    }
    /** 부딪힌 자리. power 1~3. */
    impact(real, x, y, power) {
        const born = this.now(real);
        this.rings.push({ x: x + 0.5, y: y + 0.5, color: '#ffe9a8', size: 1 + 0.35 * power, born, ms: RING_MS });
        if (this.calm())
            return;
        this.burst(born, x + 0.5, y + 0.5, 10 + 6 * power, SPARKS, 3 + power);
        this.clock.stop(real, 22 + 16 * power);
    }
    text(real, x, y, text, color, size = 0.5, delay = 0) {
        this.floats.push({ x: x + 0.5, y: y + 0.5, text, color, size, born: this.now(real) + delay, ms: FLOAT_MS });
    }
    announce(real, text, color) {
        this.banner = { text, color, born: this.now(real), ms: BANNER_MS };
    }
    /** 타일이 뽁 하고 나타난다. */
    popIn(real, cells, step = 18) {
        if (this.calm())
            return;
        const now = this.now(real);
        cells.forEach((c, i) => this.pops.set(`${c.x},${c.y}`, now + i * step));
    }
    /** 틀린 칸이 도리도리한다. */
    refuse(real, x, y) { this.shakes.set(`${x},${y}`, this.now(real)); }
    celebrate(real, count = 90) {
        if (this.calm())
            return;
        const born = this.now(real);
        for (let i = 0; i < count && this.particles.length < MAX_PARTICLES; i++) {
            this.particles.push({
                x: this.random() * BoardProfile.boardWidth, y: -0.5 - this.random() * 2,
                vx: (this.random() - 0.5) * 2, vy: 1.5 + this.random() * 3, gravity: 2.5,
                size: 0.1 + this.random() * 0.12, color: CONFETTI[i % CONFETTI.length],
                shape: 1, spin: (this.random() - 0.5) * 12, born: born + this.random() * 500, ms: 2200,
            });
        }
    }
    sparkle(real, x, y, count = 14) {
        if (!this.calm())
            this.burst(this.now(real), x + 0.5, y + 0.5, count, ['#ffd23c', '#fff6c0', '#ff9ad5'], 3);
    }
    /** 그 칸의 타일을 그릴 크기(1 = 그대로). */
    scaleAt(real, x, y) {
        const born = this.pops.get(`${x},${y}`);
        return born === undefined ? 1 : Math.max(0, easeOutBack(clamp01((this.now(real) - born) / POP_MS)));
    }
    /** 그 칸의 타일을 옆으로 옮길 거리(칸). */
    shiftAt(real, x, y) {
        const born = this.shakes.get(`${x},${y}`);
        if (born === undefined)
            return 0;
        const t = clamp01((this.now(real) - born) / SHAKE_CELL_MS);
        return Math.sin(t * Math.PI * 6) * 0.1 * (1 - t);
    }
    /** 판이 바뀌었다(새 게임, 불러오기). 남은 연출을 버린다. */
    clear() {
        this.flight = null;
        this.onImpact = null;
        this.banner = null;
        this.particles = [];
        this.rings = [];
        this.floats = [];
        this.pops.clear();
        this.shakes.clear();
    }
    burst(born, x, y, count, colors, speed) {
        for (let i = 0; i < count && this.particles.length < MAX_PARTICLES; i++) {
            const angle = this.random() * Math.PI * 2;
            const v = speed * (0.4 + this.random() * 0.9);
            this.particles.push({
                x, y, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v - 1.5, gravity: 11,
                size: 0.06 + this.random() * 0.09, color: colors[i % colors.length],
                shape: (i % 3), spin: (this.random() - 0.5) * 14, born, ms: 380 + this.random() * 260,
            });
        }
    }
}
/** 날아가는 짝의 지금 자리(칸 단위)와 크기. t 는 지난 시간(ms). */
function flightPose(tile, to, t) {
    const dx = to.x - tile.x;
    const dy = to.y - tile.y;
    if (t < READY_MS) {
        // 예비 동작: 가는 쪽의 반대로 살짝 물러서며 커진다
        const k = Math.sin((t / READY_MS) * Math.PI / 2);
        const d = Math.hypot(dx, dy) || 1;
        return { x: tile.x - (dx / d) * 0.16 * k, y: tile.y - (dy / d) * 0.16 * k, scale: 1 + 0.12 * k };
    }
    const k = clamp01((t - READY_MS) / (IMPACT_MS - READY_MS)) ** 2.4;
    return { x: tile.x + dx * k, y: tile.y + dy * k, scale: 1.12 - 0.3 * k };
}
//# sourceMappingURL=Effects.js.map
  try { exports.READY_MS = READY_MS; } catch(e) {}
  try { exports.IMPACT_MS = IMPACT_MS; } catch(e) {}
  try { exports.RING_MS = RING_MS; } catch(e) {}
  try { exports.FLOAT_MS = FLOAT_MS; } catch(e) {}
  try { exports.POP_MS = POP_MS; } catch(e) {}
  try { exports.BANNER_MS = BANNER_MS; } catch(e) {}
  try { exports.SHAKE_CELL_MS = SHAKE_CELL_MS; } catch(e) {}
  try { exports.MAX_PARTICLES = MAX_PARTICLES; } catch(e) {}
  try { exports.SPARKS = SPARKS; } catch(e) {}
  try { exports.CONFETTI = CONFETTI; } catch(e) {}
  try { exports.clamp01 = clamp01; } catch(e) {}
  try { exports.easeOutBack = easeOutBack; } catch(e) {}
  try { exports.Effects = Effects; } catch(e) {}
  try { exports.flightPose = flightPose; } catch(e) {}
};

// --- game/BoardProfile.js ---
__modules['game/BoardProfile'] = function(exports) {
// 게임의 상수. 화면의 크기와 자리는 ui/Layout.ts 에 있다.
// 타일 번호는 저장된 판에 그대로 들어간다: 이미 있는 번호의 뜻을 바꾸지 않는다.
const BoardProfile = {
    versionName: '1.1.0',
    boardWidth: 8,
    boardHeight: 12,
    /** 한 판에 쓰는 타일의 가짓수. 저장에도 들어간다. */
    blockKind: 65,
    // Item tiles
    MASTER_CHO: 2,
    HINT_TILE: 7,
    SMALL_TIMER: 24,
    BIG_TIMER: 43,
    // Special images
    HINT: 66, // highlight drawn over hinted tiles, never on a board
    NANHEE: 67, // only appears when a stuck board has 10 tiles or fewer left
    // Tiles drawn with gamemaker (tools/make_tiles.py). Add new ones at the end only.
    ADDED_FIRST: 68,
    LAST_TILE: 102,
};
/** 지우면 하나마다 시간(초)이나 힌트를 주는 타일. */
const TILE_GAIN = {
    [BoardProfile.MASTER_CHO]: { time: 42, hint: 1 },
    [BoardProfile.HINT_TILE]: { time: 0, hint: 1 },
    [BoardProfile.SMALL_TIMER]: { time: 15, hint: 0 },
    [BoardProfile.BIG_TIMER]: { time: 30, hint: 0 },
};
const ITEM_TILES = Object.keys(TILE_GAIN).map(Number);
/** 시간(초), 힌트, 점수의 규칙. 도움말도 여기서 읽는다. */
const GAME_RULES = {
    maxTime: 60,
    /** 남은 시간이 이보다 적을 때 시간을 받으면 얼마든 lowTimeGain 이 된다. */
    lowTime: 20,
    lowTimeGain: 20,
    firstHints: 3,
    maxHints: 9,
    pointsPerTile: 10,
    pointsPerSecond: 5,
    /** 막힌 판에 타일이 이만큼 이하로 남았으면 난희 타일이 나온다. */
    nanheeAt: 10,
    /** 막힌 판을 다시 섞을 때 남은 시간이 이 이하면 덤으로 넣는 한 쌍이 +15초 타일이다. */
    rescueTime: 5,
};
const range = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
/** 아이템도 특수 그림도 아닌, 그림만 다른 타일 전부. */
const PLAIN_TILES = [
    ...range(1, 65).filter(t => !ITEM_TILES.includes(t)),
    ...range(BoardProfile.ADDED_FIRST, BoardProfile.LAST_TILE),
];
//# sourceMappingURL=BoardProfile.js.map
  try { exports.BoardProfile = BoardProfile; } catch(e) {}
  try { exports.TILE_GAIN = TILE_GAIN; } catch(e) {}
  try { exports.ITEM_TILES = ITEM_TILES; } catch(e) {}
  try { exports.GAME_RULES = GAME_RULES; } catch(e) {}
  try { exports.range = range; } catch(e) {}
  try { exports.PLAIN_TILES = PLAIN_TILES; } catch(e) {}
};

// --- fx/FxClock.js ---
__modules['fx/FxClock'] = function(exports) {
/** 연출의 시계. stop 하면 그동안 멈춰 있다: 부딪힌 순간의 짧은 멈춤이 타격감을 만든다(gostop 의 fxclock.ts). */
class FxClock {
    constructor() {
        this.lag = 0; // how far this clock is behind real time
        this.frozenUntil = 0; // real time
        this.frozenAt = 0; // what the clock reads while frozen
    }
    now(real) {
        return real < this.frozenUntil ? this.frozenAt : real - this.lag;
    }
    stop(real, ms) {
        const at = this.now(real);
        const end = real + ms;
        if (real < this.frozenUntil) {
            this.lag += Math.max(0, end - this.frozenUntil);
            this.frozenUntil = Math.max(this.frozenUntil, end);
        }
        else {
            this.frozenAt = at;
            this.frozenUntil = end;
            this.lag += ms;
        }
    }
}
//# sourceMappingURL=FxClock.js.map
  try { exports.FxClock = FxClock; } catch(e) {}
};

// --- game/GameSession.js ---
__modules['game/GameSession'] = function(exports) {
// 게임 진행: 행동(GameAction)을 받아 상태를 바꾸고 일어난 일(GameEvent)을 돌려준다.
// 화면, 소리, 저장, 입력 장치를 모른다. 무엇을 보여 주고 들려줄지는 사건을 받은 쪽이 정한다.
var BoardProfile = __require('game/BoardProfile').BoardProfile;
var Mahjong = __require('game/Mahjong').Mahjong;
const TIME_LOW = 5;
const MAX_STAGE = 1123;
class GameSession {
    constructor(create = () => new Mahjong()) {
        this.create = create;
        this.game = create();
    }
    /** 읽기 전용으로 쓴다. 바꾸는 일은 dispatch 로만 한다. */
    get model() { return this.game; }
    get state() { return this.game.getState(); }
    /** 최고 스테이지에서 시작하는 것이 새 게임과 다른가. */
    get canChallenge() { return this.game.getGameInfo().getHighStage() > 1; }
    dispatch(action) {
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
            case 'CHALLENGE':
                return this.moved(() => game.challengeNextStage());
            case 'WIN_CONTINUE':
                return game.isEndState() ? this.moved(() => game.idle()) : [];
            case 'HINT':
                return game.isPlayState() ? [{ t: 'hint', shown: game.updateHint() }] : [];
            case 'REMOVE':
                return game.isPlayState() ? this.remove(action.x, action.y) : [];
        }
    }
    /** 1초가 지났다. */
    tick() {
        const game = this.game;
        if (!game.isPlayState() || game.isFinishGame())
            return [];
        if (!game.tick())
            return this.moved(() => game.gameoverState());
        const time = game.getTime();
        return time <= TIME_LOW ? [{ t: 'timeLow', time }] : [];
    }
    /** 판이 비었으면 이긴 것으로 한다. 마지막 짝의 연출이 끝난 뒤에 부른다. */
    finish() {
        const game = this.game;
        const playing = game.isPlayState() || game.isPauseState();
        return playing && game.isFinishGame() ? this.moved(() => game.winState()) : [];
    }
    toJSON() { return this.game.toJSON(); }
    /** 저장을 이어받는다. 실패하면 던지고, 하던 게임은 그대로다. */
    restore(data) {
        const game = this.create();
        game.fromJSON(data);
        this.game = game;
        this.finish(); // the page was closed while the last pair was still fading out
    }
    /** 옛 앱의 기록을 이어받는다. 판은 남아 있지 않으므로 하던 스테이지의 처음부터다. */
    adopt(old) {
        const game = this.create();
        const info = game.getGameInfo();
        const stage = (n) => Math.max(1, Math.min(MAX_STAGE, n));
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
    remove(x, y) {
        const game = this.game;
        const board = game.getBoard();
        const blocks = game.previewRemovableBlocks(x, y).map(({ x, y, type }) => ({ x, y, type }));
        const expected = board.getBoard().map(row => [...row]);
        for (const b of blocks)
            expected[b.y][b.x] = 0;
        const nanheeBefore = this.hasNanhee();
        const score = game.getScore();
        const time = game.getTime();
        const hints = game.getHintCount();
        game.removeBlock(x, y);
        const events = blocks.length === 0
            ? [{ t: 'missed', x, y }]
            : [{
                    t: 'matched', x, y, blocks,
                    cleared: game.isFinishGame(),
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
    hasNanhee() {
        return this.game.getBoard().getBoard().some(row => row.includes(BoardProfile.NANHEE));
    }
    moved(change) {
        change();
        return [{ t: 'state', state: this.game.getState() }];
    }
}
//# sourceMappingURL=GameSession.js.map
  try { exports.TIME_LOW = TIME_LOW; } catch(e) {}
  try { exports.MAX_STAGE = MAX_STAGE; } catch(e) {}
  try { exports.GameSession = GameSession; } catch(e) {}
};

// --- game/Mahjong.js ---
__modules['game/Mahjong'] = function(exports) {
var Board = __require('game/Board').Board;
var GameInfo = __require('game/GameInfo').GameInfo;
var GameStateType = __require('game/GameState').GameStateType;
var BoardProfile = __require('game/BoardProfile').BoardProfile;
class Mahjong {
    constructor(gameInfo, width = BoardProfile.boardWidth, height = BoardProfile.boardHeight, blockKind = BoardProfile.blockKind, random = Math.random) {
        this.currentState = GameStateType.NONE;
        this.previousState = GameStateType.NONE;
        this.tryAgainFlag = false;
        this.observers = [];
        this.gameInfo = gameInfo ?? new GameInfo();
        this.boardWidth = width;
        this.boardHeight = height;
        this.blockKind = blockKind;
        this.board = new Board(width, height, blockKind, random);
        this.board.setPlayState(this);
        this.setState(GameStateType.IDLE);
    }
    addObserver(observer) {
        this.observers.push(observer);
    }
    removeObserver(observer) {
        this.observers = this.observers.filter(o => o !== observer);
    }
    notifyObservers() {
        for (const observer of this.observers) {
            observer(this.currentState);
        }
    }
    // PlayStateCallback implementation
    addTick(tick) {
        this.gameInfo.addTick(tick);
    }
    addHint(hint) {
        this.gameInfo.addHint(hint);
    }
    // State transitions
    play() { return this.setState(GameStateType.PLAY); }
    pause() { return this.setState(GameStateType.PAUSE); }
    winState() { return this.setState(GameStateType.END); }
    gameoverState() { return this.setState(GameStateType.GAMEOVER); }
    idle() { return this.setState(GameStateType.IDLE); }
    newGame() {
        this.tryAgainFlag = false;
        this.idle();
        this.gameInfo.setStage(1);
        this.initGame();
        return true;
    }
    challengeNextStage() {
        this.tryAgainFlag = false;
        this.idle();
        this.gameInfo.setStage(this.gameInfo.getHighStage());
        this.initGame();
        return true;
    }
    /** 그 스테이지의 새 판을 시작 화면에 놓는다. 점수와 힌트는 그대로다. */
    startAt(stage) {
        this.tryAgainFlag = false;
        this.idle();
        this.gameInfo.setStage(stage);
        this.initGame();
        return true;
    }
    resumeGame() {
        this.tryAgainFlag = true;
        return this.idle();
    }
    tryAgain() {
        this.tryAgainFlag = true;
        return this.setState(GameStateType.IDLE);
    }
    setState(newState) {
        switch (newState) {
            case GameStateType.NONE:
                this.previousState = this.currentState;
                this.currentState = GameStateType.NONE;
                break;
            case GameStateType.IDLE:
                if (this.tryAgainFlag) {
                    this.gameInfo.revert();
                    this.initGame();
                }
                else if (this.currentState === GameStateType.PAUSE || this.currentState === GameStateType.GAMEOVER) {
                    this.gameInfo.setStage(1);
                    this.initGame();
                }
                else {
                    this.gameInfo.stageUp();
                    this.initGame();
                }
                this.tryAgainFlag = false;
                this.gameInfo.initTime();
                this.previousState = this.currentState;
                this.currentState = GameStateType.IDLE;
                break;
            case GameStateType.PLAY:
                this.previousState = this.currentState;
                this.currentState = GameStateType.PLAY;
                break;
            case GameStateType.PAUSE:
                this.previousState = this.currentState;
                this.currentState = GameStateType.PAUSE;
                break;
            case GameStateType.END:
                this.gameInfo.updateHighStage();
                this.previousState = this.currentState;
                this.currentState = GameStateType.END;
                break;
            case GameStateType.GAMEOVER:
                this.previousState = this.currentState;
                this.currentState = GameStateType.GAMEOVER;
                break;
        }
        this.notifyObservers();
        return true;
    }
    initGame() {
        this.board.setStage(this.gameInfo.getStage());
    }
    // Preview which blocks would be removed (for animation), without modifying state
    previewRemovableBlocks(x, y) {
        return this.board.getRemovableBlocks(x, y);
    }
    // Game actions
    removeBlock(x, y) {
        if (this.currentState !== GameStateType.PLAY)
            return false;
        const timeLeft = this.gameInfo.getTime(); // before the match adds to it
        const result = this.board.removeBlock(x, y);
        if (this.board.needShuffle()) {
            this.board.shuffle(timeLeft);
        }
        if (result > 0) {
            this.gameInfo.addTick(result);
            const updateScore = this.gameInfo.calculatorScore(result, this.gameInfo.getTime());
            this.gameInfo.addScore(updateScore);
            return true;
        }
        else {
            this.gameInfo.tick();
        }
        return false;
    }
    updateHint() {
        if (this.currentState !== GameStateType.PLAY)
            return false;
        if (this.board.needShuffle()) {
            this.board.shuffle(this.gameInfo.getTime());
        }
        if (this.gameInfo.getHint() < 1)
            return false;
        const result = this.board.updateHint();
        if (result) {
            this.gameInfo.addHint(-1);
        }
        return result;
    }
    // Tick - called by timer
    tick() {
        return this.gameInfo.tick();
    }
    // Getters
    getState() { return this.currentState; }
    getBoard() { return this.board; }
    getGameInfo() { return this.gameInfo; }
    getStage() { return this.gameInfo.getStage(); }
    getTime() { return this.gameInfo.getTime(); }
    getScore() { return this.gameInfo.getScore(); }
    getHighScore() { return this.gameInfo.getHighScore(); }
    getHintCount() { return this.gameInfo.getHint(); }
    isFinishGame() { return this.board.isClear(); }
    isIdleState() { return this.currentState === GameStateType.IDLE; }
    isPlayState() { return this.currentState === GameStateType.PLAY; }
    isPauseState() { return this.currentState === GameStateType.PAUSE; }
    isEndState() { return this.currentState === GameStateType.END; }
    isGameoverState() { return this.currentState === GameStateType.GAMEOVER; }
    // Serialization
    toJSON() {
        return {
            gameInfo: this.gameInfo.toJSON(),
            board: this.board.toJSON(),
            state: this.currentState,
            previousState: this.previousState,
        };
    }
    fromJSON(data) {
        this.gameInfo.fromJSON(data.gameInfo);
        this.board.fromJSON(data.board);
        this.board.setPlayState(this);
        this.currentState = data.state;
        this.previousState = data.previousState;
        this.notifyObservers();
    }
}
//# sourceMappingURL=Mahjong.js.map
  try { exports.Mahjong = Mahjong; } catch(e) {}
};

// --- game/Board.js ---
__modules['game/Board'] = function(exports) {
var Block = __require('game/Block').Block;
var BoardProfile = __require('game/BoardProfile').BoardProfile;
var GAME_RULES = __require('game/BoardProfile').GAME_RULES;
var ITEM_TILES = __require('game/BoardProfile').ITEM_TILES;
var PLAIN_TILES = __require('game/BoardProfile').PLAIN_TILES;
var TILE_GAIN = __require('game/BoardProfile').TILE_GAIN;
class Board {
    constructor(w, h, blockKind, random = Math.random) {
        this.random = random;
        this.blockCount = 0;
        this.state = null;
        this.hintBlocks = [];
        this.EMPTY = 0;
        this.width = w;
        this.height = h;
        this.blockKind = blockKind;
        this.board = [];
        this.imageList = [];
        this.initVars();
        this.initBoard();
    }
    setPlayState(state) {
        this.state = state;
    }
    initVars() {
        this.board = Array.from({ length: this.height + 1 }, () => new Array(this.width + 1).fill(0));
        this.hintBlocks = [];
        this.shuffleImageList();
    }
    /**
     * 자리(1..blockKind)마다 쓸 타일을 정한다. 아이템 타일은 늘 모두 들어가고 나머지 자리만 전체 타일에서 뽑는다:
     * 타일을 아무리 더해도 아이템이 나올 확률은 그대로다. 그 밖의 번호(힌트, 난희)는 자기 자신이다.
     */
    shuffleImageList() {
        const plain = this.shuffled(PLAIN_TILES).slice(0, Math.max(0, this.blockKind - ITEM_TILES.length));
        const slots = this.shuffled([...ITEM_TILES, ...plain]).slice(0, this.blockKind);
        this.imageList = Array.from({ length: BoardProfile.NANHEE + 1 }, (_, i) => i);
        slots.forEach((tile, i) => { this.imageList[i + 1] = tile; });
    }
    shuffled(list) {
        const out = [...list];
        for (let i = out.length - 1; i > 0; i--) {
            const j = Math.floor(this.random() * (i + 1));
            [out[i], out[j]] = [out[j], out[i]];
        }
        return out;
    }
    initBoard() {
        for (let i = 0; i <= this.height; i++) {
            for (let j = 0; j <= this.width; j++) {
                this.board[i][j] = 0;
            }
        }
        this.blockCount = 0;
    }
    setStage(stage) {
        this.initBoard();
        this.shuffleImageList();
        this.hintBlocks = [];
        const blockStart = 1;
        let blockTypeRange = Math.floor(this.random() * 15) + 8 + stage;
        if (blockTypeRange > this.blockKind)
            blockTypeRange = this.blockKind;
        let loopCount = 1000;
        const maxBlockCount = Math.floor(this.width * this.height * 0.35);
        stage = stage <= maxBlockCount ? stage : maxBlockCount;
        while (stage > 0 && loopCount > 0) {
            if (this.insertBlockRange(blockStart, blockTypeRange)) {
                stage--;
                this.blockCount += 2;
            }
            loopCount--;
        }
    }
    setNanheeStage() {
        const currentCount = this.blockCount;
        this.initBoard();
        this.hintBlocks = [];
        if (this.insertBlockType(BoardProfile.NANHEE)) {
            this.blockCount += 2;
        }
        const blockStart = 1;
        const blockTypeRange = this.blockKind;
        let loopCount = 100;
        while (this.blockCount < currentCount && --loopCount > 0) {
            if (this.insertBlockRange(blockStart, blockTypeRange)) {
                this.blockCount += 2;
            }
        }
    }
    insertBlockRange(blockStart, blockTypeRange) {
        let blockType = (Math.floor(this.random() * this.blockKind) % blockTypeRange + blockStart) % this.blockKind;
        if (blockType === this.EMPTY)
            blockType = this.EMPTY + 1;
        return this.insertBlockType(blockType);
    }
    /** blockType 은 자리 번호다: 이번 판에 그 자리를 맡은 타일이 놓인다. */
    insertBlockType(blockType) {
        return this.insertPair(blockType < this.imageList.length ? this.imageList[blockType] : blockType);
    }
    insertPair(tile) {
        const MAX_LOOPCOUNT = 100;
        // 첫 타일은 왼쪽 위에만 놓는다. 그곳이 다 찼으면 빈칸을 찾는 반복이 끝나지 않는다.
        const firstW = this.width - 3, firstH = this.height - 3;
        if (!this.board.slice(0, firstH).some(row => row.slice(0, firstW).includes(this.EMPTY)))
            return false;
        let oneX = 0, oneY = 0, twoX = 0, twoY = 0;
        let loopCount = 0;
        while (loopCount < MAX_LOOPCOUNT) {
            do {
                oneX = Math.floor(this.random() * firstW);
                oneY = Math.floor(this.random() * firstH);
            } while (this.board[oneY][oneX] !== this.EMPTY);
            do {
                twoX = Math.floor(this.random() * (this.width - oneX)) + oneX;
                twoY = Math.floor(this.random() * (this.height - oneY)) + oneY;
            } while (this.board[twoY][twoX] !== this.EMPTY);
            if (!this.isClosedBlock(oneX, oneY, twoX, twoY))
                break;
            loopCount++;
        }
        if (loopCount >= MAX_LOOPCOUNT)
            return false;
        this.board[oneY][oneX] = tile;
        this.board[twoY][twoX] = tile;
        return true;
    }
    isClosedBlock(oneX, oneY, twoX, twoY) {
        return ((twoX - oneX === 1) && (twoY === oneY)) ||
            ((oneX - twoX === 1) && (twoY === oneY)) ||
            ((twoX === oneX) && (twoY - oneY === 1)) ||
            ((twoX === oneX) && (oneY - twoY === 1)) ||
            ((twoX === oneX) && (twoY === oneY));
    }
    getBoard() { return this.board; }
    getBlockCount() { return this.blockCount; }
    getWidth() { return this.width; }
    getHeight() { return this.height; }
    removeBlock(x, y) {
        const removeBlocks = this.getRemovableBlocks(x, y);
        let count = 0;
        if (removeBlocks.length > 0) {
            this.blockCount -= removeBlocks.length;
            for (const block of removeBlocks) {
                if (this.state)
                    this.processItem(block);
                this.board[block.y][block.x] = this.EMPTY;
                if (this.hintBlocks.length > 0) {
                    for (let i = 0; i < this.hintBlocks.length; i++) {
                        if (block.x === this.hintBlocks[i].x && block.y === this.hintBlocks[i].y) {
                            this.hintBlocks = [];
                            break;
                        }
                    }
                }
            }
            count += removeBlocks.length;
            if (this.hintBlocks.length > 0) {
                const hint = this.hintBlocks[0];
                if (hint.x === x && hint.y === y) {
                    this.hintBlocks = [];
                }
            }
        }
        return count;
    }
    processItem(block) {
        if (!this.state)
            return;
        const gain = TILE_GAIN[block.type];
        if (!gain)
            return;
        if (gain.hint > 0)
            this.state.addHint(gain.hint);
        if (gain.time > 0)
            this.state.addTick(gain.time);
    }
    isClear() { return this.blockCount === 0; }
    getHint() {
        if (this.hintBlocks.length === 0)
            return null;
        return this.hintBlocks[0];
    }
    getHintBlocks() { return this.hintBlocks; }
    updateHint() {
        if (this.hintBlocks.length > 0)
            return false;
        for (let i = 0; i < this.height; i++) {
            for (let j = 0; j < this.width; j++) {
                const blocks = this.getRemovableBlocks(j, i);
                if (blocks.length > 0) {
                    this.hintBlocks = [];
                    for (const block of blocks) {
                        this.hintBlocks.push(block.clone());
                    }
                    this.hintBlocks.unshift(new Block(j, i));
                    return true;
                }
            }
        }
        return false;
    }
    needShuffle() {
        return !this.isClear() && !this.isRemovable();
    }
    /** 막힌 판을 다시 놓는다. timeLeft 는 막히기 직전에 남아 있던 시간(초). */
    shuffle(timeLeft = Infinity) {
        const currentCount = this.blockCount;
        let maxCount = 100;
        if (currentCount <= GAME_RULES.nanheeAt) {
            this.setNanheeStage();
            return true;
        }
        while (!this.isRemovable() && maxCount > 0) {
            this.setStage(Math.floor(currentCount / 2));
            this.addExtraPair(timeLeft <= GAME_RULES.rescueTime);
            maxCount--;
        }
        return maxCount > 0;
    }
    /** 덤으로 한 쌍. 급할 때는 진짜 시간 타일, 아니면 이번 판의 그림 하나다. */
    addExtraPair(rescue) {
        if (rescue ? this.insertPair(BoardProfile.SMALL_TIMER) : this.insertBlockType(BoardProfile.SMALL_TIMER)) {
            this.blockCount += 2;
        }
    }
    isRemovable() {
        for (let i = 0; i < this.height; i++) {
            for (let j = 0; j < this.width; j++) {
                const blocks = this.getRemovableBlocks(j, i);
                if (blocks.length > 0)
                    return true;
            }
        }
        return false;
    }
    getRemovableBlocks(x, y) {
        const removableBlocks = [];
        if (x < 0 || x >= this.width || y < 0 || y >= this.height)
            return removableBlocks;
        if (this.board[y][x] !== this.EMPTY)
            return removableBlocks;
        const north = new Block();
        const west = new Block();
        const south = new Block();
        const east = new Block();
        // Search East
        for (let i = x, far = 0; i < this.width; i++, far++) {
            if (this.board[y][i] !== this.EMPTY) {
                east.set(this.board[y][i], i, y, far);
                break;
            }
        }
        // Search West
        for (let i = x, far = 0; i >= 0; i--, far++) {
            if (this.board[y][i] !== this.EMPTY) {
                west.set(this.board[y][i], i, y, far);
                break;
            }
        }
        // Search North
        for (let j = y, far = 0; j >= 0; j--, far++) {
            if (this.board[j][x] !== this.EMPTY) {
                north.set(this.board[j][x], x, j, far);
                break;
            }
        }
        // Search South
        for (let j = y, far = 0; j < this.height; j++, far++) {
            if (this.board[j][x] !== this.EMPTY) {
                south.set(this.board[j][x], x, j, far);
                break;
            }
        }
        // Match pairs
        if (north.type !== this.EMPTY) {
            if (north.type === east.type) {
                removableBlocks.push(north.clone(), east.clone());
                east.type = this.EMPTY;
            }
            else if (north.type === south.type) {
                removableBlocks.push(north.clone(), south.clone());
                south.type = this.EMPTY;
            }
            else if (north.type === west.type) {
                removableBlocks.push(north.clone(), west.clone());
                west.type = this.EMPTY;
            }
        }
        if (east.type !== this.EMPTY) {
            if (east.type === south.type) {
                removableBlocks.push(east.clone(), south.clone());
                south.type = this.EMPTY;
            }
            else if (east.type === west.type) {
                removableBlocks.push(east.clone(), west.clone());
                west.type = this.EMPTY;
            }
        }
        if (south.type !== this.EMPTY) {
            if (south.type === west.type) {
                removableBlocks.push(south.clone(), west.clone());
                west.type = this.EMPTY;
            }
        }
        return removableBlocks;
    }
    // Serialization for save/load
    toJSON() {
        return {
            width: this.width,
            height: this.height,
            board: this.board.map(row => [...row]),
            blockCount: this.blockCount,
            blockKind: this.blockKind,
        };
    }
    fromJSON(data) {
        this.width = data.width;
        this.height = data.height;
        this.blockCount = data.blockCount;
        this.blockKind = data.blockKind;
        this.board = data.board.map((row) => [...row]);
        this.hintBlocks = [];
    }
}
//# sourceMappingURL=Board.js.map
  try { exports.Board = Board; } catch(e) {}
};

// --- game/Block.js ---
__modules['game/Block'] = function(exports) {
class Block {
    constructor(xOrBlock, y) {
        this.type = 0;
        this.x = 0;
        this.y = 0;
        this.far = 0;
        if (xOrBlock === undefined) {
            // default
        }
        else if (typeof xOrBlock === 'object') {
            this.type = xOrBlock.type;
            this.x = xOrBlock.x;
            this.y = xOrBlock.y;
            this.far = xOrBlock.far;
        }
        else {
            this.x = xOrBlock;
            this.y = y ?? 0;
        }
    }
    set(type, x, y, far) {
        this.type = type;
        this.x = x;
        this.y = y;
        this.far = far ?? 0;
    }
    clone() {
        const b = new Block();
        b.type = this.type;
        b.x = this.x;
        b.y = this.y;
        b.far = this.far;
        return b;
    }
}
//# sourceMappingURL=Block.js.map
  try { exports.Block = Block; } catch(e) {}
};

// --- game/GameInfo.js ---
__modules['game/GameInfo'] = function(exports) {
var GAME_RULES = __require('game/BoardProfile').GAME_RULES;
class GameInfo {
    constructor() {
        this.score = 0;
        this.highScore = 0;
        this.previousScore = 0;
        this.highState = 1;
        this.stage = 0;
        this.DEFAULT_HINT = GAME_RULES.firstHints;
        this.MAX_HINT = GAME_RULES.maxHints;
        this.MAX_SCORE = 99999999;
        this.previousHint = 0;
        this.hint = 0;
        this.MAX_TIME = GAME_RULES.maxTime;
        this.MAX_STAGE = 1123;
        this.time = 0;
        this.score = 0;
        this.highScore = 0;
        this.previousScore = 0;
        this.stage = 0;
        this.highState = 1;
        this.previousHint = 0;
        this.hint = this.DEFAULT_HINT;
        this.time = this.MAX_TIME; // BUG FIX: was MAX_TIME+1 in Android
    }
    init() {
        this.score = 0;
        this.previousScore = 0;
        this.hint = this.DEFAULT_HINT;
        this.time = this.MAX_TIME; // BUG FIX: was MAX_TIME+1
    }
    getHighStage() { return this.highState; }
    setHighStage(stage) {
        if (stage > this.MAX_STAGE)
            stage = this.MAX_STAGE;
        this.highState = stage;
        return true;
    }
    updateHighStage() {
        if ((this.stage + 1) > this.highState) {
            this.highState = this.stage + 1;
            if (this.highState > this.MAX_STAGE)
                this.highState = this.MAX_STAGE;
        }
    }
    getStage() { return this.stage; }
    setStage(newStage) {
        newStage = newStage < 1 ? 1 : newStage;
        this.stage = newStage > this.MAX_STAGE ? this.MAX_STAGE : newStage;
        if (newStage === 1) {
            this.init();
        }
        else {
            this.backup();
        }
        this.stage = newStage;
    }
    stageUp() {
        this.stage = (this.stage + 1) % (this.MAX_STAGE + 1);
        if ((this.stage % 3) === 2) {
            this.addHint(1);
        }
        else if (this.stage > 15) {
            this.addHint(Math.floor(this.stage / 10));
        }
        this.backup();
    }
    addScore(score) {
        this.score += score;
        this.score = this.score > this.MAX_SCORE ? this.MAX_SCORE : this.score;
        this.updateHighScore();
        return this.score;
    }
    setScore(score) { this.score = score; return true; }
    setHighScore(score) {
        score = score > this.MAX_SCORE ? this.MAX_SCORE : score;
        this.highScore = score;
        return true;
    }
    updateHighScore() {
        if (this.score > this.highScore)
            this.highScore = this.score;
    }
    getScore() { return this.score; }
    getHighScore() { return this.highScore; }
    // BUG FIX: Android version always returned 0. Now gives actual score.
    calculatorScore(removedBlockCount, time) {
        return removedBlockCount * GAME_RULES.pointsPerTile + time * GAME_RULES.pointsPerSecond;
    }
    revert() {
        this.score = this.previousScore;
        this.hint = this.previousHint;
    }
    backup() {
        this.previousScore = this.score;
        this.previousHint = this.hint;
    }
    getHint() { return this.hint; }
    setHint(hint) {
        if (hint < 0)
            return 0;
        this.hint = hint >= this.MAX_HINT ? this.MAX_HINT : hint;
        return this.hint;
    }
    addHint(h) {
        this.hint += h;
        this.hint = this.hint > this.MAX_HINT ? this.MAX_HINT : this.hint;
        this.hint = this.hint < 0 ? 0 : this.hint;
        return this.hint;
    }
    getTime() { return this.time; }
    setMaxTime(newMaxTime) {
        this.MAX_TIME = newMaxTime;
        return this.MAX_TIME;
    }
    addTick(t) {
        if (t < 0)
            return false;
        if (this.time < GAME_RULES.lowTime) {
            this.time += GAME_RULES.lowTimeGain;
            return true;
        }
        this.time += t;
        if (this.time > this.MAX_TIME) {
            this.time = this.MAX_TIME;
            return true;
        }
        return this.time > 0;
    }
    tick() {
        this.time--;
        this.time = this.time < 0 ? 0 : this.time;
        return this.time > 0;
    }
    initTime() {
        this.time = this.MAX_TIME; // BUG FIX: was MAX_TIME+1
    }
    // For serialization (save/load)
    toJSON() {
        return {
            score: this.score,
            highScore: this.highScore,
            previousScore: this.previousScore,
            highState: this.highState,
            stage: this.stage,
            previousHint: this.previousHint,
            hint: this.hint,
            time: this.time,
        };
    }
    fromJSON(data) {
        this.score = data.score ?? 0;
        this.highScore = data.highScore ?? 0;
        this.previousScore = data.previousScore ?? 0;
        this.highState = data.highState ?? 1;
        this.stage = data.stage ?? 0;
        this.previousHint = data.previousHint ?? 0;
        this.hint = data.hint ?? this.DEFAULT_HINT;
        this.time = data.time ?? this.MAX_TIME;
    }
}
//# sourceMappingURL=GameInfo.js.map
  try { exports.GameInfo = GameInfo; } catch(e) {}
};

// --- game/GameState.js ---
__modules['game/GameState'] = function(exports) {
const GameStateType = {
    NONE: 0,
    IDLE: 1,
    PLAY: 2,
    PAUSE: 3,
    END: 4,
    GAMEOVER: 5,
};
//# sourceMappingURL=GameState.js.map
  try { exports.GameStateType = GameStateType; } catch(e) {}
};

// --- help/HelpBook.js ---
__modules['help/HelpBook'] = function(exports) {
// 도움말의 배치와 그리기(mahjong 의 helpview.ts 를 본떴다).
// 글자는 화면이 허락하는 한 크게 놓는다. 읽을 만한 크기로 다 들어가지 않으면 글자를 줄이지 않고 쪽을 몇 장면으로 나눈다.
// 낮고 넓은 화면에서는 책을 펼친 것처럼 두 단으로 놓는다. 스크롤은 없다.
var Board = __require('game/Board').Board;
var BoardProfile = __require('game/BoardProfile').BoardProfile;
var roundRect = __require('ui/paint').roundRect;
var BOARD_TILES = __require('help/pages').BOARD_TILES;
var HELP_PAGES = __require('help/pages').HELP_PAGES;
const SCALES = [2, 1.8, 1.6, 1.45, 1.3, 1.2, 1.1, 1, 0.94, 0.88, 0.82];
/** 장면을 더 나눌 수 없을 때만 쓰는 작은 글자. */
const LAST_RESORT = [0.75, 0.68, 0.6];
const MOST_SCENES = 6;
const COLUMN_GAP = 20;
const PAPER = '#f2eee3', INK = '#20233f', CREAM = '#fff6d6', EDGE = '#1d2150', SLATE = '#2b3050';
const fontOf = (px, bold) => `${bold ? 'bold ' : ''}${px}px sans-serif`;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
/** 띄어쓰기에서 줄을 바꾼다. 한 낱말이 줄보다 길면 글자에서 끊는다. */
function wrap(text, width, px, bold, measure) {
    const out = [];
    for (const para of text.split('\n')) {
        let line = '';
        for (let word of para.split(' ')) {
            const joined = line ? `${line} ${word}` : word;
            if (measure(joined, px, bold) <= width) {
                line = joined;
                continue;
            }
            if (line)
                out.push(line);
            while (word.length > 1 && measure(word, px, bold) > width) {
                let n = word.length - 1;
                while (n > 1 && measure(word.slice(0, n), px, bold) > width)
                    n--;
                out.push(word.slice(0, n));
                word = word.slice(n);
            }
            line = word;
        }
        out.push(line);
    }
    return out;
}
/** 그 그림에서 누르면 사라지는 타일들. 진짜 규칙으로 센다. */
function solve(fig) {
    const b = new Board(fig.rows[0].length, fig.rows.length, BoardProfile.blockKind);
    const grid = b.getBoard();
    fig.rows.forEach((r, y) => [...r].forEach((c, x) => { grid[y][x] = BOARD_TILES[c] ?? 0; }));
    return b.getRemovableBlocks(...fig.tap).map(({ x, y }) => ({ x, y }));
}
function write(ctx, s, x, y, px, bold, color, align = 'left') {
    ctx.font = fontOf(px, bold);
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillText(s, x, y);
}
class HelpBook {
    constructor(measure, pages = HELP_PAGES) {
        this.measure = measure;
        this.pages = pages;
        /** 닫혀 있으면 null, 0 은 목차, 1부터 쪽. */
        this.page = null;
        this.scene = 0;
        this.fits = new Map();
        this.cuts = new Map();
    }
    get isOpen() { return this.page !== null; }
    get at() { return { page: this.page ?? 0, scene: this.scene }; }
    open() { this.go(0); }
    close() { this.page = null; }
    go(page) { this.page = clamp(page, 0, this.pages.length); this.scene = 0; }
    /** 한 장면 넘긴다. 첫 쪽의 앞은 목차다. */
    turn(d, w, h) {
        const page = this.page ?? 0;
        const scenes = this.scenesOf(page, w, h).length;
        const scene = Math.min(this.scene, scenes - 1) + d;
        if (page > 0 && scene >= 0 && scene < scenes) {
            this.scene = scene;
            return;
        }
        if (page + d < 0 || page + d > this.pages.length)
            return;
        this.page = page + d;
        this.scene = d > 0 ? 0 : Math.max(0, this.scenesOf(this.page, w, h).length - 1);
    }
    /** 그 크기의 화면에서 쪽(1부터)의 장면들. */
    scenesOf(page, w, h) {
        if (page < 1)
            return [];
        const { bodyW, bodyH } = this.box(w, h);
        const key = `${page}|${bodyW}|${bodyH}`;
        let hit = this.cuts.get(key);
        if (!hit) {
            hit = this.cut(this.pages[page - 1], bodyW, bodyH);
            if (this.cuts.size > 100)
                this.cuts.clear();
            this.cuts.set(key, hit);
        }
        return hit;
    }
    /** 장면 하나가 놓인 모습과 쓸 수 있는 높이. */
    fitted(scene, w, h) {
        const { bodyW, bodyH } = this.box(w, h);
        return { fit: this.fit(scene, bodyW, bodyH), room: bodyH };
    }
    buttons(w, h) {
        if (this.page === null)
            return [];
        const b = this.box(w, h);
        const bh = b.low ? 38 : 48;
        const y = b.y + b.h - bh - (b.low ? 8 : 12);
        const gap = 8;
        const line = (list) => {
            const bw = (b.bodyW - gap * (list.length - 1)) / list.length;
            return list.map(([id, text, command, primary], i) => ({ id, text, command, primary, x: b.bodyX + i * (bw + gap), y, w: bw, h: bh }));
        };
        if (this.page === 0) {
            return [
                ...this.contents(b),
                ...line([['help-close', '닫기', { type: 'HELP', to: 'close' }], ['help-next', '처음부터 읽기', { type: 'HELP', to: 'next' }, true]]),
            ];
        }
        const last = this.page === this.pages.length && this.scene >= this.scenesOf(this.page, w, h).length - 1;
        const close = ['help-close', '닫기', { type: 'HELP', to: 'close' }, last];
        return line([
            ['help-prev', '이전', { type: 'HELP', to: 'prev' }],
            ['help-list', '목차', { type: 'HELP', to: 'contents' }],
            ...(last ? [close] : [close, ['help-next', '다음', { type: 'HELP', to: 'next' }, true]]),
        ]);
    }
    draw(ctx, w, h, art) {
        if (this.page === null)
            return;
        const b = this.box(w, h);
        ctx.save();
        roundRect(ctx, b.x, b.y, b.w, b.h, 16);
        ctx.fillStyle = PAPER;
        ctx.fill();
        ctx.strokeStyle = EDGE;
        ctx.lineWidth = 3;
        ctx.stroke();
        const titleY = b.y + (b.low ? 20 : 28);
        const page = this.page ? this.pages[this.page - 1] : null;
        write(ctx, page ? page.title : '도움말', w / 2, titleY, b.low ? 18 : 22, true, INK, 'center');
        if (page) {
            const scenes = this.scenesOf(this.page, w, h);
            const at = Math.min(this.scene, scenes.length - 1);
            const sub = scenes.length > 1 ? `-${at + 1}` : '';
            write(ctx, `${this.page}${sub} / ${this.pages.length}`, b.x + b.w - 16, titleY, 13, false, '#5b5f7d', 'right');
            const fit = this.fit(scenes[at], b.bodyW, b.bodyH);
            const top = b.bodyY + Math.max(0, (b.bodyH - fit.h) / 2.6);
            for (const op of fit.ops)
                op({ ctx, art }, b.bodyX, top);
            if (fit.cols === 2) {
                ctx.fillStyle = 'rgba(29, 33, 80, 0.15)';
                ctx.fillRect(b.bodyX + b.bodyW / 2 - 0.5, b.bodyY, 1, b.bodyH);
            }
        }
        for (const btn of this.buttons(w, h))
            this.drawButton(ctx, btn);
        ctx.restore();
    }
    // ── 창과 단추 ──
    box(w, h) {
        const low = h < 520;
        const bw = Math.min(w - 12, 1000);
        const bh = Math.min(h - 12, 1400);
        const x = Math.round((w - bw) / 2);
        const y = Math.round((h - bh) / 2);
        const head = low ? 38 : 52;
        const foot = low ? 54 : 74;
        return { x, y, w: bw, h: bh, low, bodyX: x + 14, bodyY: y + head, bodyW: bw - 28, bodyH: bh - head - foot };
    }
    /** 목차의 줄들. 누를 만한 높이가 되도록 칸을 나눈다. */
    contents(b) {
        const n = this.pages.length;
        let cols = 1;
        while (b.bodyH / Math.ceil(n / cols) < 42 && cols < 3)
            cols++;
        const rows = Math.ceil(n / cols);
        const step = Math.min(76, b.bodyH / rows);
        const bw = (b.bodyW - 8 * (cols - 1)) / cols;
        const top = b.bodyY + (b.bodyH - step * rows) / 2;
        return this.pages.map((p, i) => ({
            id: `help-page-${i + 1}`, text: `${i + 1}. ${p.title}`, command: { type: 'HELP', to: i + 1 },
            x: b.bodyX + Math.floor(i / rows) * (bw + 8), y: top + (i % rows) * step, w: bw, h: step - 8,
        }));
    }
    drawButton(ctx, b) {
        const entry = b.id.startsWith('help-page');
        roundRect(ctx, b.x, b.y, b.w, b.h, Math.min(10, b.h / 3));
        ctx.fillStyle = b.primary ? '#17745d' : entry ? '#1a6150' : '#5d6a72';
        ctx.fill();
        const text = b.text ?? '';
        let px = clamp(b.h * 0.42, 13, 22);
        while (px > 10 && this.measure(text, px, true) > b.w - 12)
            px--;
        write(ctx, text, entry ? b.x + 16 : b.x + b.w / 2, b.y + b.h / 2 + 1, px, true, '#fff', entry ? 'left' : 'center');
    }
    // ── 배치 ──
    /** 모든 장면이 읽을 만한 크기로 들어가는 가장 적은 수로 나눈다. 가장 높은 장면이 가장 낮아지는 자리에서 끊는다. */
    cut(page, w, h) {
        const readable = (p) => this.fit(p, w, h).k >= SCALES[SCALES.length - 1];
        let out = [page];
        const heights = page.blocks.map(b => this.parts([b], w >= 560 ? (w - COLUMN_GAP) / 2 : w, SCALES[SCALES.length - 1])[0].h + 8);
        for (let n = 1; n <= Math.min(MOST_SCENES, page.blocks.length); n++) {
            out = this.split(heights, n).map(([from, to]) => ({ title: page.title, blocks: page.blocks.slice(from, to) }));
            if (out.every(readable))
                break;
        }
        return out;
    }
    split(heights, n) {
        const fill = (most) => {
            const at = [0];
            let sum = 0;
            heights.forEach((v, i) => { if (sum && sum + v > most) {
                at.push(i);
                sum = 0;
            } sum += v; });
            return at;
        };
        let lo = Math.max(...heights);
        let hi = heights.reduce((a, b) => a + b, 0);
        while (hi - lo > 1) {
            const mid = (lo + hi) / 2;
            if (fill(mid).length <= n)
                hi = mid;
            else
                lo = mid;
        }
        const at = fill(hi);
        return at.map((from, i) => [from, at[i + 1] ?? heights.length]);
    }
    fit(page, w, h) {
        const key = `${this.pages.findIndex(p => p.title === page.title)}|${page.blocks.length}|${JSON.stringify(page.blocks[0])}|${w}|${h}`;
        const hit = this.fits.get(key);
        if (hit)
            return hit;
        let out = null;
        for (const k of [...SCALES, ...LAST_RESORT]) {
            for (const cols of w >= 560 && page.blocks.length > 1 ? [1, 2] : [1]) {
                const cw = cols === 1 ? Math.min(w, 430 * k + 200) : (w - COLUMN_GAP) / 2;
                const s = this.stack(this.parts(page.blocks, cw, k), cols, cw, 9 * k);
                if (s.h > h && k !== LAST_RESORT[LAST_RESORT.length - 1])
                    continue;
                const dx = cols === 1 ? (w - cw) / 2 : 0;
                out = { h: s.h, k, cols, ops: s.ops.map((op) => (pen, x, y) => op(pen, x + dx, y)) };
                break;
            }
            if (out)
                break;
        }
        if (this.fits.size > 200)
            this.fits.clear();
        this.fits.set(key, out);
        return out;
    }
    stack(parts, cols, w, gap) {
        const tall = (list) => list.reduce((a, p) => a + p.h, 0) + gap * Math.max(0, list.length - 1);
        const ops = [];
        const put = (list, dx) => {
            let y = 0;
            for (const p of list) {
                const at = y;
                for (const op of p.ops)
                    ops.push((pen, ox, oy) => op(pen, ox + dx, oy + at));
                y += p.h + gap;
            }
        };
        if (cols === 1) {
            put(parts, 0);
            return { ops, h: tall(parts) };
        }
        const height = (c) => Math.max(tall(parts.slice(0, c)), tall(parts.slice(c)));
        let cut = 1;
        for (let c = 2; c < parts.length; c++)
            if (height(c) < height(cut))
                cut = c;
        put(parts.slice(0, cut), 0);
        put(parts.slice(cut), w + COLUMN_GAP);
        return { ops, h: height(cut) };
    }
    parts(blocks, w, k) {
        return blocks.map(b => (b.k === 'say' ? this.talk(b.face, b.text, w, k) : b.k === 'table' ? this.table(b.rows, w, k) : this.figures(b.figs, w, k)));
    }
    /** 한 사람과 말풍선 하나. 지희는 왼쪽, 보희는 오른쪽. */
    talk(face, text, w, k) {
        const left = face.startsWith('jihee');
        const px = 15.5 * k, lineH = 22 * k, person = 84 * k, col = person * 0.86, tail = 11 * k, padX = 13 * k, padY = 10 * k;
        const room = w - col - tail - 4 * k;
        const lines = wrap(text, room - padX * 2, px, false, this.measure);
        const bw = Math.min(room, Math.max(...lines.map(l => this.measure(l, px, false))) + padX * 2 + 2);
        const bh = lines.length * lineH + padY * 2;
        const h = Math.max(person, bh);
        const bx = left ? col + tail + 2 * k : w - col - tail - 2 * k - bw;
        const by = bh < person ? (h - bh) * 0.45 : 0;
        return { h, ops: [({ ctx, art }, ox, oy) => {
                    const img = art.face(face);
                    if (img) {
                        const s = Math.min(person / img.naturalHeight, (col + 6 * k) / img.naturalWidth);
                        const iw = img.naturalWidth * s, ih = img.naturalHeight * s;
                        ctx.drawImage(img, ox + (left ? col / 2 : w - col / 2) - iw / 2, oy + h - ih, iw, ih);
                    }
                    // 꼬리는 얼굴 높이를 가리킨다
                    const x = ox + bx, y = oy + by, r = Math.min(15 * k, bh / 2);
                    const ty = clamp(oy + h - person * 0.62, y + r + tail * 0.5, Math.max(y + r + tail * 0.5, y + bh - r - tail * 0.2));
                    const edge = left ? x : x + bw, tip = left ? x - tail : x + bw + tail, inner = left ? edge + 2 : edge - 2;
                    roundRect(ctx, x, y, bw, bh, r);
                    ctx.fillStyle = left ? CREAM : '#fff';
                    ctx.fill();
                    ctx.strokeStyle = EDGE;
                    ctx.lineWidth = 2;
                    ctx.lineJoin = 'round';
                    ctx.stroke();
                    ctx.beginPath();
                    ctx.moveTo(inner, ty - tail * 0.5);
                    ctx.lineTo(tip, ty + tail * 0.7);
                    ctx.lineTo(inner, ty + tail * 0.35);
                    ctx.fill();
                    ctx.beginPath();
                    ctx.moveTo(edge, ty - tail * 0.5);
                    ctx.lineTo(tip, ty + tail * 0.7);
                    ctx.lineTo(edge, ty + tail * 0.35);
                    ctx.stroke();
                    lines.forEach((l, i) => write(ctx, l, x + padX, y + padY + (i + 0.5) * lineH, px, false, INK));
                }] };
    }
    table(rows, w, k) {
        const px = 14 * k, lineH = 19 * k, pad = 9 * k, n = rows[0].length;
        const first = Math.min(w * 0.42, Math.max(...rows.map(r => this.measure(r[0], px, true))) + pad);
        const rest = (w - first - pad * 2) / (n - 1);
        const header = rows[0][0] === '';
        let y = 0;
        const laid = rows.map((r, i) => {
            const cells = r.map((c, j) => wrap(c, (j ? rest : first) - pad, px, !j || (header && !i), this.measure));
            const h = Math.max(...cells.map(c => c.length)) * lineH + 9 * k;
            const at = y;
            y += h;
            return { cells, h, at, bold: header && !i };
        });
        return { h: y, ops: [({ ctx }, ox, oy) => {
                    laid.forEach((r, i) => {
                        ctx.fillStyle = i % 2 ? '#e4deca' : '#fff';
                        ctx.fillRect(ox, oy + r.at, w, r.h);
                        r.cells.forEach((lines, j) => lines.forEach((l, m) => write(ctx, l, ox + pad + (j ? first + (j - 1) * rest : 0), oy + r.at + r.h / 2 + (m - (lines.length - 1) / 2) * lineH, px, !j || r.bold, INK)));
                    });
                    ctx.strokeStyle = EDGE;
                    ctx.lineWidth = 1.5;
                    ctx.strokeRect(ox, oy, w, y);
                }] };
    }
    /** 그림 줄: 어두운 판 위에 나란히. 폭이 모자라면 다음 줄로 넘긴다. */
    figures(figs, w, k) {
        const px = 13 * k, lineH = 17 * k, pad = 10 * k, gap = 14 * k;
        const items = figs.map((f) => {
            const cell = (f.k === 'board' ? 27 : 46) * k;
            const fw = f.k === 'board' ? cell * f.rows[0].length : cell;
            const fh = f.k === 'board' ? cell * f.rows.length : cell;
            const lines = f.label.split('\n');
            const sign = f.k === 'board' ? 20 * k : 0;
            const wide = Math.max(fw, ...lines.map((l, i) => this.measure(l, px, true) + (i ? 0 : sign)));
            return { f, cell, fw, fh, lines, sign, wide, h: fh + 5 * k + lines.length * lineH };
        });
        const lines = [[]];
        let used = 0;
        for (const it of items) {
            if (used && used + gap + it.wide > w - pad * 2) {
                lines.push([]);
                used = 0;
            }
            lines[lines.length - 1].push(it);
            used += (used ? gap : 0) + it.wide;
        }
        const ops = [];
        let y = pad;
        for (const line of lines) {
            const total = line.reduce((a, it) => a + it.wide, 0) + gap * (line.length - 1);
            let x = (w - total) / 2;
            for (const it of line) {
                const cx = x + it.wide / 2, top = y;
                ops.push((pen, ox, oy) => {
                    drawFig(pen, it.f, ox + cx - it.fw / 2, oy + top, it.cell);
                    it.lines.forEach((l, i) => {
                        const ly = oy + top + it.fh + 5 * k + (i + 0.5) * lineH;
                        const shift = i ? 0 : it.sign / 2;
                        write(pen.ctx, l, ox + cx + shift, ly, px, true, '#fff', 'center');
                        if (!i && it.f.k === 'board')
                            drawMark(pen.ctx, it.f.mark, ox + cx + shift - this.measure(l, px, true) / 2 - it.sign / 2, ly, 6.5 * k);
                    });
                });
                x += it.wide + gap;
            }
            y += Math.max(...line.map(it => it.h)) + 8 * k;
        }
        const h = y - 8 * k + pad * 0.7;
        return { h, ops: [({ ctx }, ox, oy) => {
                    roundRect(ctx, ox, oy, w, h, 12 * k);
                    ctx.fillStyle = SLATE;
                    ctx.fill();
                }, ...ops] };
    }
}
function drawFig({ ctx, art }, f, x, y, cell) {
    if (f.k === 'tile') {
        ctx.drawImage(art.block(0), x, y, cell, cell);
        ctx.drawImage(art.block(f.id), x, y, cell, cell);
        return;
    }
    if (f.k === 'button') {
        const img = art.button(f.id);
        if (img)
            ctx.drawImage(img, x, y, cell, cell);
        return;
    }
    f.rows.forEach((r, j) => [...r].forEach((c, i) => {
        ctx.drawImage(art.block(0), x + i * cell, y + j * cell, cell, cell);
        if (BOARD_TILES[c])
            ctx.drawImage(art.block(BOARD_TILES[c]), x + i * cell, y + j * cell, cell, cell);
    }));
    const mid = (v) => (v + 0.5) * cell;
    const [tx, ty] = f.tap;
    ctx.strokeStyle = '#7fe7ff';
    ctx.lineWidth = Math.max(2, cell * 0.1);
    ctx.lineCap = 'round';
    for (const t of solve(f)) {
        // 그림을 가리지 않게 타일의 앞에서 멈춘다
        const dx = Math.sign(t.x - tx), dy = Math.sign(t.y - ty);
        ctx.beginPath();
        ctx.moveTo(x + mid(tx), y + mid(ty));
        ctx.lineTo(x + mid(t.x - dx * 0.45), y + mid(t.y - dy * 0.45));
        ctx.stroke();
    }
    // 누르는 칸
    ctx.strokeStyle = '#ffd23c';
    ctx.strokeRect(x + tx * cell + 1, y + ty * cell + 1, cell - 2, cell - 2);
    ctx.beginPath();
    ctx.arc(x + mid(tx), y + mid(ty), cell * 0.2, 0, Math.PI * 2);
    ctx.fillStyle = '#ffd23c';
    ctx.fill();
}
function drawMark(ctx, mark, x, y, r) {
    ctx.lineWidth = r * 0.45;
    ctx.lineCap = 'round';
    ctx.beginPath();
    if (mark === 'ok') {
        ctx.strokeStyle = '#6fe08a';
        ctx.arc(x, y, r * 0.8, 0, Math.PI * 2);
    }
    else {
        const d = r * 0.65;
        ctx.strokeStyle = '#ff7b7b';
        ctx.moveTo(x - d, y - d);
        ctx.lineTo(x + d, y + d);
        ctx.moveTo(x + d, y - d);
        ctx.lineTo(x - d, y + d);
    }
    ctx.stroke();
}
//# sourceMappingURL=HelpBook.js.map
  try { exports.SCALES = SCALES; } catch(e) {}
  try { exports.LAST_RESORT = LAST_RESORT; } catch(e) {}
  try { exports.MOST_SCENES = MOST_SCENES; } catch(e) {}
  try { exports.COLUMN_GAP = COLUMN_GAP; } catch(e) {}
  try { exports.PAPER = PAPER; } catch(e) {}
  try { exports.fontOf = fontOf; } catch(e) {}
  try { exports.clamp = clamp; } catch(e) {}
  try { exports.wrap = wrap; } catch(e) {}
  try { exports.solve = solve; } catch(e) {}
  try { exports.write = write; } catch(e) {}
  try { exports.HelpBook = HelpBook; } catch(e) {}
  try { exports.drawFig = drawFig; } catch(e) {}
  try { exports.drawMark = drawMark; } catch(e) {}
};

// --- help/pages.js ---
__modules['help/pages'] = function(exports) {
// ── 말풍선 도움말 ─────────────────────────────────────────────────────────
// 처음 하는 지희가 묻고 보희가 알려 준다. 도움말은 데이터다: 쪽마다 한마디(say), 그림 줄(row), 표(table)가 차례로 있다.
// 배치와 그리기는 HelpBook.ts 가 한다. 숫자는 게임의 상수에서 가져오고, ○/✕ 는 진짜 규칙으로 확인한다(Help.test.ts).
var ADDED_MAX = __require('character/roster').ADDED_MAX;
var COMBO_MS = __require('fx/Combo').COMBO_MS;
var BoardProfile = __require('game/BoardProfile').BoardProfile;
var R = __require('game/BoardProfile').GAME_RULES;
var TILE_GAIN = __require('game/BoardProfile').TILE_GAIN;
const FACES = [
    'jihee_ask', 'jihee_pad', 'jihee_wow', 'jihee_good', 'bohee_book', 'bohee_tip', 'bohee_happy', 'bohee_think',
];
/** 작은 판에 쓰는 타일: 바나나, 수박, 고양이, 문어. */
const BOARD_TILES = { b: 70, w: 68, c: 80, o: 90 };
const say = (face, text) => ({ k: 'say', face, text });
const row = (...figs) => ({ k: 'row', figs });
const table = (...rows) => ({ k: 'table', rows });
const board = (mark, label, tap, ...rows) => ({ k: 'board', rows, tap, mark, label });
const tile = (id, label) => ({ k: 'tile', id, label });
const { MASTER_CHO, HINT_TILE, SMALL_TIMER, BIG_TIMER, NANHEE } = BoardProfile;
const gain = (id) => {
    const { time, hint } = TILE_GAIN[id];
    return [time ? `시간 +${time}초` : '', hint ? `힌트 +${hint}` : ''].filter(Boolean).join('\n');
};
const HELP_PAGES = [
    { title: '어떤 게임이야?', blocks: [
            say('jihee_ask', '처음 해 봐. 같은 그림 두 개를 차례로 누르면 돼?'),
            say('bohee_tip', '아니, 그림 말고 빈칸을 눌러! 그 칸에서 위·아래·왼쪽·오른쪽으로 쭉 가다가 처음 만나는 그림끼리 같으면 사라져.'),
            row(board('ok', '빈칸을 누르면\n바나나 둘이 사라져', [2, 1], '..w..', 'b...b', '.....', '..c..')),
            say('jihee_wow', '아하, 두 그림 사이의 빈칸을 찾는 거구나!'),
            say('bohee_happy', `맞아. 시간 ${R.maxTime}초 안에 판을 모두 비우면 이겨. 그러면 다음 스테이지로 가.`),
        ] },
    { title: '될까, 안 될까?', blocks: [
            say('jihee_ask', '꼭 한 줄에 있어야 해?'),
            say('bohee_tip', '아니야. 누른 칸에서 만나기만 하면 꺾여 있어도 돼. 셋이나 넷이 한꺼번에 사라지기도 해.'),
            row(board('ok', '꺾여도 돼', [0, 2], 'b..', '...', '..b'), board('ok', '셋도 한꺼번에', [1, 2], '.b.', '...', 'b.b'), board('ok', '두 쌍도 한꺼번에', [1, 1], '.w.', 'b.b', '.w.')),
            row(board('no', '사이에 다른\n그림이 있어', [1, 1], '...', 'bwb', '...'), board('no', '비스듬히는\n안 돼', [1, 1], 'b..', '...', '..b'), board('no', '그림을 누르면\n안 돼', [0, 1], '...', 'b.b', '...')),
            say('bohee_book', '틀리면 시간이 1초 줄어. 급하게 아무 데나 누르지 마!'),
        ] },
    { title: '시간과 점수', blocks: [
            say('jihee_ask', '시간이 자꾸 줄어들어. 어떡해?'),
            say('bohee_tip', `맞히면 시간이 늘어. 게다가 ${R.lowTime}초도 안 남았을 때 맞히면 ${R.lowTimeGain}초나 더 줘. 끝까지 포기하지 마!`),
            table(['맞히면', '지운 그림 하나에 1초'], [`${R.lowTime}초 미만일 때`, `맞히면 ${R.lowTimeGain}초`], ['틀리면', '1초 줄어'], ['가장 많아도', `${R.maxTime}초`]),
            say('jihee_good', '점수는 어떻게 올라?'),
            say('bohee_book', `지운 그림 하나에 ${R.pointsPerTile}점, 그때 남은 시간 1초에 ${R.pointsPerSecond}점이야. 시간이 많을 때 빨리 맞힐수록 점수가 커.`),
        ] },
    { title: '고마운 그림들', blocks: [
            say('jihee_ask', '숫자가 적힌 그림이 있던데, 그건 뭐야?'),
            say('bohee_happy', '지우면 선물을 주는 그림이야! 하나마다 주니까 둘을 지우면 두 번 받아.'),
            row(tile(SMALL_TIMER, gain(SMALL_TIMER)), tile(BIG_TIMER, gain(BIG_TIMER)), tile(HINT_TILE, gain(HINT_TILE)), tile(MASTER_CHO, gain(MASTER_CHO))),
            say('jihee_wow', '사진 한 장이 시간도 힌트도 주네!'),
            say('bohee_think', `시간은 ${R.maxTime}초를 넘지 못해. 그러니까 시간이 줄었을 때 쓰려고 아껴 두는 것도 좋아.`),
        ] },
    { title: '더 지울 게 없으면', blocks: [
            say('jihee_ask', '아무리 봐도 지울 수 있는 데가 없으면?'),
            say('bohee_tip', `걱정 마. 정말로 막히면 게임이 알아서 판을 다시 섞어 줘. 그때 ${R.rescueTime}초 이하로 남아 있었으면 +${TILE_GAIN[SMALL_TIMER].time}초 그림도 넣어 줘!`),
            say('bohee_happy', `남은 그림이 ${R.nanheeAt}개 이하면 아주 특별한 그림 한 쌍이 나타나!`),
            row(tile(NANHEE, '난희 그림\n막혔을 때만 나와')),
            say('jihee_good', '판에 난희가 나오면 거의 다 온 거구나!'),
        ] },
    { title: '힌트', blocks: [
            say('jihee_ask', '도저히 못 찾겠어. 도와줘!'),
            row({ k: 'button', id: 'hint', label: '힌트 단추' }),
            say('bohee_tip', '힌트를 누르면 노란 줄이 나와. 줄이 모이는 점선 빈칸을 누르면 돼.'),
            say('bohee_book', `힌트는 ${R.firstHints}개로 시작하고 ${R.maxHints}개까지 모을 수 있어. 힌트 그림을 지우거나 스테이지를 깨다 보면 늘어나.`),
            say('jihee_good', '단추에 적힌 숫자가 남은 힌트구나.'),
        ] },
    { title: '쉬었다 하기', blocks: [
            say('jihee_ask', '하다가 전화가 오면 어떡해?'),
            row({ k: 'button', id: 'pause', label: '잠깐 멈추기' }),
            say('bohee_tip', '멈춤 단추를 눌러. 그냥 나가도 저절로 멈추고 저장돼. 다음에 열면 하던 데서 이어 할 수 있어.'),
            table(['한 번 더', '그 스테이지를 처음부터'], ['새 게임', '1 스테이지부터'], ['도전', '가장 높이 간 스테이지부터']),
            say('bohee_happy', `${COMBO_MS / 1000}초 안에 이어서 맞히면 콤보야! 점수는 그대로지만 소리가 점점 신나져.`),
        ] },
    { title: '키보드와 조이패드', blocks: [
            say('jihee_pad', '나는 조이패드로 하고 싶어!'),
            say('bohee_tip', '이어 놓고 아무 단추나 한 번 누르면 바로 쓸 수 있어. 키보드로도 모두 할 수 있고.'),
            table(['', '키보드', '조이패드'], ['옮기기', '방향키 · W A S D', '십자 · 왼쪽 스틱'], ['누르기', 'Enter · Space', 'A (×)'], ['멈춤', 'Esc · P', 'B (○) · Start'], ['힌트', 'H', 'X (□)'], ['소리', 'M', 'Y (△)'], ['도움말', 'F1', 'Back (Select)']),
        ] },
    { title: '내 캐릭터', blocks: [
            say('jihee_ask', '게임 화면에 있는 얼굴은 바꿀 수 있어?'),
            say('bohee_tip', '응! 시작 화면에서 캐릭터를 누르면 열 명 가운데 고를 수 있어. 맞히면 웃고, 틀리면 슬퍼해.'),
            say('jihee_wow', '우리 가족 얼굴로도 하고 싶어!'),
            say('bohee_happy', `추가를 누르고 사진과 이름을 넣으면 돼. ${ADDED_MAX}명까지 더할 수 있어.`),
            say('bohee_book', '사진은 이 기기에만 저장돼. 다른 데로 보내지 않아.'),
        ] },
    { title: '소리와 그림', blocks: [
            say('jihee_ask', '소리를 끄고 싶으면?'),
            say('bohee_tip', '스피커 단추를 눌러. 소리를 끄면 진동도 같이 멈춰.'),
            say('bohee_book', '화면이 흔들리는 게 싫으면 기기 설정에서 “움직임 줄이기”를 켜. 흔들림과 불꽃이 사라져.'),
            say('jihee_wow', '그런데 우리 그림은 누가 그렸어?'),
            say('bohee_happy', '우리 둘과 캐릭터 얼굴, 로고는 AI로 그렸어. 새 그림 타일과 효과음은 gamemaker라는 프로그램의 코드로 만들었고.'),
        ] },
];
//# sourceMappingURL=pages.js.map
  try { exports.FACES = FACES; } catch(e) {}
  try { exports.BOARD_TILES = BOARD_TILES; } catch(e) {}
  try { exports.say = say; } catch(e) {}
  try { exports.row = row; } catch(e) {}
  try { exports.table = table; } catch(e) {}
  try { exports.board = board; } catch(e) {}
  try { exports.tile = tile; } catch(e) {}
  try { exports.gain = gain; } catch(e) {}
  try { exports.HELP_PAGES = HELP_PAGES; } catch(e) {}
};

// --- input/InputRouter.js ---
__modules['input/InputRouter'] = function(exports) {
// 장치가 내보낸 명령의 뜻을 지금 화면에 맞춰 푼다. 상태를 따로 기억하지 않고 늘 물어본다.
var GameStateType = __require('game/GameState').GameStateType;
var cellAt = __require('ui/Layout').cellAt;
var contains = __require('ui/Layout').contains;
var Cursor = __require('input/Cursor').Cursor;
/** 누른 채 이만큼(칸의 배수) 넘게 움직이면 누르기가 아니다. */
const TAP_SLOP = 0.6;
class InputRouter {
    /** changed: 커서가 달라져 다시 그려야 할 때 부른다. */
    constructor(view, send, changed = () => undefined) {
        this.view = view;
        this.send = send;
        this.changed = changed;
        this._blocked = false;
        /** 막혀 있는 동안 마지막으로 고른 칸. 풀리면 바로 이어서 한다. */
        this.waiting = null;
        this.pressed = null;
        this.cursor = new Cursor();
    }
    listen(...devices) {
        for (const d of devices)
            d.bind(this);
    }
    /** 연출이나 불러오기 동안 게임에 보내지 않는다. 커서는 움직이고, 고른 칸은 기억해 둔다. */
    get blocked() { return this._blocked; }
    set blocked(on) {
        this._blocked = on;
        const next = this.waiting;
        this.waiting = null;
        if (!on && next && this.view().state === GameStateType.PLAY)
            this.send(next);
    }
    /** 지금 누르고 있는 칸이나 단추의 자리. */
    get pressedRect() {
        if (!this.pressed)
            return null;
        const view = this.view();
        const { startX, startY, blockSize: bs } = view.layout;
        const cell = view.state === GameStateType.PLAY ? cellAt(view.layout, this.pressed) : null;
        if (cell)
            return { x: startX + cell.x * bs, y: startY + cell.y * bs, w: bs, h: bs };
        return view.buttons.find(b => contains(b, this.pressed)) ?? null;
    }
    /** 커서 테두리를 그릴 자리. 보이지 않을 때는 null. */
    get cursorRect() { return this.cursor.rect(this.view()); }
    emit(c) {
        switch (c.t) {
            case 'down':
                this.pressed = { x: c.x, y: c.y };
                this.cursor.visible = false;
                this.changed();
                break;
            case 'cancel':
                this.pressed = null;
                this.changed();
                break;
            case 'up': {
                const from = this.pressed;
                this.pressed = null;
                this.changed();
                if (!from)
                    return;
                const view = this.view();
                if (Math.hypot(c.x - from.x, c.y - from.y) <= view.layout.blockSize * TAP_SLOP)
                    this.tap(from, view);
                break;
            }
            case 'move':
                // 처음에는 어디 있는지만 보여 준다
                if (this.cursor.visible)
                    this.cursor.move(this.view(), c.dx, c.dy);
                this.cursor.visible = true;
                this.send({ type: 'CURSOR_MOVED' });
                break;
            case 'press':
                this.press();
                break;
            case 'pause': {
                const { state, back } = this.view();
                if (back)
                    this.act(back);
                else if (state === GameStateType.PLAY)
                    this.act({ type: 'PAUSE' });
                else if (state === GameStateType.PAUSE)
                    this.act({ type: 'RESUME' });
                break;
            }
            case 'hint':
                if (this.view().state === GameStateType.PLAY)
                    this.act({ type: 'HINT' });
                break;
            case 'mute':
                this.act({ type: 'MUTE_TOGGLE' });
                break;
            case 'help':
                this.act(this.view().back ?? { type: 'HELP', to: 'open' });
                break;
            case 'notice':
                this.send({ type: 'NOTICE', text: c.text });
                break;
        }
    }
    act(c) {
        if (!this._blocked)
            this.send(c);
        else if (c.type === 'REMOVE')
            this.waiting = c;
    }
    press() {
        const view = this.view();
        const cell = this.cursor.cellOn(view);
        if (cell && !this.cursor.visible) {
            // 보이지 않는 칸을 눌러 시간을 잃지 않게 한다
            this.cursor.visible = true;
            this.changed();
            return;
        }
        if (cell)
            this.act({ type: 'REMOVE', ...cell });
        else {
            const button = this.cursor.buttonOn(view);
            if (button)
                this.act(button.command);
        }
    }
    tap(p, view) {
        const cell = view.state === GameStateType.PLAY ? cellAt(view.layout, p) : null;
        if (cell) {
            this.act({ type: 'REMOVE', ...cell });
            return;
        }
        const button = view.buttons.find(b => contains(b.hit ?? b, p));
        if (button)
            this.act(button.command);
    }
}
//# sourceMappingURL=InputRouter.js.map
  try { exports.TAP_SLOP = TAP_SLOP; } catch(e) {}
  try { exports.InputRouter = InputRouter; } catch(e) {}
};

// --- ui/Layout.js ---
__modules['ui/Layout'] = function(exports) {
// 화면 배치: 판과 단추가 어디에 있는가. 그리는 쪽(Renderer)과 누르는 쪽(InputRouter)이 같은 값을 쓴다.
var BoardProfile = __require('game/BoardProfile').BoardProfile;
var GameStateType = __require('game/GameState').GameStateType;
/** 판 말고 위아래로(좁은 화면), 좌우로(넓은 화면) 필요한 것까지 더한 칸 수. */
const TALL_ROWS = 15.9, WIDE_ROWS = 12.6, WIDE_COLS = 16.4;
/** 판이 더 커지는 쪽으로 놓는다. */
function computeLayout(width, height) {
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
const contains = (r, p) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
/** 그 점에 있는 판의 칸. 판 밖이면 null. */
function cellAt(l, p) {
    if (p.x < l.startX || p.x >= l.endX || p.y < l.startY || p.y >= l.endY)
        return null;
    return { x: Math.floor((p.x - l.startX) / l.blockSize), y: Math.floor((p.y - l.startY) / l.blockSize) };
}
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
/** 메뉴 화면: 위에서부터 그림, 제목, 단추 count 개. 넓은 화면에서는 그림이 왼쪽 절반에 따로 선다. */
function menu(state, l, count) {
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
const menuHead = (state, l, buttons) => menu(state, l, buttons.length).head;
/** 메뉴 화면의 그림 자리. */
const menuPicture = (state, l, buttons) => menu(state, l, buttons.length).picture;
/** 앱을 닫을지 묻는 화면의 단추. 되돌릴 수 있는 쪽이 위다. */
function exitButtons(l) {
    const { at } = menu(GameStateType.NONE, l, 2);
    return [
        { id: 'exit-stay', text: '계속하기', command: { type: 'EXIT', to: 'stay' }, primary: true, ...at(0) },
        { id: 'exit-leave', text: '종료', command: { type: 'EXIT', to: 'leave' }, ...at(1) },
    ];
}
/** 게임 중에 내 캐릭터가 지켜보는 자리. */
function playFace(l) {
    const { info, wide, blockSize: bs } = l;
    if (!wide)
        return { x: info.x, y: info.y, w: info.h, h: info.h };
    const s = Math.min(bs * 1.9, info.w);
    return { x: info.x + info.w - s, y: info.y + info.h - s, w: s, h: s };
}
/** 그 상태의 화면에 있는 단추들. */
function buttonsFor(state, l, canChallenge) {
    if (state === GameStateType.PLAY)
        return playButtons(l);
    const newGame = ['newgame', '새 게임', { type: 'NEW_GAME' }];
    const rest = [
        ...(canChallenge ? [['challenge', '도전', { type: 'CHALLENGE' }]] : []),
        ['help', '도움말', { type: 'HELP', to: 'open' }],
    ];
    const list = state === GameStateType.PAUSE ? [['resume', '이어 하기', { type: 'RESUME' }], newGame, ...rest]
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
function playButtons(l) {
    const bs = l.blockSize;
    const mute = ['mute', '소리', { type: 'MUTE_TOGGLE' }];
    const hint = ['hint', '힌트', { type: 'HINT' }];
    const pause = ['pause', '멈춤', { type: 'PAUSE' }];
    if (l.wide) {
        const h = Math.max(44, bs * 1.25);
        const step = h + bs * 0.5;
        const top = (l.height - h - step * 2) / 2;
        return [pause, hint, mute].map(([id, text, command], i) => ({ id, text, command, x: l.endX + bs * 0.7, y: top + step * i, w: Math.max(104, bs * 3.1), h }));
    }
    const y = l.endY + bs * 0.35, h = bs * 1.2, small = bs * 1.6;
    const left = l.timer.x, w = l.timer.w, gap = bs * 0.25;
    const place = [[mute, left, small], [hint, left + small + gap, w - (small + gap) * 2], [pause, left + w - small, small]];
    return place.map(([[id, text, command], x, bw]) => ({ id, text, command, x, y, w: bw, h }));
}
//# sourceMappingURL=Layout.js.map
  try { exports.TALL_ROWS = TALL_ROWS; } catch(e) {}
  try { exports.computeLayout = computeLayout; } catch(e) {}
  try { exports.contains = contains; } catch(e) {}
  try { exports.cellAt = cellAt; } catch(e) {}
  try { exports.clamp = clamp; } catch(e) {}
  try { exports.menu = menu; } catch(e) {}
  try { exports.menuHead = menuHead; } catch(e) {}
  try { exports.menuPicture = menuPicture; } catch(e) {}
  try { exports.exitButtons = exitButtons; } catch(e) {}
  try { exports.playFace = playFace; } catch(e) {}
  try { exports.buttonsFor = buttonsFor; } catch(e) {}
  try { exports.playButtons = playButtons; } catch(e) {}
};

// --- input/Cursor.js ---
__modules['input/Cursor'] = function(exports) {
// 글쇠와 조이패드의 커서. 판에서는 칸 사이를, 나머지 화면에서는 단추 사이를 옮겨 다닌다.
var BoardProfile = __require('game/BoardProfile').BoardProfile;
var GameStateType = __require('game/GameState').GameStateType;
const clamp = (v, max) => Math.max(0, Math.min(max, v));
const centerX = (r) => r.x + r.w / 2;
const centerY = (r) => r.y + r.h / 2;
const nearest = (list, center, to) => list.reduce((a, b) => (Math.abs(center(b) - to) < Math.abs(center(a) - to) ? b : a));
class Cursor {
    constructor() {
        /** 글쇠나 조이패드를 쓰는 동안에만 보인다. */
        this.visible = false;
        this.cell = { x: 3, y: 5 };
        this.buttonId = null;
    }
    /** 커서가 있는 칸. 단추 위에 있거나 판이 없으면 null. */
    cellOn(v) {
        return v.state === GameStateType.PLAY && !this.chosen(v) ? { ...this.cell } : null;
    }
    /** 커서가 있는 단추. 판이 없는 화면에서는 늘 하나가 골라져 있다. */
    buttonOn(v) {
        return this.chosen(v) ?? (v.state === GameStateType.PLAY ? null : v.buttons.find(b => b.primary) ?? v.buttons[0] ?? null);
    }
    rect(v) {
        if (!this.visible)
            return null;
        const cell = this.cellOn(v);
        if (!cell)
            return this.buttonOn(v);
        const { startX, startY, blockSize: bs } = v.layout;
        return { x: startX + cell.x * bs, y: startY + cell.y * bs, w: bs, h: bs };
    }
    move(v, dx, dy) {
        const { wide, startX, startY, blockSize: bs } = v.layout;
        const lastX = BoardProfile.boardWidth - 1, lastY = BoardProfile.boardHeight - 1;
        const cell = this.cellOn(v);
        if (cell) {
            // 단추는 넓은 화면에서는 판의 오른쪽, 아니면 아래에 있다
            if (wide ? dx > 0 && cell.x === lastX : dy > 0 && cell.y === lastY) {
                this.buttonId = (wide
                    ? nearest(v.buttons, centerY, startY + (cell.y + 0.5) * bs)
                    : nearest(v.buttons, centerX, startX + (cell.x + 0.5) * bs)).id;
                return;
            }
            this.cell = { x: clamp(cell.x + dx, lastX), y: clamp(cell.y + dy, lastY) };
            return;
        }
        const at = this.buttonOn(v);
        if (!at)
            return;
        if (v.state === GameStateType.PLAY && (wide ? dx < 0 : dy < 0)) {
            this.cell = wide
                ? { x: lastX, y: clamp(Math.floor((centerY(at) - startY) / bs), lastY) }
                : { x: clamp(Math.floor((centerX(at) - startX) / bs), lastX), y: lastY };
            this.buttonId = null;
            return;
        }
        // 그쪽에 있는 단추 가운데 가장 가까운 것으로. 옆으로 벗어난 만큼은 더 멀게 친다
        let best = Infinity;
        for (const b of v.buttons) {
            const x = centerX(b) - centerX(at);
            const y = centerY(b) - centerY(at);
            const along = x * dx + y * dy;
            const far = along + 2 * Math.abs(x * dy + y * dx);
            if (along > 1 && far < best) {
                best = far;
                this.buttonId = b.id;
            }
        }
    }
    chosen(v) {
        return v.buttons.find(b => b.id === this.buttonId) ?? null;
    }
}
//# sourceMappingURL=Cursor.js.map
  try { exports.clamp = clamp; } catch(e) {}
  try { exports.centerX = centerX; } catch(e) {}
  try { exports.centerY = centerY; } catch(e) {}
  try { exports.nearest = nearest; } catch(e) {}
  try { exports.Cursor = Cursor; } catch(e) {}
};

// --- input/devices/gamepad.js ---
__modules['input/devices/gamepad'] = function(exports) {
var PadReader = __require('input/PadReader').PadReader;
var isStandardPad = __require('input/PadReader').isStandardPad;
const snapshot = (p) => ({ buttons: p.buttons.map(b => b.pressed), axes: [...p.axes] });
class GamepadDevice {
    constructor() {
        this.readers = new Map();
        this.polling = false;
    }
    bind(sink) {
        window.addEventListener('gamepadconnected', ({ gamepad }) => {
            if (!isStandardPad(gamepad.mapping)) {
                sink.emit({ t: 'notice', text: '단추 배치가 표준이 아닌 조이패드라 쓸 수 없습니다' });
                return;
            }
            this.readers.set(gamepad.index, new PadReader(snapshot(gamepad), performance.now()));
            sink.emit({ t: 'notice', text: '조이패드가 연결되었습니다' });
            if (!this.polling)
                this.poll(sink);
        });
        window.addEventListener('gamepaddisconnected', ({ gamepad }) => {
            if (this.readers.delete(gamepad.index))
                sink.emit({ t: 'notice', text: '조이패드 연결이 끊어졌습니다' });
        });
    }
    poll(sink) {
        this.polling = this.readers.size > 0;
        if (!this.polling)
            return;
        const now = performance.now();
        for (const p of navigator.getGamepads()) {
            const reader = p && this.readers.get(p.index);
            if (p && reader)
                for (const c of reader.read(snapshot(p), now))
                    sink.emit(c);
        }
        requestAnimationFrame(() => this.poll(sink));
    }
}
//# sourceMappingURL=gamepad.js.map
  try { exports.snapshot = snapshot; } catch(e) {}
  try { exports.GamepadDevice = GamepadDevice; } catch(e) {}
};

// --- input/PadReader.js ---
__modules['input/PadReader'] = function(exports) {
const BUTTONS = [
    [0, { t: 'press' }], [1, { t: 'pause' }], [2, { t: 'hint' }], [3, { t: 'mute' }],
    [8, { t: 'help' }], [9, { t: 'pause' }],
];
const DIRS = [
    ['up', 12, { t: 'move', dx: 0, dy: -1 }], ['down', 13, { t: 'move', dx: 0, dy: 1 }],
    ['left', 14, { t: 'move', dx: -1, dy: 0 }], ['right', 15, { t: 'move', dx: 1, dy: 0 }],
];
/** 다른 배치의 패드는 단추 번호의 뜻이 달라 읽지 않는다. */
const isStandardPad = (mapping) => mapping === 'standard';
const STICK_DEAD = 0.5;
/** 누르고 있을 때 처음 되풀이까지, 그 뒤의 간격(ms). */
const REPEAT_FIRST = 300;
const REPEAT_EVERY = 90;
function heldDirs(s) {
    const held = new Set();
    for (const [dir, button] of DIRS)
        if (s.buttons[button])
            held.add(dir);
    const x = s.axes[0] || 0;
    const y = s.axes[1] || 0;
    // 비스듬히 기울이면 더 센 쪽 하나로만 간다
    if (Math.max(Math.abs(x), Math.abs(y)) >= STICK_DEAD) {
        if (Math.abs(x) >= Math.abs(y))
            held.add(x < 0 ? 'left' : 'right');
        else
            held.add(y < 0 ? 'up' : 'down');
    }
    return held;
}
/** 이어지는 스냅숏을 명령으로 바꾼다: 단추는 눌린 순간에, 방향은 누르고 있으면 되풀이해서. */
class PadReader {
    /** 처음 본 패드의 지금 상태를 이미 눌려 있던 것으로 친다: 패드를 깨운 단추는 게임의 입력이 아니다. */
    constructor(first, now) {
        this.prev = [];
        this.next = new Map();
        this.prev = first.buttons.slice();
        for (const d of heldDirs(first))
            this.next.set(d, now + REPEAT_FIRST);
    }
    read(s, now) {
        const out = [];
        for (const [i, c] of BUTTONS)
            if (s.buttons[i] && !this.prev[i])
                out.push(c);
        this.prev = s.buttons.slice();
        const held = heldDirs(s);
        for (const [dir, , c] of DIRS) {
            const due = this.next.get(dir);
            if (!held.has(dir)) {
                this.next.delete(dir);
            }
            else if (due === undefined || now >= due) {
                this.next.set(dir, now + (due === undefined ? REPEAT_FIRST : REPEAT_EVERY));
                out.push(c);
            }
        }
        return out;
    }
}
//# sourceMappingURL=PadReader.js.map
  try { exports.BUTTONS = BUTTONS; } catch(e) {}
  try { exports.DIRS = DIRS; } catch(e) {}
  try { exports.isStandardPad = isStandardPad; } catch(e) {}
  try { exports.STICK_DEAD = STICK_DEAD; } catch(e) {}
  try { exports.REPEAT_FIRST = REPEAT_FIRST; } catch(e) {}
  try { exports.REPEAT_EVERY = REPEAT_EVERY; } catch(e) {}
  try { exports.heldDirs = heldDirs; } catch(e) {}
  try { exports.PadReader = PadReader; } catch(e) {}
};

// --- input/devices/keyboard.js ---
__modules['input/devices/keyboard'] = function(exports) {
/** 글쇠의 자리(e.code)로 읽는다: 한글 자판이어도 된다. */
const KEYS = {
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
function keyCommand(code, repeat) {
    const c = KEYS[code] ?? null;
    return c && repeat && c.t !== 'move' ? null : c;
}
class KeyboardDevice {
    bind(sink) {
        window.addEventListener('keydown', (e) => {
            if (e.ctrlKey || e.altKey || e.metaKey || !(e.code in KEYS))
                return;
            e.preventDefault();
            const c = keyCommand(e.code, e.repeat);
            if (c)
                sink.emit(c);
        });
    }
}
//# sourceMappingURL=keyboard.js.map
  try { exports.KEYS = KEYS; } catch(e) {}
  try { exports.keyCommand = keyCommand; } catch(e) {}
  try { exports.KeyboardDevice = KeyboardDevice; } catch(e) {}
};

// --- input/devices/pointer.js ---
__modules['input/devices/pointer'] = function(exports) {
class PointerDevice {
    constructor(display) {
        this.display = display;
    }
    bind(sink) {
        const el = this.display.surface;
        let held = null;
        el.addEventListener('pointerdown', (e) => {
            if (held !== null || e.button !== 0)
                return;
            held = e.pointerId;
            try {
                el.setPointerCapture(e.pointerId);
            }
            catch { /* the pointer is already gone */ }
            sink.emit({ t: 'down', ...this.display.toLocal(e.clientX, e.clientY) });
        });
        el.addEventListener('pointerup', (e) => {
            if (held !== e.pointerId)
                return;
            held = null;
            sink.emit({ t: 'up', ...this.display.toLocal(e.clientX, e.clientY) });
        });
        el.addEventListener('pointercancel', (e) => {
            if (held !== e.pointerId)
                return;
            held = null;
            sink.emit({ t: 'cancel' });
        });
        el.addEventListener('contextmenu', (e) => e.preventDefault());
        // iOS: no double-tap zoom or scrolling
        el.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
        el.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });
    }
}
//# sourceMappingURL=pointer.js.map
  try { exports.PointerDevice = PointerDevice; } catch(e) {}
};

// --- storage/GameStorage.js ---
__modules['storage/GameStorage'] = function(exports) {
class GameStorage {
    constructor() {
        this.dbName = 'ImageMatchDB';
        this.storeName = 'gameState';
        this.version = 1;
        this.db = null;
    }
    async open() {
        return new Promise((resolve, reject) => {
            const request = indexedDB.open(this.dbName, this.version);
            request.onupgradeneeded = (event) => {
                const db = event.target.result;
                if (!db.objectStoreNames.contains(this.storeName)) {
                    db.createObjectStore(this.storeName, { keyPath: 'id' });
                }
            };
            request.onsuccess = (event) => {
                this.db = event.target.result;
                resolve();
            };
            request.onerror = () => reject(request.error);
        });
    }
    async save(gameState) {
        if (!this.db)
            await this.open();
        const data = {
            id: 'current',
            gameState,
            timestamp: Date.now(),
            version: '1.0.0',
        };
        return new Promise((resolve, reject) => {
            const tx = this.db.transaction(this.storeName, 'readwrite');
            const store = tx.objectStore(this.storeName);
            const request = store.put(data);
            request.onsuccess = () => resolve();
            request.onerror = () => reject(request.error);
        });
    }
    async load() {
        if (!this.db)
            await this.open();
        return new Promise((resolve, reject) => {
            const tx = this.db.transaction(this.storeName, 'readonly');
            const store = tx.objectStore(this.storeName);
            const request = store.get('current');
            request.onsuccess = () => {
                const data = request.result;
                resolve(data ? data.gameState : null);
            };
            request.onerror = () => reject(request.error);
        });
    }
    /** Anything else worth keeping (the characters), in the same store under an id of its own. */
    async put(id, value) {
        if (!this.db)
            await this.open();
        return new Promise((resolve, reject) => {
            const tx = this.db.transaction(this.storeName, 'readwrite');
            tx.objectStore(this.storeName).put({ id, value, timestamp: Date.now() });
            tx.oncomplete = () => resolve();
            tx.onerror = tx.onabort = () => reject(tx.error); // the disk may be full
        });
    }
    async get(id) {
        if (!this.db)
            await this.open();
        return new Promise((resolve, reject) => {
            const request = this.db.transaction(this.storeName, 'readonly').objectStore(this.storeName).get(id);
            request.onsuccess = () => resolve(request.result?.value ?? null);
            request.onerror = () => reject(request.error);
        });
    }
    /** Copy the current record under another id, in one transaction. The original stays. */
    async backup() {
        if (!this.db)
            await this.open();
        return new Promise((resolve, reject) => {
            const store = this.db.transaction(this.storeName, 'readwrite').objectStore(this.storeName);
            const read = store.get('current');
            read.onerror = () => reject(read.error);
            read.onsuccess = () => {
                if (!read.result) {
                    resolve();
                    return;
                }
                const write = store.put({ ...read.result, id: `backup-${Date.now()}` });
                write.onsuccess = () => resolve();
                write.onerror = () => reject(write.error);
            };
        });
    }
    async clear() {
        if (!this.db)
            await this.open();
        return new Promise((resolve, reject) => {
            const tx = this.db.transaction(this.storeName, 'readwrite');
            const store = tx.objectStore(this.storeName);
            const request = store.delete('current');
            request.onsuccess = () => resolve();
            request.onerror = () => reject(request.error);
        });
    }
    async hasSavedGame() {
        const data = await this.load();
        return data !== null;
    }
}
//# sourceMappingURL=GameStorage.js.map
  try { exports.GameStorage = GameStorage; } catch(e) {}
};

// --- storage/SaveKeeper.js ---
__modules['storage/SaveKeeper'] = function(exports) {
// 사용자의 기록을 지킨다: 저장을 다 불러오기 전에는 쓰지 않고, 읽지 못한 저장은 보관한 뒤에만 덮어쓴다.
const isObject = (v) => typeof v === 'object' && v !== null;
/** 게임이 이어 갈 수 있는 저장인가. 모르는 항목은 눈감아 준다. */
function isPlayableSave(data) {
    if (!isObject(data) || !isObject(data.gameInfo) || !isObject(data.board))
        return false;
    if (typeof data.state !== 'number' || data.state < 0 || data.state > 5)
        return false;
    const { width, height, blockCount, board } = data.board;
    if (typeof width !== 'number' || typeof height !== 'number' || typeof blockCount !== 'number')
        return false;
    if (!Array.isArray(board) || board.length < height)
        return false;
    return board.every(row => Array.isArray(row) && row.length >= width && row.every(t => typeof t === 'number'));
}
class SaveKeeper {
    constructor(store) {
        this.store = store;
        this.writable = false;
    }
    /** 저장을 읽어 apply 에 넘긴다. 끝나야 save 가 열린다. */
    async restore(apply) {
        let data;
        try {
            data = await this.store.load();
        }
        catch {
            return 'unavailable';
        }
        if (data === null || data === undefined) {
            this.writable = true;
            return 'none';
        }
        if (isPlayableSave(data)) {
            try {
                apply(data);
                this.writable = true;
                return 'loaded';
            }
            catch {
                // 아래에서 보관한다
            }
        }
        try {
            await this.store.backup();
            this.writable = true;
        }
        catch {
            // 보관하지 못했으면 원본을 덮어쓰지 않는다
        }
        return 'unreadable';
    }
    /** 저장했으면 true. 페이지가 닫히는 중에도 쓰이도록 기다림 없이 곧바로 쓰기를 시작한다. */
    async save(gameState) {
        if (!this.writable)
            return false;
        await this.store.save(gameState);
        return true;
    }
}
//# sourceMappingURL=SaveKeeper.js.map
  try { exports.isObject = isObject; } catch(e) {}
  try { exports.isPlayableSave = isPlayableSave; } catch(e) {}
  try { exports.SaveKeeper = SaveKeeper; } catch(e) {}
};

// --- ui/AssetGenerator.js ---
__modules['ui/AssetGenerator'] = function(exports) {
var BoardProfile = __require('game/BoardProfile').BoardProfile;
var assetUrl = __require('assetUrl').assetUrl;
var paintCell = __require('ui/paint').paintCell;
var paintIcon = __require('ui/paint').paintIcon;
var paintKey = __require('ui/paint').paintKey;
var paintTile = __require('ui/paint').paintTile;
const HINT_FRAME = 66;
/** 처음부터 있던 그림(60px)은 왼쪽과 위 가장자리에 밝은 줄이 한 화소 있다. */
const OLD_EDGE = 1;
class AssetGenerator {
    constructor(blockSize) {
        this.blockImages = [];
        this.buttonImages = new Map();
        // Raw loaded PNG images (originals, not resized)
        this.rawBlockImages = [];
        this.imagesLoaded = false;
        this.blockSize = blockSize;
        this.dpr = window.devicePixelRatio || 1;
        this.paintAll(() => null);
    }
    /**
     * Load all PNG images from the assets/ directory.
     * After loading, call updateSize() to redraw at the correct size.
     */
    async loadImages() {
        const blockPromises = [];
        // Load block images: block0..block65, hint (66), block99 (67/NANHEE)
        for (let i = 0; i <= 65; i++) {
            blockPromises.push(this.loadImage(`assets/blocks/block${i}.png`));
        }
        blockPromises.push(this.loadImage('assets/blocks/hint.png')); // index 66
        blockPromises.push(this.loadImage('assets/blocks/block99.png')); // index 67 (NANHEE)
        for (let i = BoardProfile.ADDED_FIRST; i <= BoardProfile.LAST_TILE; i++) {
            // A folder of their own: assets/blocks/block99.png is the picture of tile 67, not of tile 99
            blockPromises.push(this.loadImage(`assets/tiles/${i}.png`));
        }
        this.rawBlockImages = await Promise.all(blockPromises);
        this.imagesLoaded = true;
        // Redraw at current block size using loaded images
        this.rebuildFromLoaded();
    }
    updateSize(blockSize) {
        this.blockSize = blockSize;
        this.dpr = window.devicePixelRatio || 1;
        if (this.imagesLoaded) {
            this.rebuildFromLoaded();
        }
        else {
            this.paintAll(() => null);
        }
    }
    getBlockImage(index) {
        if (index < 0 || index >= this.blockImages.length)
            return this.blockImages[0];
        return this.blockImages[index];
    }
    getButtonImage(name) {
        return this.buttonImages.get(name);
    }
    getBlockSize() {
        return this.blockSize;
    }
    // ------- Private helpers -------
    /** 읽은 그림으로 패를 다시 만든다. 그림은 한 번만 그려 두고 프레임마다 옮겨 찍는다. */
    rebuildFromLoaded() {
        this.paintAll(i => this.rawBlockImages[i] ?? null);
    }
    paintAll(picture) {
        const bs = this.blockSize;
        this.blockImages = Array.from({ length: BoardProfile.LAST_TILE + 1 }, (_, i) => {
            const raw = picture(i);
            return this.canvas(bs, ctx => {
                if (i === 0)
                    paintCell(ctx, bs);
                else if (i === HINT_FRAME)
                    ctx.drawImage(raw ?? this.createFallbackBlock(i, bs), 0, 0, bs, bs);
                else if (raw)
                    paintTile(ctx, bs, raw, raw.naturalWidth, raw.naturalHeight, i <= BoardProfile.NANHEE ? OLD_EDGE : 0);
                else {
                    const made = this.createFallbackBlock(i, bs);
                    paintTile(ctx, bs, made, made.width, made.height, 0);
                }
            });
        });
        this.buttonImages.clear();
        for (const icon of ['pause', 'hint']) {
            this.buttonImages.set(icon, this.canvas(bs, ctx => paintIcon(ctx, icon, bs / 2, paintKey(ctx, 0, 0, bs, bs, false, false), bs * 0.56)));
        }
    }
    canvas(size, paint) {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = Math.ceil(size * this.dpr);
        const ctx = canvas.getContext('2d');
        ctx.scale(canvas.width / size, canvas.height / size);
        ctx.imageSmoothingQuality = 'high';
        paint(ctx);
        return canvas;
    }
    /**
     * Load a single image, returning null on failure.
     */
    loadImage(src) {
        return new Promise((resolve) => {
            const img = new Image();
            img.onload = () => resolve(img);
            img.onerror = () => {
                console.warn(`AssetGenerator: failed to load ${src}, will use fallback`);
                resolve(null);
            };
            img.src = assetUrl(src);
        });
    }
    /**
     * Create a colored fallback block canvas (procedural) for missing images.
     */
    createFallbackBlock(i, bs) {
        const dpr = this.dpr;
        const canvas = document.createElement('canvas');
        canvas.width = bs * dpr;
        canvas.height = bs * dpr;
        const ctx = canvas.getContext('2d');
        ctx.scale(dpr, dpr);
        if (i === 66) {
            ctx.fillStyle = 'rgba(255, 255, 0, 0.4)';
            ctx.fillRect(0, 0, bs, bs);
            ctx.strokeStyle = '#FFD700';
            ctx.lineWidth = 3;
            ctx.strokeRect(2, 2, bs - 4, bs - 4);
        }
        else if (i === 67) {
            ctx.fillStyle = '#FF69B4';
            ctx.fillRect(2, 2, bs - 4, bs - 4);
            ctx.strokeStyle = '#FF1493';
            ctx.lineWidth = 2;
            ctx.strokeRect(2, 2, bs - 4, bs - 4);
            ctx.fillStyle = '#FFF';
            ctx.font = `bold ${Math.floor(bs * 0.5)}px sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('\u2661', bs / 2, bs / 2);
        }
        else {
            const colorIdx = i < AssetGenerator.COLORS.length ? i : (i % (AssetGenerator.COLORS.length - 1)) + 1;
            const color = AssetGenerator.COLORS[colorIdx];
            const gradient = ctx.createLinearGradient(0, 0, bs, bs);
            gradient.addColorStop(0, color);
            gradient.addColorStop(1, this.darkenColor(color, 30));
            ctx.fillStyle = gradient;
            const r = Math.floor(bs * 0.1);
            ctx.beginPath();
            ctx.moveTo(r + 2, 2);
            ctx.lineTo(bs - r - 2, 2);
            ctx.quadraticCurveTo(bs - 2, 2, bs - 2, r + 2);
            ctx.lineTo(bs - 2, bs - r - 2);
            ctx.quadraticCurveTo(bs - 2, bs - 2, bs - r - 2, bs - 2);
            ctx.lineTo(r + 2, bs - 2);
            ctx.quadraticCurveTo(2, bs - 2, 2, bs - r - 2);
            ctx.lineTo(2, r + 2);
            ctx.quadraticCurveTo(2, 2, r + 2, 2);
            ctx.closePath();
            ctx.fill();
            ctx.strokeStyle = this.darkenColor(color, 50);
            ctx.lineWidth = 2;
            ctx.stroke();
            const symbolIdx = i < AssetGenerator.SYMBOLS.length ? i : (i % (AssetGenerator.SYMBOLS.length - 1)) + 1;
            const symbol = AssetGenerator.SYMBOLS[symbolIdx];
            if (symbol) {
                ctx.fillStyle = '#FFFFFF';
                ctx.font = `bold ${Math.floor(bs * 0.45)}px sans-serif`;
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText(symbol, bs / 2, bs / 2);
            }
            ctx.fillStyle = 'rgba(255,255,255,0.7)';
            ctx.font = `${Math.floor(bs * 0.18)}px sans-serif`;
            ctx.textAlign = 'left';
            ctx.textBaseline = 'top';
            ctx.fillText(String(i), 6, 4);
        }
        return canvas;
    }
    darkenColor(hex, amount) {
        const num = parseInt(hex.replace('#', ''), 16);
        const r = Math.max(0, (num >> 16) - amount);
        const g = Math.max(0, ((num >> 8) & 0x00FF) - amount);
        const b = Math.max(0, (num & 0x0000FF) - amount);
        return `#${(r << 16 | g << 8 | b).toString(16).padStart(6, '0')}`;
    }
}
// Color palette for block types (65 unique colors + special) — used as fallback
AssetGenerator.COLORS = [
    '#333333', // 0: empty/background
    '#FF6B6B', '#4ECDC4', '#45B7D1', '#96CEB4', '#FFEAA7',
    '#DDA0DD', '#98D8C8', '#F7DC6F', '#BB8FCE', '#85C1E9',
    '#F0B27A', '#82E0AA', '#F1948A', '#85929E', '#D7BDE2',
    '#A3E4D7', '#F9E79F', '#FADBD8', '#D5F5E3', '#EBDEF0',
    '#D4E6F1', '#FCF3CF', '#D5D8DC', '#ABEBC6', '#F5B7B1',
    '#AED6F1', '#A9DFBF', '#F5CBA7', '#D2B4DE', '#A2D9CE',
    '#FAD7A0', '#A9CCE3', '#D7DBDD', '#F9E79F', '#ABEBC6',
    '#F5B7B1', '#AED6F1', '#A9DFBF', '#F5CBA7', '#D2B4DE',
    '#E74C3C', '#3498DB', '#2ECC71', '#F39C12', '#9B59B6',
    '#1ABC9C', '#E67E22', '#2980B9', '#27AE60', '#8E44AD',
    '#D35400', '#C0392B', '#16A085', '#2C3E50', '#7D3C98',
    '#1A5276', '#D4AC0D', '#CA6F1E', '#117A65', '#6C3483',
    '#1B4F72', '#7E5109', '#784212', '#0E6655', '#4A235A',
    '#154360', // 65
];
// Symbols for card types — used as fallback
AssetGenerator.SYMBOLS = [
    '', '\u2660', '\u2665', '\u2666', '\u2663', '\u2605', '\u25CF', '\u25B2', '\u25A0', '\u25C6',
    '\u266A', '\u266B', '\u2600', '\u2601', '\u2602', '\u26A1', '\u2764', '\u273F', '\u2618', '\u2726',
    '\u25CE', '\u2295', '\u2297', '\u25B3', '\u25BD', '\u25C7', '\u25A1', '\u25CB', '\u2606', '\u2664',
    '\u2661', '\u2662', '\u2667', '\u2680', '\u2681', '\u2682', '\u2683', '\u2684', '\u2685', '\u2720',
    '\u2721', '\u2722', '\u2723', '\u2724', '\u2725', '\u2B1F', '\u2B21', '\u2B22', '\u2BC3', '\u2BC2',
    '\u25C8', '\u25C9', '\u25CA', '\u2B23', '\u2B20', '\u2B24', '\u25B6', '\u25C0', '\u25BC', '\u25B2',
    '\u2B25', '\u2B26', '\u2B27', '\u2B28', '\u2B29', '\u2B2A',
];
//# sourceMappingURL=AssetGenerator.js.map
  try { exports.HINT_FRAME = HINT_FRAME; } catch(e) {}
  try { exports.OLD_EDGE = OLD_EDGE; } catch(e) {}
  try { exports.AssetGenerator = AssetGenerator; } catch(e) {}
};

// --- ui/Renderer.js ---
__modules['ui/Renderer'] = function(exports) {
var AssetGenerator = __require('ui/AssetGenerator').AssetGenerator;
var assetUrl = __require('assetUrl').assetUrl;
var BoardProfile = __require('game/BoardProfile').BoardProfile;
var drawEffects = __require('fx/drawEffects').drawEffects;
var FACES = __require('help/pages').FACES;
var pickedOne = __require('character/roster').pickedOne;
var computeLayout = __require('ui/Layout').computeLayout;
var menuHead = __require('ui/Layout').menuHead;
var menuPicture = __require('ui/Layout').menuPicture;
var playFace = __require('ui/Layout').playFace;
var FELT = __require('ui/paint').FELT;
var FELT_DEEP = __require('ui/paint').FELT_DEEP;
var GOLD = __require('ui/paint').GOLD;
var INK = __require('ui/paint').INK;
var IVORY = __require('ui/paint').IVORY;
var RED = __require('ui/paint').RED;
var SOFT = __require('ui/paint').SOFT;
var TRACK = __require('ui/paint').TRACK;
var paintIcon = __require('ui/paint').paintIcon;
var paintKey = __require('ui/paint').paintKey;
var roundRect = __require('ui/paint').roundRect;
var write = __require('ui/paint').write;
const RAINBOW = ['#ff3b3b', '#ff8c00', '#ffd700', '#2ecc71', '#00ced1', '#1e90ff', '#9b59b6'];
const number = (n) => n.toLocaleString('en-US');
class Renderer {
    constructor(display, people, loaded, assets) {
        this.people = people;
        this.faces = new Map();
        this.helpArt = {
            block: (id) => this.assets.getBlockImage(id),
            button: (id) => this.assets.getButtonImage(id),
            face: (f) => { const img = this.faces.get(f); return img?.complete && img.naturalWidth > 0 ? img : undefined; },
        };
        this.logo = new Image();
        this.logo.onload = loaded;
        this.logo.src = assetUrl('assets/logo/imagematch_logo.webp');
        this.ctx = display.ctx;
        this.assets = assets ?? new AssetGenerator(50);
        this.layout = computeLayout(display.width, display.height);
        this.assets.updateSize(this.layout.blockSize);
    }
    /** 도움말을 처음 펼 때 두 사람의 그림을 읽는다. 읽는 대로 loaded 를 부른다. */
    loadHelpArt(loaded) {
        if (this.faces.size > 0)
            return;
        for (const f of FACES) {
            const img = new Image();
            img.onload = loaded;
            img.src = assetUrl(`assets/help/${f}.webp`);
            this.faces.set(f, img);
        }
    }
    setAssets(assets) {
        this.assets = assets;
        this.assets.updateSize(this.layout.blockSize);
    }
    setLayout(layout) {
        this.layout = layout;
        this.assets.updateSize(layout.blockSize);
    }
    get width() { return this.layout.width; }
    get height() { return this.layout.height; }
    render(renderState) {
        const ctx = this.ctx;
        // Clear
        ctx.fillStyle = FELT_DEEP;
        ctx.fillRect(0, 0, this.width, this.height);
        const { help, characters, asking } = renderState;
        const covered = asking || help !== null || characters !== null;
        switch (covered ? 0 : renderState.state) {
            case 0:
                if (asking)
                    this.drawExitScreen(renderState);
                else if (help)
                    help.draw(ctx, this.width, this.height, this.helpArt);
                else
                    characters?.draw(ctx, this.width, this.height, renderState.roster, renderState.buttons, this.people, renderState.pressed);
                break;
            case 1: // IDLE
                this.drawIdleScreen(renderState);
                break;
            case 2: // PLAY
                this.drawPlayScreen(renderState);
                break;
            case 3: // PAUSE
                this.drawPauseScreen(renderState);
                break;
            case 4: // END
                this.drawEndScreen(renderState);
                break;
            case 5: // GAMEOVER
                this.drawGameoverScreen(renderState);
                break;
        }
        if (renderState.pressed) {
            const { x, y, w, h } = renderState.pressed;
            ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
            roundRect(ctx, x, y, w, h, Math.min(w, h) * 0.14);
            ctx.fill();
        }
        if (renderState.cursor)
            this.drawCursor(renderState.cursor);
        if (!covered)
            drawEffects(ctx, renderState.fx, this.layout, this.assets, renderState.now);
        if (renderState.notice)
            this.drawNotice(renderState.notice);
    }
    drawBoard(renderState) {
        const ctx = this.ctx;
        const bs = this.layout.blockSize;
        const { startX, startY } = this.layout;
        const { board, boardWidth, boardHeight } = renderState;
        const edge = bs * 0.1;
        const danger = renderState.state === 2 && renderState.time > 0 && renderState.time <= 5;
        roundRect(ctx, startX - edge, startY - edge, bs * boardWidth + edge * 2, bs * boardHeight + edge * 2, bs * 0.2);
        ctx.fillStyle = danger ? RED : FELT;
        ctx.fill();
        // Draw empty grid background
        for (let i = 0; i < boardHeight; i++) {
            for (let j = 0; j < boardWidth; j++) {
                const x = startX + j * bs;
                const y = startY + i * bs;
                ctx.drawImage(this.assets.getBlockImage(0), x, y, bs, bs);
            }
        }
        // The last seconds are written on the cloth, under the tiles, so that they hide nothing
        if (danger)
            write(ctx, String(renderState.time), startX + bs * boardWidth / 2, startY + bs * boardHeight / 2, bs * 7, 'rgba(255, 93, 93, 0.5)', 'center', 900);
        // Draw blocks
        for (let i = 0; i < boardHeight; i++) {
            for (let j = 0; j < boardWidth; j++) {
                if (board[i] && board[i][j] !== 0) {
                    const x = startX + j * bs;
                    const y = startY + i * bs;
                    const s = bs * renderState.fx.scaleAt(renderState.now, j, i);
                    const shift = bs * renderState.fx.shiftAt(renderState.now, j, i);
                    ctx.drawImage(this.assets.getBlockImage(board[i][j]), x + shift + (bs - s) / 2, y + (bs - s) / 2, s, s);
                }
            }
        }
        // Draw hint overlay with path
        if (renderState.hintBlocks && renderState.hintBlocks.length > 0) {
            // hintBlocks[0] = click position, hintBlocks[1..] = matched blocks
            const clickHint = renderState.hintBlocks[0];
            const matchedHints = renderState.hintBlocks.slice(1);
            // Draw hint highlight on matched blocks
            for (const hint of matchedHints) {
                const x = startX + hint.x * bs;
                const y = startY + hint.y * bs;
                ctx.drawImage(this.assets.getBlockImage(66), x, y, bs, bs);
            }
            // Draw hint path lines from click position to each matched block
            if (clickHint && matchedHints.length > 0) {
                const cx = startX + clickHint.x * bs + bs / 2;
                const cy = startY + clickHint.y * bs + bs / 2;
                // Highlight click cell
                ctx.save();
                ctx.strokeStyle = 'rgba(255, 255, 0, 0.7)';
                ctx.lineWidth = 2;
                ctx.setLineDash([4, 4]);
                ctx.strokeRect(startX + clickHint.x * bs + 2, startY + clickHint.y * bs + 2, bs - 4, bs - 4);
                ctx.setLineDash([]);
                ctx.restore();
                for (const hint of matchedHints) {
                    const hx = startX + hint.x * bs + bs / 2;
                    const hy = startY + hint.y * bs + bs / 2;
                    // Path line
                    ctx.save();
                    ctx.strokeStyle = 'rgba(255, 255, 0, 0.6)';
                    ctx.lineWidth = 3;
                    ctx.shadowBlur = 8;
                    ctx.shadowColor = '#FFD700';
                    ctx.beginPath();
                    ctx.moveTo(cx, cy);
                    ctx.lineTo(hx, hy);
                    ctx.stroke();
                    // Endpoint circles
                    ctx.fillStyle = '#FFD700';
                    ctx.beginPath();
                    ctx.arc(cx, cy, 5, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.beginPath();
                    ctx.arc(hx, hy, 5, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.shadowBlur = 0;
                    ctx.shadowColor = 'transparent';
                    ctx.restore();
                }
            }
        }
    }
    /** 무지개는 막대에 고정되어 있어, 시간이 줄면 끝이 보라에서 빨강으로 내려온다. */
    drawTimerBar(rs) {
        const ctx = this.ctx;
        const { timer: t, wide } = this.layout;
        const left = Math.max(0, Math.min(1, rs.time / rs.maxTime));
        const r = Math.min(t.w, t.h) / 2;
        ctx.save();
        roundRect(ctx, t.x, t.y, t.w, t.h, r);
        ctx.fillStyle = TRACK;
        ctx.fill();
        ctx.clip();
        const rainbow = wide ? ctx.createLinearGradient(0, t.y + t.h, 0, t.y) : ctx.createLinearGradient(t.x, 0, t.x + t.w, 0);
        RAINBOW.forEach((c, i) => rainbow.addColorStop(i / (RAINBOW.length - 1), c));
        ctx.fillStyle = rainbow;
        if (wide)
            ctx.fillRect(t.x, t.y + t.h * (1 - left), t.w, t.h * left);
        else
            ctx.fillRect(t.x, t.y, t.w * left, t.h);
        ctx.restore();
    }
    drawInfo(rs) {
        const ctx = this.ctx;
        const { info, timer, wide, blockSize: bs } = this.layout;
        const low = rs.time <= 5;
        if (!wide) {
            const y = info.y + info.h * 0.5;
            const small = Math.max(12, bs * 0.3);
            const face = playFace(this.layout);
            write(ctx, `스테이지 ${rs.stage}`, face.x + face.w + bs * 0.15, y, bs * 0.5, IVORY, 'left', 800, info.w * 0.48 - face.w);
            write(ctx, number(rs.score), info.x + info.w, y - bs * 0.17, bs * 0.52, GOLD, 'right', 800, info.w * 0.48);
            write(ctx, `최고 ${number(rs.highScore)}`, info.x + info.w, y + bs * 0.3, small, SOFT, 'right', 600, info.w * 0.48);
            const cx = timer.x + timer.w / 2, cy = timer.y + timer.h / 2 + 1;
            ctx.save();
            ctx.font = `800 ${timer.h * 0.78}px sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.lineJoin = 'round';
            ctx.strokeStyle = TRACK;
            ctx.lineWidth = timer.h * 0.22;
            ctx.strokeText(String(rs.time), cx, cy);
            ctx.fillStyle = '#fff';
            ctx.fillText(String(rs.time), cx, cy);
            ctx.restore();
            return;
        }
        const right = info.x + info.w;
        const label = Math.max(12, bs * 0.34);
        const line = (name, value, row, px, color) => {
            write(ctx, name, right, info.y + bs * row, label, SOFT, 'right', 600, info.w);
            write(ctx, value, right, info.y + bs * row + label * 0.75 + px * 0.6, px, color, 'right', 800, info.w);
        };
        line('남은 시간', String(rs.time), 0.5, bs * 1.5, low ? RED : IVORY);
        line('스테이지', String(rs.stage), 3.8, bs * 0.85, IVORY);
        line('점수', number(rs.score), 6.3, bs * 0.85, GOLD);
        line('최고 점수', number(rs.highScore), 8.8, bs * 0.6, IVORY);
    }
    drawPlayScreen(rs) {
        this.drawBoard(rs);
        this.drawTimerBar(rs);
        this.drawInfo(rs);
        const face = playFace(this.layout);
        this.people.draw(this.ctx, pickedOne(rs.roster), rs.mood, face.x, face.y, face.w);
        for (const b of rs.buttons)
            this.drawPlayButton(b, rs);
    }
    drawPlayButton(b, rs) {
        const ctx = this.ctx;
        const empty = b.id === 'hint' && rs.hintCount === 0;
        ctx.save();
        if (empty)
            ctx.globalAlpha = 0.5;
        const cy = paintKey(ctx, b.x, b.y, b.w, b.h, false, this.isPressed(b, rs));
        const icon = b.id === 'mute' ? (rs.muted ? 'muted' : 'sound') : b.id === 'hint' ? 'hint' : 'pause';
        const size = b.h * 0.52;
        if (b.w < b.h * 1.8) {
            paintIcon(ctx, icon, b.x + b.w / 2, cy, size);
        }
        else {
            const px = b.h * 0.34;
            const count = b.id === 'hint' ? b.h * 0.62 : 0;
            const room = size + px * 2.4 + (count ? count + b.h * 0.12 : 0);
            const x = b.x + (b.w - room) / 2;
            paintIcon(ctx, icon, x + size / 2, cy, size);
            write(ctx, b.text ?? '', x + size + px * 0.3, cy + 1, px, INK, 'left', 800);
            if (count) {
                const cx = x + room - count / 2;
                ctx.beginPath();
                ctx.arc(cx, cy, count / 2, 0, Math.PI * 2);
                ctx.fillStyle = INK;
                ctx.fill();
                write(ctx, String(rs.hintCount), cx, cy + 1, count * 0.58, GOLD, 'center', 800, count * 0.8);
            }
        }
        ctx.restore();
    }
    drawMenu(rs) {
        for (const b of rs.buttons) {
            const cy = paintKey(this.ctx, b.x, b.y, b.w, b.h, !!b.primary, this.isPressed(b, rs));
            if (b.id === 'character') {
                const me = pickedOne(rs.roster), s = b.h * 0.78;
                this.people.draw(this.ctx, me, 'normal', b.x + b.h * 0.2, cy - s / 2, s);
                write(this.ctx, `${b.text}: ${me.name}`, b.x + (b.w + b.h) / 2, cy + 1, b.h * 0.34, INK, 'center', 800, b.w - b.h * 1.5);
                continue;
            }
            write(this.ctx, b.text ?? '', b.x + b.w / 2, cy + 1, b.h * 0.38, INK, 'center', 800, b.w * 0.9);
        }
    }
    isPressed(b, rs) {
        return rs.pressed !== null && rs.pressed.x === b.x && rs.pressed.y === b.y;
    }
    /** 제목과 그 아래의 줄들. from 은 제목 자리에서 글이 시작되는 높이(0~1). */
    drawHead(rs, title, color, lines, from = 0.1) {
        const head = menuHead(rs.state, this.layout, rs.buttons);
        const unit = Math.min(head.h * (0.94 - from) / (1.5 + lines.length * 0.85), head.w * 0.12, 64);
        const mid = head.x + head.w / 2;
        write(this.ctx, title, mid, head.y + head.h * from + unit * 0.6, unit * 1.05, color, 'center', 900, head.w);
        lines.forEach(([text, c], i) => write(this.ctx, text, mid, head.y + head.h * from + unit * (1.7 + i * 0.8), Math.max(13, unit * 0.46), c, 'center', 600, head.w));
    }
    /** 메뉴의 그림 자리 가운데에 내 캐릭터를 그린다. 자리가 너무 좁으면 그리지 않는다. */
    drawMe(rs, mood) {
        const p = menuPicture(rs.state, this.layout, rs.buttons);
        const s = Math.min(p.w, p.h);
        if (s >= 48)
            this.people.draw(this.ctx, pickedOne(rs.roster), mood, p.x + (p.w - s) / 2, p.y + (p.h - s) / 2, s, mood === 'happy');
    }
    drawLogo(rs) {
        const img = this.logo;
        if (!img.complete || img.naturalWidth === 0)
            return;
        const p = menuPicture(rs.state, this.layout, rs.buttons);
        const k = Math.min(p.w / img.naturalWidth, p.h / img.naturalHeight);
        const w = img.naturalWidth * k, h = img.naturalHeight * k;
        this.ctx.drawImage(img, p.x + (p.w - w) / 2, p.y + (p.h - h) / 2, w, h);
    }
    drawExitScreen(rs) {
        this.drawMe({ ...rs, state: 0 }, 'sad');
        this.drawHead({ ...rs, state: 0 }, '게임을 종료할까요?', IVORY, [['하던 판은 저장돼서 이어 할 수 있어요', SOFT]]);
        this.drawMenu(rs);
    }
    drawIdleScreen(rs) {
        this.drawBoard(rs);
        this.drawOverlay();
        this.drawLogo(rs);
        this.drawRule(rs);
        this.drawHead(rs, `스테이지 ${rs.stage}`, IVORY, [['빈칸을 누르면 마주 보는 같은 그림이 사라져요', SOFT]], 0.46);
        this.drawMenu(rs);
    }
    /** 이 게임의 규칙 한 줄: 두 패 사이의 빈칸을 누른다. 이번 판의 그림으로 그린다. */
    drawRule(rs) {
        const ctx = this.ctx;
        const head = menuHead(rs.state, this.layout, rs.buttons);
        const tile = this.assets.getBlockImage(rs.board.flat().find(t => t !== 0) ?? 1);
        const s = Math.min(head.h * 0.4, head.w / 5.5);
        const x = head.x + (head.w - s * 5) / 2, y = head.y;
        const mid = x + s * 2.5, cy = y + s / 2;
        for (const i of [1, 2, 3]) {
            roundRect(ctx, x + s * (i + 0.04), y + s * 0.04, s * 0.92, s * 0.92, s * 0.1);
            ctx.fillStyle = FELT;
            ctx.fill();
        }
        ctx.strokeStyle = GOLD;
        ctx.lineWidth = Math.max(2, s * 0.06);
        ctx.beginPath();
        ctx.moveTo(x + s, cy);
        ctx.lineTo(x + s * 4, cy);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(mid, cy, s * 0.22, 0, Math.PI * 2);
        ctx.fillStyle = GOLD;
        ctx.fill();
        ctx.drawImage(tile, x, y, s, s);
        ctx.drawImage(tile, x + s * 4, y, s, s);
    }
    drawPauseScreen(rs) {
        this.drawMe(rs, 'normal');
        this.drawHead(rs, '잠깐 멈춤', IVORY, [[`스테이지 ${rs.stage}, 남은 시간 ${rs.time}초`, SOFT], [`점수 ${number(rs.score)}`, GOLD]]);
        this.drawMenu(rs);
        write(this.ctx, `v${BoardProfile.versionName}`, this.width - 12, this.height - 14, 12, SOFT, 'right', 500);
    }
    drawEndScreen(rs) {
        this.drawBoard(rs);
        this.drawOverlay();
        this.drawMe(rs, 'happy');
        this.drawHead(rs, `스테이지 ${rs.stage} 완료!`, GOLD, [[`점수 ${number(rs.score)}`, IVORY]]);
        this.drawMenu(rs);
    }
    drawGameoverScreen(rs) {
        const best = rs.score > 0 && rs.score >= rs.highScore;
        this.drawMe(rs, best ? 'happy' : 'sad');
        this.drawHead(rs, '게임 오버', IVORY, [
            [`스테이지 ${rs.stage}, 점수 ${number(rs.score)}`, GOLD],
            [best ? '지금까지 가장 높은 점수예요!' : `최고 점수 ${number(rs.highScore)}`, SOFT],
        ]);
        this.drawMenu(rs);
    }
    drawCursor(r) {
        const ctx = this.ctx;
        const w = Math.max(3, this.layout.blockSize * 0.08);
        ctx.save();
        roundRect(ctx, r.x, r.y, r.w, r.h, Math.min(r.w, r.h) * 0.18);
        // A dark rim keeps the gold visible on light tiles and gold buttons
        ctx.strokeStyle = INK;
        ctx.lineWidth = w * 2.2;
        ctx.stroke();
        ctx.strokeStyle = GOLD;
        ctx.lineWidth = w;
        ctx.stroke();
        ctx.restore();
    }
    /** 잠깐 보이는 알림. 어느 화면에서도 단추를 가리지 않는 맨 위에 놓는다. */
    drawNotice(text) {
        const ctx = this.ctx;
        const size = Math.max(13, Math.min(20, this.width / 28));
        ctx.save();
        ctx.font = `700 ${size}px sans-serif`;
        const w = Math.min(this.width - 16, ctx.measureText(text).width + size * 2.4);
        const h = size * 2.2;
        roundRect(ctx, (this.width - w) / 2, 8, w, h, h / 2);
        ctx.fillStyle = INK;
        ctx.fill();
        write(ctx, text, this.width / 2, 8 + h / 2, size, IVORY, 'center', 700, w - size);
        ctx.restore();
    }
    drawOverlay() {
        this.ctx.fillStyle = 'rgba(13, 53, 44, 0.9)';
        this.ctx.fillRect(0, 0, this.width, this.height);
    }
}
//# sourceMappingURL=Renderer.js.map
  try { exports.RAINBOW = RAINBOW; } catch(e) {}
  try { exports.number = number; } catch(e) {}
  try { exports.Renderer = Renderer; } catch(e) {}
};

// --- fx/drawEffects.js ---
__modules['fx/drawEffects'] = function(exports) {
var easeOutBack = __require('fx/Effects').easeOutBack;
var flightPose = __require('fx/Effects').flightPose;
const TAU = Math.PI * 2;
function drawEffects(ctx, fx, l, assets, real) {
    const now = fx.now(real);
    const bs = l.blockSize;
    const px = (x) => l.startX + x * bs;
    const py = (y) => l.startY + y * bs;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    const f = fx.flight;
    if (f) {
        const t = now - f.born;
        const cx = px(f.x + 0.5);
        const cy = py(f.y + 0.5);
        ctx.lineCap = 'round';
        for (const tile of f.tiles) {
            const p = flightPose(tile, f, t);
            const x = px(p.x + 0.5);
            const y = py(p.y + 0.5);
            // A wide faint stroke under a thin bright one: a glow without shadowBlur, which is slow on phones
            for (const [w, c] of [[0.22, 'rgba(0, 255, 255, 0.3)'], [0.07, '#ffffff']]) {
                ctx.strokeStyle = c;
                ctx.lineWidth = bs * w;
                ctx.beginPath();
                ctx.moveTo(x, y);
                ctx.lineTo(cx, cy);
                ctx.stroke();
            }
        }
        for (const tile of f.tiles) {
            const p = flightPose(tile, f, t);
            const s = bs * p.scale;
            ctx.drawImage(assets.getBlockImage(tile.type), px(p.x + 0.5) - s / 2, py(p.y + 0.5) - s / 2, s, s);
        }
    }
    for (const r of fx.rings) {
        const t = Math.max(0, (now - r.born) / r.ms);
        const k = 1 - (1 - t) ** 3;
        ctx.globalAlpha = 1 - t;
        ctx.strokeStyle = r.color;
        ctx.lineWidth = Math.max(1, bs * 0.16 * (1 - t));
        ctx.beginPath();
        ctx.arc(px(r.x), py(r.y), bs * (0.25 + r.size * 0.75 * k), 0, TAU);
        ctx.stroke();
    }
    for (const p of fx.particles) {
        const s = (now - p.born) / 1000;
        if (s < 0)
            continue;
        const size = p.size * bs;
        ctx.globalAlpha = Math.min(1, (1 - (now - p.born) / p.ms) * 2);
        ctx.fillStyle = p.color;
        ctx.save();
        ctx.translate(px(p.x + p.vx * s), py(p.y + p.vy * s + p.gravity * s * s / 2));
        ctx.rotate(p.spin * s);
        if (p.shape === 0) {
            ctx.beginPath();
            ctx.arc(0, 0, size * 0.6, 0, TAU);
            ctx.fill();
        }
        else if (p.shape === 1) {
            ctx.fillRect(-size / 2, -size / 2, size, size * 1.4);
        }
        else {
            ctx.rotate(Math.PI / 4);
            ctx.fillRect(-size / 2, -size / 2, size, size);
        }
        ctx.restore();
    }
    for (const t of fx.floats) {
        const k = (now - t.born) / t.ms;
        if (k < 0)
            continue;
        const size = bs * t.size * (k < 0.15 ? easeOutBack(k / 0.15) : 1);
        ctx.globalAlpha = Math.min(1, (1 - k) * 2.5);
        outlined(ctx, t.text, px(t.x), py(t.y) - bs * 0.9 * (1 - (1 - k) ** 2), size, t.color, l);
    }
    if (fx.banner) {
        const b = fx.banner;
        const k = (now - b.born) / b.ms;
        // 도장처럼 크게 떨어져 자리 잡고, 머물다 사라진다
        const scale = k < 0.14 ? 2 - easeOutBack(k / 0.14) : 1;
        ctx.globalAlpha = Math.min(1, k / 0.06, (1 - k) * 4);
        outlined(ctx, b.text, l.width / 2, py(5), bs * 1.05 * Math.max(0.2, scale), b.color, l);
    }
    ctx.restore();
}
/** 어두운 테두리를 두른 글자. 화면 밖으로 나가지 않게 한다. */
function outlined(ctx, text, x, y, size, color, l) {
    if (size < 1)
        return;
    ctx.font = `900 ${size}px sans-serif`;
    const half = ctx.measureText(text).width / 2 + size * 0.15;
    const cx = half * 2 >= l.width ? l.width / 2 : Math.max(half, Math.min(l.width - half, x));
    ctx.strokeStyle = '#1a1a2e';
    ctx.lineWidth = size * 0.22;
    ctx.strokeText(text, cx, y);
    ctx.fillStyle = color;
    ctx.fillText(text, cx, y);
}
//# sourceMappingURL=drawEffects.js.map
  try { exports.TAU = TAU; } catch(e) {}
  try { exports.drawEffects = drawEffects; } catch(e) {}
  try { exports.outlined = outlined; } catch(e) {}
};

__require('main');
})();
