// 게임의 상수. 화면의 크기와 자리는 ui/Layout.ts 에 있다.
// 타일 번호는 저장된 판에 그대로 들어간다: 이미 있는 번호의 뜻을 바꾸지 않는다.
export const BoardProfile = {
  versionName: '1.2.2',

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

  // Tiles added after 1.0.0 (tools/make_tile_art.py). Add new ones at the end only.
  ADDED_FIRST: 68,
  LAST_TILE: 102,
} as const;

/** 돌. 타일이 아니다: 지울 수 없고 길을 막는다. 저장된 판에 이 값으로 들어간다. */
export const WALL = 200;

/** 지우면 하나마다 시간(초)이나 힌트를 주는 타일. */
export const TILE_GAIN: Readonly<Record<number, { time: number; hint: number }>> = {
  [BoardProfile.MASTER_CHO]: { time: 42, hint: 1 },
  [BoardProfile.HINT_TILE]: { time: 0, hint: 1 },
  [BoardProfile.SMALL_TIMER]: { time: 15, hint: 0 },
  [BoardProfile.BIG_TIMER]: { time: 30, hint: 0 },
};
export const ITEM_TILES: readonly number[] = Object.keys(TILE_GAIN).map(Number);

/** 시간(초), 힌트, 점수의 규칙. 도움말도 여기서 읽는다. */
export const GAME_RULES = {
  maxTime: 60,
  /** 남은 시간이 그 판의 시간에서 이 몫보다 적을 때 맞히면, 얼마를 받든 이 몫만큼 는다(60초 판에서는 20초). */
  lowShare: 1 / 3,
  firstHints: 3,
  maxHints: 9,
  pointsPerTile: 10,
  pointsPerSecond: 5,
  /** 막힌 판에 타일이 이만큼 이하로 남았으면 난희 타일이 나온다. */
  nanheeAt: 10,
  /** 막힌 판을 다시 섞을 때 남은 시간이 이 이하면 덤으로 넣는 한 쌍이 +15초 타일이다. */
  rescueTime: 5,
  /** 이긴 판의 별: 남은 시간이 이 몫을 넘을 때마다 하나 더(처음 하나는 이기면 받는다). */
  starShares: [0.4, 0.7],
  /** 짝 하나가 아이템 타일일 확률. 타일을 더해도 그대로다. */
  itemShare: 4 / 65,
} as const;

/** 처음부터 있던 그림(assets/blocks)을 그대로 쓰는 타일: 사진, 이름, 태극기. 나머지 그림은 assets/tiles 에 있다. */
export const OLD_ART: readonly number[] = [
  1, 2, 12, 15, 19, 21, 28, 31, 33, 36, 37, 38, 39, 40, 42, 45, 52, 54, 55, 58, 63, 65, BoardProfile.NANHEE,
];

const range = (from: number, to: number): number[] => Array.from({ length: to - from + 1 }, (_, i) => from + i);

/** 아이템도 특수 그림도 아닌, 그림만 다른 타일 전부. */
export const PLAIN_TILES: readonly number[] = [
  ...range(1, 65).filter(t => !ITEM_TILES.includes(t)),
  ...range(BoardProfile.ADDED_FIRST, BoardProfile.LAST_TILE),
];
