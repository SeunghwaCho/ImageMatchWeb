import { AssetGenerator } from './AssetGenerator';
import { assetUrl } from '../assetUrl';
import { inApp } from '../app/native';
import { BoardProfile, GAME_RULES, OLD_ART, PLAIN_TILES, WALL } from '../game/BoardProfile';
import { GameStateValue } from '../game/GameState';
import { Display } from '../display/Display';
import { Effects } from '../fx/Effects';
import { drawEffects } from '../fx/drawEffects';
import { HelpArt, HelpBook } from '../help/HelpBook';
import { FACES, Face } from '../help/pages';
import { CharacterScreen } from '../character/CharacterScreen';
import { FaceArt } from '../character/FaceArt';
import { Mood, Roster, pickedOne } from '../character/roster';
import { Records } from '../game/Records';
import { boardNote } from '../game/levels';
import { FILL, FOOT, OpeningLook, openingLogo, popOf, scatter } from './Opening';
import { StageScreen } from './StageScreen';
import { Button, Layout, Rect, computeLayout, menuHead, menuPicture, playFace } from './Layout';
import { FELT, FELT_DEEP, GOLD, INK, IVORY, RED, SOFT, TRACK, paintIcon, paintKey, paintStar, roundRect, write } from './paint';

const RAINBOW = ['#ff3b3b', '#ff8c00', '#ffd700', '#2ecc71', '#00ced1', '#1e90ff', '#9b59b6'];
/** 로고 뒤에 놓는 패. 사진과 이름 타일은 빼고, 새로 그린 타일만 쓴다. */
const WALLPAPER = PLAIN_TILES.filter(t => !OLD_ART.includes(t));
/** 다 놓인 패의 진하기. 더 진하면 로고의 글자가 묻힌다. */
const WALLPAPER_MOST = 0.6;
const number = (n: number): string => n.toLocaleString('en-US');

export interface RenderState {
  board: number[][];
  boardWidth: number;
  boardHeight: number;
  state: number; // GameStateValue
  score: number;
  highScore: number;
  stage: number;
  time: number;
  maxTime: number;
  hintCount: number;
  hintBlocks: { x: number; y: number; type: number }[];
  muted: boolean;
  buttons: Button[];
  fx: Effects;
  /** 프레임의 시각(performance.now). */
  now: number;
  /** 지금 누르고 있는 자리. */
  pressed: Rect | null;
  /** 글쇠·조이패드의 커서 자리. */
  cursor: Rect | null;
  /** 펼친 도움말. 있으면 게임 대신 이것을 그린다. */
  help: HelpBook | null;
  /** 잠깐 보이는 알림. */
  notice: string | null;
  roster: Roster;
  mood: Mood;
  /** 펼친 캐릭터 고르기. */
  characters: CharacterScreen | null;
  /** 앱을 닫을지 묻는 중이다. */
  asking: boolean;
  /** 설정 화면을 폈다. */
  settings: boolean;
  /** 하던 판을 멈춰 두고 첫 화면에 와 있다. */
  going: boolean;
  /** 얼어 있는 빈칸. */
  ice: { x: number; y: number }[];
  /** 지금 이기면 받을 별. 이긴 화면에서는 받은 별. */
  stars: number;
  /** 이긴 화면: 이 스테이지(오늘의 퍼즐)에서 전보다 별을 더 받았다. */
  better: boolean;
  /** 지금까지 간 데. */
  highStage: number;
  records: Records;
  /** 펼친 스테이지 고르기. */
  stages: StageScreen | null;
  /** 오늘의 퍼즐을 하는 중이면 그날(2027-01-01). */
  daily: string | null;
  /** 켤 때의 로고 화면. */
  opening: OpeningLook | null;
}

/** 2027-01-01 → 1월 1일 */
const dayName = (day: string): string => `${Number(day.slice(5, 7))}월 ${Number(day.slice(8))}일`;
const stageName = (rs: RenderState): string => (rs.daily ? '오늘의 퍼즐' : `스테이지 ${rs.stage}`);

