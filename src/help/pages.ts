// ── 말풍선 도움말 ─────────────────────────────────────────────────────────
// 처음 하는 지희가 묻고 보희가 알려 준다. 도움말은 데이터다: 쪽마다 한마디(say), 그림 줄(row), 표(table)가 차례로 있다.
// 배치와 그리기는 HelpBook.ts 가 한다. 숫자는 게임의 상수에서 가져오고, ○/✕ 는 진짜 규칙으로 확인한다(Help.test.ts).
import { ADDED_MAX } from '../character/roster';
import { COMBO_MS } from '../fx/Combo';
import { BoardProfile, GAME_RULES as R, TILE_GAIN } from '../game/BoardProfile';

export const FACES = [
  'jihee_ask', 'jihee_pad', 'jihee_wow', 'jihee_good', 'bohee_book', 'bohee_tip', 'bohee_happy', 'bohee_think',
] as const;
export type Face = typeof FACES[number];

/** 작은 판 하나. rows 의 글자는 BOARD_TILES 의 타일이나 돌(STONE)이나 얼음(ICE), 점은 빈칸. tap 은 누르는 칸. */
export interface BoardFig { k: 'board'; rows: string[]; tap: [number, number]; mark: 'ok' | 'no'; label: string }
export type Fig =
  | BoardFig
  | { k: 'tile'; id: number; label: string }
  | { k: 'button'; id: 'hint' | 'pause'; label: string };
export type HelpBlock =
  | { k: 'say'; face: Face; text: string }
  | { k: 'row'; figs: Fig[] }
  | { k: 'table'; rows: string[][] };
export interface HelpPage { title: string; blocks: HelpBlock[] }

/** 작은 판에 쓰는 타일: 바나나, 수박, 고양이, 문어. */
export const BOARD_TILES: Record<string, number> = { b: 70, w: 68, c: 80, o: 90 };

export const STONE = '#';
export const ICE = '*';

const say = (face: Face, text: string): HelpBlock => ({ k: 'say', face, text });
const row = (...figs: Fig[]): HelpBlock => ({ k: 'row', figs });
const table = (...rows: string[][]): HelpBlock => ({ k: 'table', rows });
const board = (mark: 'ok' | 'no', label: string, tap: [number, number], ...rows: string[]): Fig => ({ k: 'board', rows, tap, mark, label });
const tile = (id: number, label: string): Fig => ({ k: 'tile', id, label });

const { MASTER_CHO, HINT_TILE, SMALL_TIMER, BIG_TIMER, NANHEE } = BoardProfile;
/** 60초 판에서 시간이 이보다 적으면 맞힐 때 이만큼 는다. */
const LOW = Math.round(R.maxTime * R.lowShare);
const [TWO, THREE] = R.starShares.map(s => `${Math.round(s * 100)}%`);
const gain = (id: number): string => {
  const { time, hint } = TILE_GAIN[id];
  return [time ? `시간 +${time}초` : '', hint ? `힌트 +${hint}` : ''].filter(Boolean).join('\n');
};

