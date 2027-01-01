import { AssetGenerator } from './AssetGenerator';
import { assetUrl } from '../assetUrl';
import { BoardProfile } from '../game/BoardProfile';
import { Display } from '../display/Display';
import { Effects } from '../fx/Effects';
import { drawEffects } from '../fx/drawEffects';
import { HelpArt, HelpBook } from '../help/HelpBook';
import { FACES, Face } from '../help/pages';
import { Button, Layout, Rect, computeLayout } from './Layout';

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
}

export class Renderer {
  private ctx: CanvasRenderingContext2D;
  private assets: AssetGenerator;
  private layout: Layout;
  private faces = new Map<Face, HTMLImageElement>();
  private helpArt: HelpArt = {
    block: (id) => this.assets.getBlockImage(id),
    button: (id) => this.assets.getButtonImage(id),
    face: (f) => { const img = this.faces.get(f); return img?.complete && img.naturalWidth > 0 ? img : undefined; },
  };

  constructor(display: Display, assets?: AssetGenerator) {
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
    ctx.fillStyle = '#0f0f23';
    ctx.fillRect(0, 0, this.width, this.height);

    switch (renderState.help ? 0 : renderState.state) {
      case 0:
        renderState.help?.draw(ctx, this.width, this.height, this.helpArt);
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
      ctx.fillRect(x, y, w, h);
    }
    if (renderState.cursor) this.drawCursor(renderState.cursor);
    if (!renderState.help) drawEffects(ctx, renderState.fx, this.layout, this.assets, renderState.now);
    if (renderState.notice) this.drawNotice(renderState.notice);
  }