export class Renderer {
  private ctx: CanvasRenderingContext2D;
  private assets: AssetGenerator;
  private layout: Layout;
  private faces = new Map<Face, HTMLImageElement>();
  private helpArt: HelpArt = {
    block: (id) => this.assets.getBlockImage(id),
    cell: (what) => this.assets.getCellImage(what),
    button: (id) => this.assets.getButtonImage(id),
    face: (f) => { const img = this.faces.get(f); return img?.complete && img.naturalWidth > 0 ? img : undefined; },
  };

  private logo = new Image();
  /** 로고 뒤에 패를 놓는 차례. */
  private order: number[] = [];
  private door = new Image();

  constructor(display: Display, private people: FaceArt, loaded: () => void, assets?: AssetGenerator) {
    this.logo.onload = this.logo.onerror = loaded;
    this.logo.src = assetUrl('assets/logo/imagematch_logo.webp');
    if (inApp()) {
      this.door.onload = loaded;
      this.door.src = assetUrl('assets/icons/exit.png');
    }
    this.ctx = display.ctx;
    this.assets = assets ?? new AssetGenerator(50);
    this.layout = computeLayout(display.width, display.height);
    this.assets.updateSize(this.layout.blockSize);
  }

  /** 도움말을 처음 펼 때 두 사람의 그림을 읽는다. 읽는 대로 loaded 를 부른다. */
  loadHelpArt(loaded: () => void): void {
    if (this.faces.size > 0) return;
    for (const f of FACES) {
      const img = new Image();
      img.onload = loaded;
      img.src = assetUrl(`assets/help/${f}.webp`);
      this.faces.set(f, img);
    }
  }

  /** 로고 그림을 읽었거나 읽지 못하는 것이 정해졌다. */
  get logoSettled(): boolean { return this.logo.complete; }

  setAssets(assets: AssetGenerator): void {
    this.assets = assets;
    this.assets.updateSize(this.layout.blockSize);
  }

  setLayout(layout: Layout): void {
    this.layout = layout;
    this.assets.updateSize(layout.blockSize);
  }

  private get width(): number { return this.layout.width; }
  private get height(): number { return this.layout.height; }