export const HELP_PAGES: readonly HelpPage[] = [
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
    row(
      board('ok', '꺾여도 돼', [0, 2], 'b..', '...', '..b'),
      board('ok', '셋도 한꺼번에', [1, 2], '.b.', '...', 'b.b'),
      board('ok', '두 쌍도 한꺼번에', [1, 1], '.w.', 'b.b', '.w.'),
    ),
    row(
      board('no', '사이에 다른\n그림이 있어', [1, 1], '...', 'bwb', '...'),
      board('no', '비스듬히는\n안 돼', [1, 1], 'b..', '...', '..b'),
      board('no', '그림을 누르면\n안 돼', [0, 1], '...', 'b.b', '...'),
    ),
    say('bohee_book', '틀리면 시간이 1초 줄어. 급하게 아무 데나 누르지 마!'),
  ] },
  { title: '시간과 점수', blocks: [
    say('jihee_ask', '시간이 자꾸 줄어들어. 어떡해?'),
    say('bohee_tip', `맞히면 시간이 늘어. 게다가 ${LOW}초도 안 남았을 때 맞히면 ${LOW}초나 더 줘. 끝까지 포기하지 마!`),
    table(
      ['맞히면', '지운 그림 하나에 1초'],
      [`${LOW}초 미만일 때`, `맞히면 ${LOW}초`],
      ['틀리면', '1초 줄어'],
      ['가장 많아도', `${R.maxTime}초(짧은 판은 그 판의 시간)`],
    ),
    say('jihee_good', '점수는 어떻게 올라?'),
    say('bohee_book', `지운 그림 하나에 ${R.pointsPerTile}점, 그때 남은 시간 1초에 ${R.pointsPerSecond}점이야. 시간이 많을 때 빨리 맞힐수록 점수가 커.`),
  ] },
  { title: '고마운 그림들', blocks: [
    say('jihee_ask', '숫자가 적힌 그림이 있던데, 그건 뭐야?'),
    say('bohee_happy', '지우면 선물을 주는 그림이야! 하나마다 주니까 둘을 지우면 두 번 받아.'),
    row(
      tile(SMALL_TIMER, gain(SMALL_TIMER)), tile(BIG_TIMER, gain(BIG_TIMER)),
      tile(HINT_TILE, gain(HINT_TILE)), tile(MASTER_CHO, gain(MASTER_CHO)),
    ),
    say('jihee_wow', '사진 한 장이 시간도 힌트도 주네!'),
    say('bohee_think', `시간은 ${R.maxTime}초를 넘지 못해. 그러니까 시간이 줄었을 때 쓰려고 아껴 두는 것도 좋아.`),
  ] },
  { title: '스테이지와 별', blocks: [
    say('jihee_ask', '스테이지가 올라가면 뭐가 달라져?'),
    say('bohee_book', '그림이 점점 많아져. 그리고 열 스테이지마다 새로운 게 나와. 돌, 얼음, 시간이 짧은 판처럼!'),
    say('jihee_good', '별은 어떻게 받아?'),
    table(
      ['별 하나', '판을 모두 비우면'],
      ['별 둘', `시간이 ${TWO} 넘게 남으면`],
      ['별 셋', `시간이 ${THREE} 넘게 남으면`],
    ),
    say('bohee_tip', '시작 화면의 스테이지를 누르면 지나온 판을 다시 할 수 있어. 판은 늘 똑같으니까 별 셋에 도전해 봐!'),
  ] },
  { title: '돌과 얼음', blocks: [
    say('jihee_ask', '회색 덩어리는 뭐야?'),
    say('bohee_tip', '그건 돌이야. 지울 수 없고 길을 막아. 돌은 남아 있어도 그림만 다 지우면 이겨.'),
    row(board('no', '돌이 길을\n막고 있어', [1, 1], '.....', 'b.#.b', '.....'), board('ok', '돌을 피해서\n만나면 돼', [2, 0], 'b...b', '..#..', '.....')),
    say('bohee_book', '얼음 칸은 누를 수 없어. 바로 옆 칸을 누르거나 옆의 그림을 지우면 깨져. 길은 막지 않아!'),
    row(board('no', '얼음은 누를\n수 없어', [2, 1], '.....', 'b.*.b', '.....'), board('ok', '얼음 너머로도\n만날 수 있어', [1, 1], '.....', 'b.*.b', '.....')),
  ] },
  { title: '오늘의 퍼즐', blocks: [
    say('jihee_ask', '오늘의 퍼즐은 뭐야?'),
    say('bohee_happy', '날마다 새로 나오는 특별한 판이야. 그날은 누구에게나 똑같은 판이 나와. 친구랑 별을 겨뤄 봐!'),
    say('bohee_book', '월요일이 가장 쉽고 일요일로 갈수록 어려워져. 몇 번이고 다시 해도 돼.'),
    say('jihee_wow', '날마다 이기면 며칠째인지도 나오네!'),
    say('bohee_tip', '하루를 빠뜨리면 다시 1일부터야. 하던 스테이지는 그대로 남아 있으니 걱정 마.'),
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
    say('bohee_tip', '멈춤 단추를 눌러. 그냥 나가도 저절로 멈추고 저장돼. 다음에 열면 하던 데서 이어 할 수 있어. 앱에서는 오른쪽 위의 문 단추로 나가면 돼.'),
    table(
      ['한 번 더', '그 스테이지를 처음부터'],
      ['새 게임', '1 스테이지부터'],
      ['스테이지', '지나온 스테이지 고르기'],
    ),
    say('bohee_happy', `${COMBO_MS / 1000}초 안에 이어서 맞히면 콤보야! 점수는 그대로지만 소리가 점점 신나져.`),
  ] },
  { title: '키보드와 조이패드', blocks: [
    say('jihee_pad', '나는 조이패드로 하고 싶어!'),
    say('bohee_tip', '이어 놓고 아무 단추나 한 번 누르면 바로 쓸 수 있어. 키보드로도 모두 할 수 있고.'),
    table(
      ['', '키보드', '조이패드'],
      ['옮기기', '방향키 · W A S D', '십자 · 왼쪽 스틱'],
      ['누르기', 'Enter · Space', 'A (×)'],
      ['멈춤', 'Esc · P', 'B (○) · Start'],
      ['힌트', 'H', 'X (□)'],
      ['소리', 'M', 'Y (△)'],
      ['도움말', 'F1', 'Back (Select)'],
    ),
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
    say('bohee_happy', '우리 둘과 캐릭터 얼굴, 로고, 과일이나 동물 같은 그림 타일은 AI로 그렸어. 효과음은 gamemaker라는 프로그램으로 만들었고.'),
  ] },
];