  private drawBoard(renderState: RenderState): void {
    const ctx = this.ctx;
    const bs = this.layout.blockSize;
    const { startX, startY } = this.layout;
    const { board, boardWidth, boardHeight } = renderState;

    // Draw empty grid background
    for (let i = 0; i < boardHeight; i++) {
      for (let j = 0; j < boardWidth; j++) {
        const x = startX + j * bs;
        const y = startY + i * bs;
        ctx.drawImage(this.assets.getBlockImage(0), x, y, bs, bs);
      }
    }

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

  private drawTimerBar(renderState: RenderState): void {
    const ctx = this.ctx;
    const bs = this.layout.blockSize;
    const { startX, startY, endX } = this.layout;
    const barY = startY - bs;
    const barW = endX - startX;
    const barH = bs - 10;

    // Background
    ctx.fillStyle = '#1a1a2e';
    ctx.fillRect(startX, barY, barW, barH);

    // Timer fill
    const ratio = Math.max(0, renderState.time / renderState.maxTime);
    const fillW = barW * ratio;

    // Rainbow gradient across the filled portion
    if (fillW > 0) {
      const gradient = ctx.createLinearGradient(startX, barY, startX + fillW, barY);
      gradient.addColorStop(0.0, '#FF0000');   // red
      gradient.addColorStop(0.14, '#FF8C00');  // orange
      gradient.addColorStop(0.28, '#FFD700');  // yellow
      gradient.addColorStop(0.42, '#2ECC71');  // green
      gradient.addColorStop(0.57, '#00CED1');  // cyan
      gradient.addColorStop(0.71, '#1E90FF');  // blue
      gradient.addColorStop(0.85, '#9B59B6');  // violet
      gradient.addColorStop(1.0, '#FF0000');   // red
      ctx.fillStyle = gradient;
      ctx.fillRect(startX, barY, fillW, barH);
    }

    // Border
    ctx.strokeStyle = '#333';
    ctx.lineWidth = 2;
    ctx.strokeRect(startX, barY, barW, barH);

    // Time text
    ctx.fillStyle = '#FFF';
    ctx.font = `bold ${Math.floor(barH * 0.6)}px monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${renderState.time}`, startX + barW / 2, barY + barH / 2);

    // Countdown warning
    if (renderState.time > 0 && renderState.time <= 5) {
      ctx.fillStyle = 'rgba(231, 76, 60, 0.3)';
      ctx.fillRect(startX, startY, bs * 8, bs * 12);

      ctx.fillStyle = '#E74C3C';
      ctx.font = `bold ${bs * 3}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        String(renderState.time),
        startX + bs * 4,
        startY + bs * 5
      );
    }
  }

  private drawScore(renderState: RenderState): void {
    const ctx = this.ctx;
    const bs = this.layout.blockSize;
    const { endX } = this.layout;
    const numH = Math.floor(bs * 0.4);

    // Score at top right (above timer bar)
    ctx.fillStyle = '#AAA';
    ctx.font = `${numH}px monospace`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.fillText(
      `SCORE: ${String(renderState.score).padStart(8, '0')}`,
      endX,
      2
    );
  }

  private drawStageAndButtons(renderState: RenderState): void {
    const ctx = this.ctx;
    const bs = this.layout.blockSize;
    const { startX, endX, endY } = this.layout;
    const infoY = endY + Math.floor(bs * 0.2);
    const numH = Math.floor(bs * 0.5);

    // Stage number
    ctx.fillStyle = '#FFF';
    ctx.font = `bold ${numH}px monospace`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(
      `STAGE ${String(renderState.stage).padStart(4, '0')}`,
      startX,
      infoY
    );

    for (const b of renderState.buttons) {
      if (b.id === 'mute') {
        this.drawMuteIcon(b.x, b.y, b.w, renderState.muted);
        continue;
      }
      this.drawButton(b);
      if (b.id === 'hint') {
        ctx.fillStyle = '#FFF';
        ctx.font = `bold ${Math.floor(bs * 0.4)}px monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(renderState.hintCount), b.x + bs + bs * 0.4, b.y + bs / 2);
      }
    }

    // High score at bottom
    ctx.fillStyle = '#888';
    ctx.font = `${Math.floor(bs * 0.35)}px monospace`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(
      `HIGH: ${String(renderState.highScore).padStart(8, '0')}`,
      startX,
      infoY + bs + 5
    );
  }

  private drawPlayScreen(rs: RenderState): void {
    this.drawBoard(rs);
    this.drawTimerBar(rs);
    this.drawScore(rs);
    this.drawStageAndButtons(rs);
  }

  private drawIdleScreen(rs: RenderState): void {
    this.drawBoard(rs);
    this.drawOverlay();

    const ctx = this.ctx;
    const bs = this.layout.blockSize;
    const { buttonX, buttonY, buttonW, buttonH } = this.layout;

    // Stage display
    ctx.fillStyle = '#FFD700';
    ctx.font = `bold ${bs}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      `STAGE ${rs.stage}`,
      this.width / 2,
      buttonY + bs
    );

    rs.buttons.forEach(b => this.drawButton(b));
  }

  private drawPauseScreen(rs: RenderState): void {
    this.drawOverlay();

    const ctx = this.ctx;
    const bs = this.layout.blockSize;
    const { buttonX, buttonY, buttonW, buttonH } = this.layout;

    // Title
    ctx.fillStyle = '#FFF';
    ctx.font = `bold ${bs}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('PAUSED', this.width / 2, buttonY);

    rs.buttons.forEach(b => this.drawButton(b));

    // Version
    ctx.fillStyle = '#666';
    ctx.font = `${Math.floor(bs * 0.3)}px monospace`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.fillText(`v${BoardProfile.versionName}`, this.layout.endX, this.layout.endY + bs);
  }

  private drawEndScreen(rs: RenderState): void {
    this.drawBoard(rs);
    this.drawOverlay();

    const ctx = this.ctx;
    const bs = this.layout.blockSize;
    const { buttonX, buttonY, buttonW, buttonH } = this.layout;

    // Win text
    ctx.fillStyle = '#FFD700';
    ctx.font = `bold ${bs * 1.5}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('YOU WIN!', this.width / 2, buttonY + bs * 2);

    // Score
    ctx.fillStyle = '#FFF';
    ctx.font = `bold ${bs * 0.6}px sans-serif`;
    ctx.fillText(
      `Score: ${rs.score}`,
      this.width / 2,
      buttonY + bs * 4
    );

    rs.buttons.forEach(b => this.drawButton(b));
  }

  private drawGameoverScreen(rs: RenderState): void {
    this.drawOverlay();

    const ctx = this.ctx;
    const bs = this.layout.blockSize;
    const { buttonX, buttonY, buttonW, buttonH } = this.layout;

    // Game Over
    const goBtn = this.assets.getButtonImage('gameover');
    if (goBtn) {
      ctx.drawImage(goBtn, buttonX, buttonY, buttonW, buttonH);
    }

    // Score display
    ctx.fillStyle = '#FFF';
    ctx.font = `bold ${Math.floor(bs * 0.6)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      `Score: ${rs.score}`,
      this.width / 2,
      buttonY + bs * 2.5
    );

    rs.buttons.forEach(b => this.drawButton(b));
  }

  private drawCursor(r: Rect): void {
    const ctx = this.ctx;
    const w = Math.max(3, this.layout.blockSize * 0.08);
    ctx.save();
    ctx.lineJoin = 'round';
    // A dark rim keeps the gold visible on light tiles and yellow buttons
    ctx.strokeStyle = '#1a1a2e';
    ctx.lineWidth = w * 2;
    ctx.strokeRect(r.x, r.y, r.w, r.h);
    ctx.strokeStyle = '#FFD700';
    ctx.lineWidth = w;
    ctx.strokeRect(r.x, r.y, r.w, r.h);
    ctx.restore();
  }

  private drawNotice(text: string): void {
    const ctx = this.ctx;
    const size = Math.max(13, Math.min(22, this.width / 28));
    ctx.save();
    ctx.font = `bold ${size}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const w = Math.min(this.width - 16, ctx.measureText(text).width + size * 2);
    const h = size * 2.2;
    const y = this.height - h * 0.75; // below the buttons of every screen
    ctx.fillStyle = 'rgba(15, 15, 35, 0.92)';
    ctx.fillRect((this.width - w) / 2, y - h / 2, w, h);
    ctx.strokeStyle = '#FFD700';
    ctx.lineWidth = 2;
    ctx.strokeRect((this.width - w) / 2, y - h / 2, w, h);
    ctx.fillStyle = '#FFF';
    ctx.fillText(text, this.width / 2, y, w - size);
    ctx.restore();
  }

  private drawButton(b: Button): void {
    const img = this.assets.getButtonImage(b.id);
    if (img) this.ctx.drawImage(img, b.x, b.y, b.w, b.h);
  }

  private drawMuteIcon(x: number, y: number, size: number, muted: boolean): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.fillStyle = muted ? '#666' : '#AAA';
    ctx.font = `${Math.floor(size * 0.85)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(muted ? '\uD83D\uDD07' : '\uD83D\uDD0A', x + size / 2, y + size / 2);
    if (muted) {
      ctx.strokeStyle = '#E74C3C';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + size * 0.15, y + size * 0.15);
      ctx.lineTo(x + size * 0.85, y + size * 0.85);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawOverlay(): void {
    this.ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
    this.ctx.fillRect(0, 0, this.width, this.height);
  }
}
