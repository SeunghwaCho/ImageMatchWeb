import { Block } from './Block';
import { BoardProfile, GAME_RULES, ITEM_TILES, PLAIN_TILES, TILE_GAIN, WALL } from './BoardProfile';
import { Point, deal, matchAt, meltsAt, placeWalls } from './deal';
import { Level, stageLevel } from './levels';
import { seeded, shuffled } from './random';

export interface IBoard {
  getBoard(): number[][];
  removeBlock(x: number, y: number): number;
  isClear(): boolean;
  getHint(): Block | null;
  updateHint(): boolean;
  needShuffle(): boolean;
  shuffle(timeLeft?: number): boolean;
  isRemovable(): boolean;
  setStage(stage: number): void;
  getBlockCount(): number;
  getWidth(): number;
  getHeight(): number;
}

export interface PlayStateCallback {
  addTick(tick: number): void;
  addHint(hint: number): void;
}

export class Board implements IBoard {
  private width: number;
  private height: number;
  private board: number[][];
  private blockCount: number = 0;
  private state: PlayStateCallback | null = null;
  private hintBlocks: Block[] = [];
  /** 이번 판에 나오는 그림들(아이템 말고). */
  private palette: number[];
  private blockKind: number;
  private ice = new Set<string>();
  private readonly EMPTY = 0;

  constructor(w: number, h: number, blockKind: number, private random: () => number = Math.random) {
    this.width = w;
    this.height = h;
    this.blockKind = blockKind;
    this.board = Array.from({ length: h + 1 }, () => new Array<number>(w + 1).fill(0));
    this.palette = this.pickPalette(blockKind - ITEM_TILES.length);
  }

  setPlayState(state: PlayStateCallback): void {
    this.state = state;
  }

  setStage(stage: number): void { this.setLevel(stageLevel(stage)); }

  /** 설계대로 판을 놓는다. 난수를 그 판의 시드로 바꾸므로, 다시 섞이는 것까지 늘 같다. */
  setLevel(level: Level): void {
    this.random = seeded(level.seed);
    this.palette = this.pickPalette(level.kinds);
    const walls = placeWalls(this.width, this.height, level.walls, this.random);
    this.lay(this.pickTypes(level.pairs), walls, level.ice);
  }

  private pickPalette(kinds: number): number[] { return shuffled(PLAIN_TILES, this.random).slice(0, Math.max(1, kinds)); }

  /** 짝마다 놓을 그림. 가끔 아이템이 섞인다. */
  private pickTypes(pairs: number): number[] {
    const from = shuffled(this.palette, this.random);
    return Array.from({ length: pairs }, (_, i) => this.random() < GAME_RULES.itemShare
      ? ITEM_TILES[Math.floor(this.random() * ITEM_TILES.length)]
      : from[i % from.length]);
  }

  private lay(types: number[], walls: readonly Point[], iceCount: number): void {
    const made = deal(this.width, this.height, types, walls, iceCount, this.random);
    this.board = made.board;
    this.ice = new Set(made.ice.map(p => `${p.x},${p.y}`));
    this.blockCount = made.solution.length * 2;
    this.hintBlocks = [];
  }

  private walls(): Point[] {
    return this.board.flatMap((row, y) => row.map((type, x) => ({ x, y, type }))).filter(c => c.type === WALL);
  }

  /** 얼어 있는 빈칸들. */
  getIce(): Point[] {
    return [...this.ice].map(k => k.split(',').map(Number)).map(([x, y]) => ({ x, y }));
  }

  getBoard(): number[][] { return this.board; }
  getBlockCount(): number { return this.blockCount; }
  getWidth(): number { return this.width; }
  getHeight(): number { return this.height; }

  removeBlock(x: number, y: number): number {
    const removeBlocks = this.getRemovableBlocks(x, y);
    let count = 0;

    if (removeBlocks.length > 0) {
      for (const k of meltsAt({ x, y }, removeBlocks)) this.ice.delete(k);
      this.blockCount -= removeBlocks.length;
      for (const block of removeBlocks) {
        if (this.state) this.processItem(block);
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

  private processItem(block: Block): void {
    if (!this.state) return;
    const gain = TILE_GAIN[block.type];
    if (!gain) return;
    if (gain.hint > 0) this.state.addHint(gain.hint);
    if (gain.time > 0) this.state.addTick(gain.time);
  }

  isClear(): boolean { return this.blockCount === 0; }

  getHint(): Block | null {
    if (this.hintBlocks.length === 0) return null;
    return this.hintBlocks[0];
  }

  getHintBlocks(): Block[] { return this.hintBlocks; }

  updateHint(): boolean {
    if (this.hintBlocks.length > 0) return false;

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

  needShuffle(): boolean {
    return !this.isClear() && !this.isRemovable();
  }

  /** 막힌 판을 다시 놓는다. 돌은 그대로 있고 얼음은 녹는다. timeLeft 는 막히기 직전에 남아 있던 시간(초). */
  shuffle(timeLeft = Infinity): boolean {
    const pairs = this.blockCount / 2;
    if (this.blockCount <= GAME_RULES.nanheeAt) {
      this.lay([BoardProfile.NANHEE, ...this.pickTypes(pairs - 1)], this.walls(), 0);
    } else if (!this.isRemovable()) {
      // 덤으로 한 쌍. 급할 때는 시간 타일이다
      const extra = timeLeft <= GAME_RULES.rescueTime ? BoardProfile.SMALL_TIMER : this.pickTypes(1)[0];
      this.lay([extra, ...this.pickTypes(pairs)], this.walls(), 0);
    }
    return true;
  }

  isRemovable(): boolean {
    for (let i = 0; i < this.height; i++) {
      for (let j = 0; j < this.width; j++) {
        const blocks = this.getRemovableBlocks(j, i);
        if (blocks.length > 0) return true;
      }
    }
    return false;
  }

  /** 그 칸을 누르면 사라질 그림들. 얼어 있는 칸은 누를 수 없다. */
  getRemovableBlocks(x: number, y: number): Block[] {
    if (this.ice.has(`${x},${y}`)) return [];
    return matchAt(this.board, this.width, this.height, x, y).map(t => {
      const b = new Block();
      b.set(t.type, t.x, t.y, Math.abs(t.x - x) + Math.abs(t.y - y));
      return b;
    });
  }

  // Serialization for save/load
  toJSON(): Record<string, unknown> {
    return {
      width: this.width,
      height: this.height,
      board: this.board.map(row => [...row]),
      blockCount: this.blockCount,
      blockKind: this.blockKind,
      ice: this.getIce().map(({ x, y }) => [x, y]),
      palette: [...this.palette],
    };
  }

  fromJSON(data: Record<string, unknown>): void {
    this.width = data.width as number;
    this.height = data.height as number;
    this.blockCount = data.blockCount as number;
    this.blockKind = data.blockKind as number;
    this.board = (data.board as number[][]).map((row: number[]) => [...row]);
    this.hintBlocks = [];
    // 1.1.0 까지의 저장에는 없다
    this.ice = new Set(((data.ice as number[][] | undefined) ?? []).map(([x, y]) => `${x},${y}`));
    this.palette = (data.palette as number[] | undefined) ?? this.pickPalette(this.blockKind - ITEM_TILES.length);
  }
}
