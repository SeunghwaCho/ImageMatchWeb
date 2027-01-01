// 게임의 상수. 화면의 크기와 자리는 ui/Layout.ts 에 있다.
// 타일 번호는 저장된 판에 그대로 들어간다: 이미 있는 번호의 뜻을 바꾸지 않는다.
export const BoardProfile = {
  versionName: '1.0.0',

  boardWidth: 8,
  boardHeight: 12,
  blockKind: 65,

  // Item tiles
  MASTER_CHO: 2,
  HINT_TILE: 7,
  SMALL_TIMER: 24,
  BIG_TIMER: 43,

  // Special images
  HINT: 66, // highlight drawn over hinted tiles, never on a board
  NANHEE: 67, // only appears when a stuck board has 10 tiles or fewer left
} as const;
