// 사용자의 기록을 지킨다: 저장을 다 불러오기 전에는 쓰지 않고, 읽지 못한 저장은 보관한 뒤에만 덮어쓴다.

export interface SaveStore {
  load(): Promise<unknown | null>;
  save(gameState: unknown): Promise<void>;
  /** 지금의 저장을 다른 이름으로 복사해 둔다. */
  backup(): Promise<void>;
}

/**
 * loaded      불러왔다
 * none        저장이 없다
 * unreadable  저장이 깨져 있어 보관해 두고 새로 시작한다
 * unavailable 저장소를 읽지 못했다. 원본이 남아 있을 수 있어 이번에는 저장하지 않는다
 */
export type RestoreResult = 'loaded' | 'none' | 'unreadable' | 'unavailable';

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

/** 게임이 이어 갈 수 있는 저장인가. 모르는 항목은 눈감아 준다. */
export function isPlayableSave(data: unknown): data is Record<string, unknown> {
  if (!isObject(data) || !isObject(data.gameInfo) || !isObject(data.board)) return false;
  if (typeof data.state !== 'number' || data.state < 0 || data.state > 5) return false;
  const { width, height, blockCount, board } = data.board;
  if (typeof width !== 'number' || typeof height !== 'number' || typeof blockCount !== 'number') return false;
  if (!Array.isArray(board) || board.length < height) return false;
  return board.every(row => Array.isArray(row) && row.length >= width && row.every(t => typeof t === 'number'));
}

export class SaveKeeper {
  private writable = false;

  constructor(private store: SaveStore) {}

  /** 저장을 읽어 apply 에 넘긴다. 끝나야 save 가 열린다. */
  async restore(apply: (data: Record<string, unknown>) => void): Promise<RestoreResult> {
    let data: unknown;
    try {
      data = await this.store.load();
    } catch {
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
      } catch {
        // 아래에서 보관한다
      }
    }
    try {
      await this.store.backup();
      this.writable = true;
    } catch {
      // 보관하지 못했으면 원본을 덮어쓰지 않는다
    }
    return 'unreadable';
  }

  /** 저장했으면 true. 페이지가 닫히는 중에도 쓰이도록 기다림 없이 곧바로 쓰기를 시작한다. */
  async save(gameState: unknown): Promise<boolean> {
    if (!this.writable) return false;
    await this.store.save(gameState);
    return true;
  }
}