  render(renderState: RenderState): void {
    const ctx = this.ctx;

    // Clear
    ctx.fillStyle = FELT_DEEP;
    ctx.fillRect(0, 0, this.width, this.height);

    const { help, characters, stages, asking, settings, opening } = renderState;
    if (opening?.leave === 0) {
      this.drawOpening(opening, renderState);
      if (renderState.notice) this.drawNotice(renderState.notice);
      return;
    }
    const covered = asking || settings || help !== null || characters !== null || stages !== null;
    switch (covered ? 0 : renderState.state) {
      case 0:
        if (asking) this.drawExitScreen(renderState);
        else if (settings) this.drawSettings(renderState);
        else if (help) help.draw(ctx, this.width, this.height, this.helpArt);
        else if (characters) characters.draw(ctx, this.width, this.height, renderState.roster, renderState.buttons, this.people, renderState.pressed);
        else stages?.draw(ctx, this.width, this.height, renderState.highStage, renderState.stage, renderState.records, renderState.buttons, renderState.pressed);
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
    const door = renderState.buttons.find(b => b.id === 'exit');
    const onDoor = door !== undefined && this.isPressed(door, renderState);
    if (door) this.drawDoor(door, onDoor);
    if (renderState.pressed && !onDoor && !opening) {
      const { x, y, w, h } = renderState.pressed;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
      roundRect(ctx, x, y, w, h, Math.min(w, h) * 0.14);
      ctx.fill();
    }
    if (renderState.cursor && !opening) this.drawCursor(renderState.cursor);
    if (!covered) drawEffects(ctx, renderState.fx, this.layout, this.assets, renderState.now);
    if (opening) this.drawOpening(opening, renderState);
    if (renderState.notice) this.drawNotice(renderState.notice);
  }

  /** 나가기 단추. 그림을 읽지 못했으면 × 를 적는다: 단추가 보이지 않으면 안 된다. */
  private drawDoor(b: Rect, pressed: boolean): void {
    const { door, ctx } = this, y = b.y + (pressed ? 2 : 0);
    if (door.complete && door.naturalWidth > 0) ctx.drawImage(door, b.x, y, b.w, b.h);
    else write(ctx, '×', b.x + b.w / 2, y + b.h / 2, b.h * 0.8, IVORY, 'center', 800);
  }

  private drawBoard(renderState: RenderState): void {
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
    if (danger) write(ctx, String(renderState.time), startX + bs * boardWidth / 2, startY + bs * boardHeight / 2, bs * 7, 'rgba(255, 93, 93, 0.5)', 'center', 900);

    for (const c of renderState.ice) ctx.drawImage(this.assets.getCellImage('ice'), startX + c.x * bs, startY + c.y * bs, bs, bs);

    // Draw blocks
    for (let i = 0; i < boardHeight; i++) {
      for (let j = 0; j < boardWidth; j++) {
        if (board[i] && board[i][j] !== 0) {
          const x = startX + j * bs;
          const y = startY + i * bs;
          const s = bs * renderState.fx.scaleAt(renderState.now, j, i);
          const shift = bs * renderState.fx.shiftAt(renderState.now, j, i);
          const picture = board[i][j] === WALL ? this.assets.getCellImage('wall') : this.assets.getBlockImage(board[i][j]);
          ctx.drawImage(picture, x + shift + (bs - s) / 2, y + (bs - s) / 2, s, s);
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
  private drawTimerBar(rs: RenderState): void {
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
    if (wide) ctx.fillRect(t.x, t.y + t.h * (1 - left), t.w, t.h * left);
    else ctx.fillRect(t.x, t.y, t.w * left, t.h);
    ctx.restore();
    // 시간이 여기까지 남아 있으면 별을 하나 더 받는다
    for (const share of GAME_RULES.starShares) {
      const on = rs.time >= rs.maxTime * share, s = r * 0.62;
      if (wide) paintStar(ctx, t.x + t.w / 2, t.y + t.h * (1 - share), s, on);
      else paintStar(ctx, t.x + t.w * share, t.y + t.h / 2, s, on);
    }
  }

  private drawInfo(rs: RenderState): void {
    const ctx = this.ctx;
    const { info, timer, wide, blockSize: bs } = this.layout;
    const low = rs.time <= 5;
    if (!wide) {
      const y = info.y + info.h * 0.5;
      const small = Math.max(12, bs * 0.3);
      const face = playFace(this.layout);
      const name = this.layout.door ? 0.6 : 0.48, rest = 0.96 - name; // 나가기 단추가 있으면 자리가 좁다
      write(ctx, stageName(rs), face.x + face.w + bs * 0.15, y, bs * 0.5, IVORY, 'left', 800, info.w * name - face.w);
      write(ctx, number(rs.score), info.x + info.w, y - bs * 0.17, bs * 0.52, GOLD, 'right', 800, info.w * rest);
      write(ctx, rs.daily ? dayName(rs.daily) : `최고 ${number(rs.highScore)}`, info.x + info.w, y + bs * 0.3, small, SOFT, 'right', 600, info.w * rest);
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
    const line = (name: string, value: string, row: number, px: number, color: string): void => {
      write(ctx, name, right, info.y + bs * row, label, SOFT, 'right', 600, info.w);
      write(ctx, value, right, info.y + bs * row + label * 0.75 + px * 0.6, px, color, 'right', 800, info.w);
    };
    line('남은 시간', String(rs.time), 0.5, bs * 1.5, low ? RED : IVORY);
    if (rs.daily) line('오늘의 퍼즐', dayName(rs.daily), 3.8, bs * 0.85, IVORY);
    else line('스테이지', String(rs.stage), 3.8, bs * 0.85, IVORY);
    line('점수', number(rs.score), 6.3, bs * 0.85, GOLD);
    if (!rs.daily) line('최고 점수', number(rs.highScore), 8.8, bs * 0.6, IVORY);
  }

  private drawPlayScreen(rs: RenderState): void {
    this.drawBoard(rs);
    this.drawTimerBar(rs);
    this.drawInfo(rs);
    const face = playFace(this.layout);
    this.people.draw(this.ctx, pickedOne(rs.roster), rs.mood, face.x, face.y, face.w);
    for (const b of rs.buttons) if (b.id !== 'exit') this.drawPlayButton(b, rs);
  }

  private drawPlayButton(b: Button, rs: RenderState): void {
    const ctx = this.ctx;
    const empty = b.id === 'hint' && rs.hintCount === 0;
    ctx.save();
    if (empty) ctx.globalAlpha = 0.5;
    const cy = paintKey(ctx, b.x, b.y, b.w, b.h, false, this.isPressed(b, rs));
    const icon = b.id === 'mute' ? (rs.muted ? 'muted' : 'sound') : b.id === 'hint' ? 'hint' : 'pause';
    const size = b.h * 0.52;
    if (b.w < b.h * 1.8) {
      paintIcon(ctx, icon, b.x + b.w / 2, cy, size);
    } else {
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

  private drawMenu(rs: RenderState): void {
    for (const b of rs.buttons) {
      if (b.id === 'exit') continue;
      const cy = paintKey(this.ctx, b.x, b.y, b.w, b.h, !!b.primary, this.isPressed(b, rs));
      if (b.id === 'character') {
        const me = pickedOne(rs.roster), s = b.h * 0.78;
        this.people.draw(this.ctx, me, 'normal', b.x + b.h * 0.2, cy - s / 2, s);
        write(this.ctx, b.text ?? '', b.x + (b.w + b.h * 0.85) / 2, cy + 1, b.h * 0.38, INK, 'center', 800, b.w - b.h * 1.2);
        continue;
      }
      write(this.ctx, b.text ?? '', b.x + b.w / 2, cy + 1, b.h * 0.38, INK, 'center', 800, b.w * 0.9);
    }
  }

  private isPressed(b: Button, rs: RenderState): boolean {
    return rs.pressed !== null && rs.pressed.x === b.x && rs.pressed.y === b.y;
  }

  /** 제목과 그 아래의 줄들. from 은 제목 자리에서 글이 시작되는 높이(0~1). */
  private drawHead(rs: RenderState, title: string, color: string, lines: [string, string][], from = 0.1): void {
    const head = menuHead(rs.state as GameStateValue, this.layout, rs.buttons);
    const unit = Math.min(head.h * (0.94 - from) / (1.5 + lines.length * 0.85), head.w * 0.12, 64);
    const mid = head.x + head.w / 2;
    write(this.ctx, title, mid, head.y + head.h * from + unit * 0.6, unit * 1.05, color, 'center', 900, head.w);
    lines.forEach(([text, c], i) => write(this.ctx, text, mid, head.y + head.h * from + unit * (1.7 + i * 0.8), Math.max(13, unit * 0.46), c, 'center', 600, head.w));
  }

  /** 메뉴의 그림 자리 가운데에 내 캐릭터를 그린다. 자리가 너무 좁으면 그리지 않는다. */
  private drawMe(rs: RenderState, mood: Mood): void {
    const p = menuPicture(rs.state as GameStateValue, this.layout, rs.buttons);
    const s = Math.min(p.w, p.h);
    if (s >= 48) this.people.draw(this.ctx, pickedOne(rs.roster), mood, p.x + (p.w - s) / 2, p.y + (p.h - s) / 2, s, mood === 'happy');
  }

  /** 시작 메뉴에서 로고의 자리. */
  private menuLogo(rs: RenderState): Rect {
    const p = menuPicture(rs.state as GameStateValue, this.layout, rs.buttons);
    const { naturalWidth, naturalHeight } = this.logo;
    const k = Math.min(p.w / naturalWidth, p.h / naturalHeight);
    const w = naturalWidth * k, h = naturalHeight * k;
    return { x: p.x + (p.w - w) / 2, y: p.y + (p.h - h) / 2, w, h };
  }

  private drawLogo(rs: RenderState): void {
    if (!this.logo.complete || this.logo.naturalWidth === 0 || rs.opening?.logo) return; // 넘어오는 중인 로고는 drawOpening 이 그린다
    const { x, y, w, h } = this.menuLogo(rs);
    this.ctx.drawImage(this.logo, x, y, w, h);
  }

  /** 켤 때의 로고. 넘어가는 동안에는 이미 그린 다음 화면 위에 겹쳐 걷힌다. */
  private drawOpening({ logo: shown, rise, leave }: OpeningLook, rs: RenderState): void {
    const { ctx, width, height, logo } = this, rest = 1 - leave;
    ctx.save();
    ctx.globalAlpha = rest;
    ctx.fillStyle = FELT;
    ctx.fillRect(0, 0, width, height);
    if (!shown) {
      ctx.restore();
      return;
    }
    if (rise > 0) this.drawWallpaper(rise, rest * WALLPAPER_MOST);
    ctx.globalAlpha = rest;
    const mist = ctx.createLinearGradient(0, height - FOOT * 1.6, 0, height - FOOT * 0.8);
    mist.addColorStop(0, 'rgba(34, 117, 97, 0)');
    mist.addColorStop(1, FELT);
    ctx.fillStyle = mist;
    ctx.fillRect(0, height - FOOT * 1.6, width, FOOT * 1.6);
    write(ctx, `chobocho.com  ·  버전 ${BoardProfile.versionName}`, width / 2, height - FOOT / 2, Math.max(13, Math.min(18, Math.min(width, height) / 42)), IVORY, 'center', 500, width - 24);
    if (!logo.complete) { /* 아직 읽는 중 */ }
    else if (logo.naturalWidth === 0) write(ctx, "Chobocho's ImageMatch", width / 2, (height - FOOT) / 2, Math.min(48, width / 10), GOLD, 'center', 900, width - 24);
    else {
      const from = openingLogo(width, height, logo.naturalHeight / logo.naturalWidth);
      // 시작 메뉴에는 로고가 있으니 사라지지 않고 그 자리로 간다
      const home = rs.state === 1 && leave > 0 ? this.menuLogo(rs) : null;
      if (home) ctx.globalAlpha = 1;
      const to = home ?? from, at = (a: number, b: number): number => a + (b - a) * leave;
      ctx.drawImage(logo, at(from.x, to.x), at(from.y, to.y), at(from.w, to.w), at(from.h, to.h));
    }
    ctx.restore();
  }

  /** 벽돌처럼 반 칸씩 어긋난 자리에 패를 하나씩 놓는다. 언제나 같은 그림, 같은 차례다. */
  private drawWallpaper(rise: number, alpha: number): void {
    const { ctx, width, height } = this;
    const s = Math.max(40, Math.min(width, height) / 7), step = s * 1.08;
    const cols = Math.ceil(width / step) + 1, rows = Math.ceil((height + s * 0.3) / step), all = cols * rows, count = Math.round(all * FILL);
    if (this.order.length !== all) this.order = scatter(all);
    this.order.slice(0, count).forEach((place, nth) => {
      const pop = popOf(rise, nth, count);
      if (pop === 0) return;
      const col = place % cols, row = Math.floor(place / cols), size = s * (0.7 + 0.3 * pop), gap = (s - size) / 2;
      ctx.globalAlpha = alpha * pop;
      ctx.drawImage(this.assets.getBlockImage(WALLPAPER[(row * 17 + col * 5) % WALLPAPER.length]),
        col * step - step * (row % 2 ? 0.75 : 0.25) + gap, row * step - s * 0.3 + gap, size, size);
    });
  }

  private drawSettings(rs: RenderState): void {
    this.drawMe({ ...rs, state: 0 }, 'normal');
    this.drawHead({ ...rs, state: 0 }, '설정', IVORY, [[`chobocho.com · 버전 ${BoardProfile.versionName}`, SOFT]]);
    this.drawMenu(rs);
  }

  private drawExitScreen(rs: RenderState): void {
    this.drawMe({ ...rs, state: 0 }, 'sad');
    this.drawHead({ ...rs, state: 0 }, '게임을 그만할까요?', IVORY, [[rs.daily ? '하던 오늘의 퍼즐은 저장되지 않아요' : '하던 판은 저장돼서 이어 할 수 있어요', SOFT]]);
    this.drawMenu(rs);
  }

  private drawIdleScreen(rs: RenderState): void {
    // 멈춰 둔 판은 비치지 않게 한다: 시계가 선 동안 짝을 찾을 수 있다
    if (!rs.going) {
      this.drawBoard(rs);
      this.drawOverlay();
    }
    this.drawLogo(rs);
    this.drawRule(rs);
    const note: [string, string] = [rs.going ? `하던 판 · 남은 시간 ${rs.time}초 · 점수 ${number(rs.score)}` : boardNote(rs.board.some(row => row.includes(WALL)), rs.ice.length > 0, rs.maxTime), SOFT];
    this.drawHead(rs, stageName(rs), IVORY, rs.daily ? [[this.dailyLine(rs, rs.daily), GOLD], note] : [note], 0.46);
    this.drawMenu(rs);
  }

  /** 오늘의 퍼즐의 날짜와 지금까지의 기록. */
  private dailyLine(rs: RenderState, day: string): string {
    const got = rs.records.dailyStars(day), streak = rs.records.streakOn(day);
    return [dayName(day), got ? `별 ${got}개` : '', streak ? `${streak}일째 성공` : ''].filter(Boolean).join(' · ');
  }

  /** 이 게임의 규칙 한 줄: 두 패 사이의 빈칸을 누른다. 이번 판의 그림으로 그린다. */
  private drawRule(rs: RenderState): void {
    const ctx = this.ctx;
    const head = menuHead(rs.state as GameStateValue, this.layout, rs.buttons);
    const tile = this.assets.getBlockImage(rs.board.flat().find(t => t !== 0 && t !== WALL) ?? 1);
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

  private drawPauseScreen(rs: RenderState): void {
    this.drawMe(rs, 'normal');
    this.drawHead(rs, '잠깐 멈춤', IVORY, [[`${stageName(rs)}, 남은 시간 ${rs.time}초`, SOFT], [`점수 ${number(rs.score)}`, GOLD]]);
    this.drawMenu(rs);
    write(this.ctx, `v${BoardProfile.versionName}`, this.width - 12, this.height - 14, 12, SOFT, 'right', 500);
  }

  private drawEndScreen(rs: RenderState): void {
    this.drawBoard(rs);
    this.drawOverlay();
    this.drawMe(rs, 'happy');
    const head = menuHead(rs.state as GameStateValue, this.layout, rs.buttons);
    const s = Math.min(head.h * 0.17, head.w * 0.09);
    for (const i of [0, 1, 2]) paintStar(this.ctx, head.x + head.w / 2 + (i - 1) * s * 2.5, head.y + s * (i === 1 ? 1.15 : 1.4), s, i < rs.stars);
    const result = rs.daily ? `${rs.records.streakOn(rs.daily)}일째 성공 · 점수 ${number(rs.score)}` : `점수 ${number(rs.score)}`;
    const word = rs.better ? '별을 새로 모았어요!' : rs.stars < 3 ? '시간이 더 남으면 별을 더 받아요' : '완벽해요!';
    this.drawHead(rs, `${stageName(rs)} 완료!`, GOLD, [[result, IVORY], [word, SOFT]], 0.42);
    this.drawMenu(rs);
  }

  private drawGameoverScreen(rs: RenderState): void {
    const best = !rs.daily && rs.score > 0 && rs.score >= rs.highScore;
    this.drawMe(rs, best ? 'happy' : 'sad');
    this.drawHead(rs, '게임 오버', IVORY, [
      [`${stageName(rs)}, 점수 ${number(rs.score)}`, GOLD],
      [rs.daily ? '오늘 안에는 몇 번이고 다시 할 수 있어요' : best ? '지금까지 가장 높은 점수예요!' : `최고 점수 ${number(rs.highScore)}`, SOFT],
    ]);
    this.drawMenu(rs);
  }

  private drawCursor(r: Rect): void {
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
  private drawNotice(text: string): void {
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

  private drawOverlay(): void {
    this.ctx.fillStyle = 'rgba(13, 53, 44, 0.9)';
    this.ctx.fillRect(0, 0, this.width, this.height);
  }
}
