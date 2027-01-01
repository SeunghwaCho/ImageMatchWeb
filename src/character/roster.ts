// 내 캐릭터: 열 사람 가운데 고른다.
// 여기에는 규칙만 있다. 그리기는 CharacterScreen, 저장은 GameStorage 가 한다.

export const MOODS = ['normal', 'happy', 'sad'] as const;
export type Mood = typeof MOODS[number];

export interface Character { id: string; name: string }

/** id 는 저장과 그림 파일의 이름에 쓰이므로 바꾸지 않는다. 새 사람은 끝에 더한다. */
export const PEOPLE: readonly Character[] = [
  { id: 'bohee', name: '보희' }, { id: 'jihee', name: '지희' }, { id: 'younghee', name: '영희' }, { id: 'cheolsu', name: '철수' },
  { id: 'dongsu', name: '동수' }, { id: 'seunghwa', name: '승화' }, { id: 'chaewon', name: '채원' }, { id: 'doyun', name: '도윤' },
  { id: 'jia', name: '지아' }, { id: 'seojun', name: '서준' },
];

export interface Roster { picked: string }

export const firstRoster = (): Roster => ({ picked: PEOPLE[0].id });

/** 저장에서 읽은 것을 다듬는다. 고른 사람이 없으면 첫 사람으로 한다(1.2.1 까지는 사진으로 더한 사람이 있었다). */
export function readRoster(v: unknown): Roster {
  const picked = typeof v === 'object' && v !== null ? (v as Record<string, unknown>).picked : null;
  return typeof picked === 'string' ? pick(firstRoster(), picked) : firstRoster();
}

export const pickedOne = (r: Roster): Character => PEOPLE.find(c => c.id === r.picked) ?? PEOPLE[0];

/** 없는 사람을 고르면 그대로다. */
export const pick = (r: Roster, id: string): Roster => (PEOPLE.some(c => c.id === id) ? { picked: id } : r);
