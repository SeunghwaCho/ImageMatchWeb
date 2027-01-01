// 게임의 상수. 화면의 크기와 자리는 ui/Layout.ts 에 있다.
// 타일 번호는 저장된 판에 그대로 들어간다: 이미 있는 번호의 뜻을 바꾸지 않는다.
export const BoardProfile = {
  versionName: '1.0.0',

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
} as const;

/** 지우면 시간이나 힌트를 주는 타일. */
export const ITEM_TILES: readonly number[] = [
  BoardProfile.MASTER_CHO, BoardProfile.HINT_TILE, BoardProfile.SMALL_TIMER, BoardProfile.BIG_TIMER,
];

const range = (from: number, to: number): number[] => Array.from({ length: to - from + 1 }, (_, i) => from + i);

/** 아이템도 특수 그림도 아닌, 그림만 다른 타일 전부. */
export const PLAIN_TILES: readonly number[] = [
  ...range(1, 65).filter(t => !ITEM_TILES.includes(t)),
  ...range(BoardProfile.ADDED_FIRST, BoardProfile.LAST_TILE),
];
