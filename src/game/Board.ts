import { Block } from './Block';
import { BoardProfile, GAME_RULES, ITEM_TILES, PLAIN_TILES, TILE_GAIN } from './BoardProfile';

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
  private imageList: number[];
  private blockKind: number;
  private readonly EMPTY = 0;

  constructor(w: number, h: number, blockKind: number, private random: () => number = Math.random) {
    this.width = w;
    this.height = h;
    this.blockKind = blockKind;
    this.board = [];
    this.imageList = [];
    this.initVars();
    this.initBoard();
  }

  setPlayState(state: PlayStateCallback): void {
    this.state = state;
  }

  private initVars(): void {
    this.board = Array.from({ length: this.height + 1 }, () =>
      new Array(this.width + 1).fill(0)
    );
    this.hintBlocks = [];
    this.shuffleImageList();
  }

  /**
   * 자리(1..blockKind)마다 쓸 타일을 정한다. 아이템 타일은 늘 모두 들어가고 나머지 자리만 전체 타일에서 뽑는다:
   * 타일을 아무리 더해도 아이템이 나올 확률은 그대로다. 그 밖의 번호(힌트, 난희)는 자기 자신이다.
   */
  private shuffleImageList(): void {
    const plain = this.shuffled(PLAIN_TILES).slice(0, Math.max(0, this.blockKind - ITEM_TILES.length));
    const slots = this.shuffled([...ITEM_TILES, ...plain]).slice(0, this.blockKind);
    this.imageList = Array.from({ length: BoardProfile.NANHEE + 1 }, (_, i) => i);
    slots.forEach((tile, i) => { this.imageList[i + 1] = tile; });
  }

  private shuffled(list: readonly number[]): number[] {
    const out = [...list];
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(this.random() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }

  private initBoard(): void {
    for (let i = 0; i <= this.height; i++) {
      for (let j = 0; j <= this.width; j++) {
        this.board[i][j] = 0;
      }
    }
    this.blockCount = 0;
  }

  setStage(stage: number): void {
    this.initBoard();
    this.shuffleImageList();
    this.hintBlocks = [];

    const blockStart = 1;
    let blockTypeRange = Math.floor(this.random() * 15) + 8 + stage;
    if (blockTypeRange > this.blockKind) blockTypeRange = this.blockKind;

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

  private setNanheeStage(): void {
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

  private insertBlockRange(blockStart: number, blockTypeRange: number): boolean {
    let blockType = (Math.floor(this.random() * this.blockKind) % blockTypeRange + blockStart) % this.blockKind;
    if (blockType === this.EMPTY) blockType = this.EMPTY + 1;
    return this.insertBlockType(blockType);
  }

  /** blockType 은 자리 번호다: 이번 판에 그 자리를 맡은 타일이 놓인다. */
  private insertBlockType(blockType: number): boolean {
    return this.insertPair(blockType < this.imageList.length ? this.imageList[blockType] : blockType);
  }

  private insertPair(tile: number): boolean {
    const MAX_LOOPCOUNT = 100;
    // 첫 타일은 왼쪽 위에만 놓는다. 그곳이 다 찼으면 빈칸을 찾는 반복이 끝나지 않는다.
    const firstW = this.width - 3, firstH = this.height - 3;
    if (!this.board.slice(0, firstH).some(row => row.slice(0, firstW).includes(this.EMPTY))) return false;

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

      if (!this.isClosedBlock(oneX, oneY, twoX, twoY)) break;
      loopCount++;
    }

    if (loopCount >= MAX_LOOPCOUNT) return false;

    this.board[oneY][oneX] = tile;
    this.board[twoY][twoX] = tile;
    return true;
  }

  private isClosedBlock(oneX: number, oneY: number, twoX: number, twoY: number): boolean {
    return ((twoX - oneX === 1) && (twoY === oneY)) ||
           ((oneX - twoX === 1) && (twoY === oneY)) ||
           ((twoX === oneX) && (twoY - oneY === 1)) ||
           ((twoX === oneX) && (oneY - twoY === 1)) ||
           ((twoX === oneX) && (twoY === oneY));
  }

  getBoard(): number[][] { return this.board; }
  getBlockCount(): number { return this.blockCount; }
  getWidth(): number { return this.width; }
  getHeight(): number { return this.height; }

  removeBlock(x: number, y: number): number {
    const removeBlocks = this.getRemovableBlocks(x, y);
    let count = 0;

    if (removeBlocks.length > 0) {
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

  /** 막힌 판을 다시 놓는다. timeLeft 는 막히기 직전에 남아 있던 시간(초). */
  shuffle(timeLeft = Infinity): boolean {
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
  private addExtraPair(rescue: boolean): void {
    if (rescue ? this.insertPair(BoardProfile.SMALL_TIMER) : this.insertBlockType(BoardProfile.SMALL_TIMER)) {
      this.blockCount += 2;
    }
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

  getRemovableBlocks(x: number, y: number): Block[] {
    const removableBlocks: Block[] = [];

    if (x < 0 || x >= this.width || y < 0 || y >= this.height) return removableBlocks;
    if (this.board[y][x] !== this.EMPTY) return removableBlocks;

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
      } else if (north.type === south.type) {
        removableBlocks.push(north.clone(), south.clone());
        south.type = this.EMPTY;
      } else if (north.type === west.type) {
        removableBlocks.push(north.clone(), west.clone());
        west.type = this.EMPTY;
      }
    }

    if (east.type !== this.EMPTY) {
      if (east.type === south.type) {
        removableBlocks.push(east.clone(), south.clone());
        south.type = this.EMPTY;
      } else if (east.type === west.type) {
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
  toJSON(): Record<string, unknown> {
    return {
      width: this.width,
      height: this.height,
      board: this.board.map(row => [...row]),
      blockCount: this.blockCount,
      blockKind: this.blockKind,
    };
  }

  fromJSON(data: Record<string, unknown>): void {
    this.width = data.width as number;
    this.height = data.height as number;
    this.blockCount = data.blockCount as number;
    this.blockKind = data.blockKind as number;
    this.board = (data.board as number[][]).map((row: number[]) => [...row]);
    this.hintBlocks = [];
  }
}
