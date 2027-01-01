// 스테이지의 설계. 스테이지마다 판은 늘 같다: 다시 하면 더 잘할 수 있고 별을 견줄 수 있다.
//
// 열 스테이지가 한 장(章)이고, 장마다 새로운 것이 나온다. 장 안에서는 뒤로 갈수록 짝이 많아지고,
// 다음 장의 첫 스테이지에서 조금 쉬워진다.
import { GAME_RULES } from './BoardProfile';
import { seeded } from './random';

export interface Level {
  /** 놓을 짝의 수. */
  pairs: number;
  /** 그림의 가짓수. 적을수록 같은 그림이 많아 짝을 찾기 쉽다. */
  kinds: number;
  /** 돌: 지울 수 없고 길을 막는다. */
  walls: number;
  /** 얼음: 누를 수 없는 빈칸. 바로 옆에서 짝을 지우면 깨진다. */
  ice: number;
  /** 시간(초). */
  time: number;
  seed: number;
}

/** 판(96칸)에 짝을 이보다 많이 놓지 않는다. 돌 두 개가 짝 하나의 자리를 쓴다. */
const MOST_PAIRS = 33;
/** 시간이 짧은 판. */
export const QUICK_TIME = 40;
/** 한 바퀴(50 스테이지)마다 줄어드는 시간(초)과 그 끝. */
const FASTER = 5, SHORTEST = 40, SHORTEST_QUICK = 30;

type Shape = { pairs: [number, number]; walls?: [number, number]; ice?: [number, number]; quick?: true };

/** 첫 다섯 장. 값은 그 장의 [첫 스테이지, 끝 스테이지]. */
const CHAPTERS: readonly Shape[] = [
  { pairs: [8, 16] },
  { pairs: [12, 20], walls: [4, 10] },
  { pairs: [14, 22], ice: [6, 14] },
  { pairs: [12, 18], quick: true },
  { pairs: [18, 24], walls: [6, 10], ice: [6, 12] },
];
/** 그 뒤로는 이 다섯을 되풀이하며, 한 바퀴마다 짝과 돌과 얼음이 늘고 시간이 준다. */
const LATER: readonly Shape[] = [
  { pairs: [20, 27] },
  { pairs: [18, 25], walls: [8, 14] },
  { pairs: [20, 26], ice: [10, 18] },
  { pairs: [15, 21], walls: [4, 8], quick: true },
  { pairs: [20, 27], walls: [6, 12], ice: [8, 16] },
];

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

export function stageLevel(stage: number): Level {
  const n = Math.max(1, Math.floor(stage)) - 1;
  const chapter = Math.floor(n / 10), step = (n % 10) / 9;
  const lap = chapter < CHAPTERS.length ? 0 : Math.floor((chapter - CHAPTERS.length) / LATER.length);
  const shape = chapter < CHAPTERS.length ? CHAPTERS[chapter] : LATER[(chapter - CHAPTERS.length) % LATER.length];
  const at = (r: [number, number] | undefined, more: number): number => (r ? Math.round(r[0] + (r[1] - r[0]) * step) + more : 0);
  const walls = Math.min(20, at(shape.walls, shape.walls ? lap * 2 : 0));
  const ice = Math.min(28, at(shape.ice, shape.ice ? lap * 3 : 0));
  const pairs = Math.min(MOST_PAIRS - Math.ceil(walls / 2), at(shape.pairs, Math.min(6, lap * 2)));
  const laps = Math.max(0, Math.floor(chapter / 5) - 1);
  const time = shape.quick ? Math.max(SHORTEST_QUICK, QUICK_TIME - laps * FASTER) : Math.max(SHORTEST, GAME_RULES.maxTime - laps * FASTER);
  return { pairs, kinds: kindsFor(pairs, chapter), walls, ice, time, seed: 0x1a6e0000 + n };
}

/** 처음에는 같은 그림이 많고, 갈수록 모두 다른 그림에 가까워진다. */
const kindsFor = (pairs: number, chapter: number): number => clamp(Math.round(pairs * Math.min(1, 0.6 + chapter * 0.04)), 4, 60);

/** 그날의 퍼즐. day 는 dayKey 의 값. 모두에게 같은 판이고, 월요일이 가장 쉽고 일요일이 가장 어렵다. */
export function dailyLevel(day: string): Level {
  const [y, m, d] = day.split('-').map(Number);
  const weekday = (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7; // 월요일 0
  const seed = 0x5da10000 ^ (y * 10000 + m * 100 + d);
  const pick = Math.floor(seeded(seed ^ 0x77)() * 3); // 돌, 얼음, 둘 다
  const walls = pick === 1 ? 0 : 4 + weekday, ice = pick === 0 ? 0 : 6 + weekday * 2;
  const pairs = 16 + Math.round(weekday * 1.5);
  return { pairs, kinds: kindsFor(pairs, 4), walls, ice, time: GAME_RULES.maxTime, seed };
}

/** 그 사람이 있는 곳의 날짜. 2027-01-01 */
export function dayKey(now: Date): string {
  const two = (n: number): string => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}

/** 시작 화면에 적는 한마디: 그 판에 있는 특별한 것. */
export function boardNote(walls: boolean, ice: boolean, time: number): string {
  const quick = time < GAME_RULES.maxTime;
  if (walls && ice) return `돌과 얼음이 함께 있어요${quick ? ` · ${time}초` : ''}`;
  if (walls) return `돌은 지울 수 없고 길을 막아요${quick ? ` · ${time}초` : ''}`;
  if (ice) return `얼음 칸은 옆에서 짝을 지우면 깨져요${quick ? ` · ${time}초` : ''}`;
  return quick ? `서둘러요! 시간이 ${time}초뿐이에요` : '빈칸을 누르면 마주 보는 같은 그림이 사라져요';
}

/** 이긴 판의 별(1~3). 남은 시간이 그 판의 시간에서 차지하는 몫으로 정한다. */
export function starsFor(timeLeft: number, maxTime: number): number {
  return 1 + GAME_RULES.starShares.filter(s => timeLeft >= maxTime * s).length;
}
