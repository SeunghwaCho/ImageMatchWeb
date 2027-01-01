import { SaveKeeper, SaveStore, isPlayableSave } from '../storage/SaveKeeper';
import { GameStorage } from '../storage/GameStorage';
import { Mahjong } from '../game/Mahjong';
import { SAVE_V1_GAMEOVER, SAVE_V1_NANHEE, SAVE_V1_PLAYING } from './fixtures/save-v1';

class MemoryStore implements SaveStore {
  current: unknown = null;
  backups: unknown[] = [];
  loadFails = false;
  backupFails = false;
  async load(): Promise<unknown | null> { if (this.loadFails) throw new Error('load'); return this.current; }
  async save(s: unknown): Promise<void> { this.current = s; }
  async backup(): Promise<void> { if (this.backupFails) throw new Error('backup'); this.backups.push(this.current); }
}

describe('배포된 1.0.0 의 저장', () => {
  test.each([
    ['두는 중', SAVE_V1_PLAYING],
    ['난희 타일이 나온 판', SAVE_V1_NANHEE],
    ['게임 오버', SAVE_V1_GAMEOVER],
  ])('%s: 그대로 이어진다', (_name, save) => {
    expect(isPlayableSave(save)).toBe(true);
    const game = new Mahjong();
    game.fromJSON(JSON.parse(JSON.stringify(save)));
    expect(game.toJSON()).toMatchObject(save);
    expect(game.getHighScore()).toBe(save.gameInfo.highScore);
    expect(game.getGameInfo().getHighStage()).toBe(save.gameInfo.highState);
  });
});

describe('SaveKeeper', () => {
  test('불러오기가 끝나기 전에는 기록을 덮어쓰지 않는다', async () => {
    const store = new MemoryStore();
    store.current = SAVE_V1_PLAYING;
    const keeper = new SaveKeeper(store);
    expect(await keeper.save({ fresh: true })).toBe(false);
    expect(store.current).toBe(SAVE_V1_PLAYING);

    expect(await keeper.restore(() => undefined)).toBe('loaded');
    expect(await keeper.save({ next: true })).toBe(true);
    expect(store.current).toEqual({ next: true });
  });

  test('저장이 없으면 바로 저장할 수 있다', async () => {
    const store = new MemoryStore();
    const keeper = new SaveKeeper(store);
    expect(await keeper.restore(() => undefined)).toBe('none');
    expect(await keeper.save({ a: 1 })).toBe(true);
  });

  test('깨진 저장은 보관한 뒤에만 덮어쓴다', async () => {
    const store = new MemoryStore();
    const broken = { gameInfo: { highScore: 9000 }, board: null, state: 2 };
    store.current = broken;
    const apply = jest.fn();
    const keeper = new SaveKeeper(store);
    expect(await keeper.restore(apply)).toBe('unreadable');
    expect(apply).not.toHaveBeenCalled();
    expect(store.backups).toEqual([broken]);
    expect(await keeper.save({ fresh: true })).toBe(true);
  });

  test('보관하지 못하면 원본을 그대로 둔다', async () => {
    const store = new MemoryStore();
    store.current = 'broken';
    store.backupFails = true;
    const keeper = new SaveKeeper(store);
    await keeper.restore(() => undefined);
    expect(await keeper.save({ fresh: true })).toBe(false);
    expect(store.current).toBe('broken');
  });

  test('저장소를 읽지 못했으면 이번에는 저장하지 않는다', async () => {
    const store = new MemoryStore();
    store.current = SAVE_V1_PLAYING;
    store.loadFails = true;
    const keeper = new SaveKeeper(store);
    expect(await keeper.restore(() => undefined)).toBe('unavailable');
    expect(await keeper.save({ fresh: true })).toBe(false);
    expect(store.current).toBe(SAVE_V1_PLAYING);
  });
});

/** GameStorage 가 쓰는 만큼만 흉내 낸 IndexedDB. */
function fakeIndexedDB(records: Map<string, any>, opened: unknown[][]): unknown {
  const ask = (run: () => unknown): any => {
    const req: any = {};
    queueMicrotask(() => { req.result = run(); req.onsuccess?.({ target: req }); });
    return req;
  };
  const store = {
    get: (id: string) => ask(() => records.get(id)),
    put: (v: any) => ask(() => { records.set(v.id, v); }),
    delete: (id: string) => ask(() => { records.delete(id); }),
  };
  const db = { transaction: (name: string) => { opened.push(['store', name]); return { objectStore: () => store }; } };
  return { open: (...args: unknown[]) => { opened.push(args); return ask(() => db); } };
}

describe('GameStorage', () => {
  const g = globalThis as any;
  afterEach(() => { delete g.indexedDB; });

  test('저장 위치가 1.0.0 과 같다', async () => {
    const opened: unknown[][] = [];
    const records = new Map<string, any>([['current', { id: 'current', gameState: SAVE_V1_PLAYING, timestamp: 1, version: '1.0.0' }]]);
    g.indexedDB = fakeIndexedDB(records, opened);
    expect(await new GameStorage().load()).toEqual(SAVE_V1_PLAYING);
    expect(opened).toEqual([['ImageMatchDB', 1], ['store', 'gameState']]);
  });

  test('backup 은 원본을 남긴 채 복사한다', async () => {
    const record = { id: 'current', gameState: 'broken', timestamp: 1, version: '1.0.0' };
    const records = new Map<string, any>([['current', record]]);
    g.indexedDB = fakeIndexedDB(records, []);
    await new GameStorage().backup();
    expect(records.get('current')).toEqual(record);
    const copies = [...records.values()].filter(r => r.id !== 'current');
    expect(copies).toHaveLength(1);
    expect(copies[0]).toMatchObject({ gameState: 'broken', timestamp: 1, version: '1.0.0' });
  });
});
