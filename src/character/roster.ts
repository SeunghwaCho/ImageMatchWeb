// 내 캐릭터: 열 사람 가운데 고르거나, 사진과 이름으로 새로 더한다.
// 여기에는 규칙만 있다. 그리기는 CharacterScreen, 사진을 받는 창은 AddBox, 저장은 GameStorage 가 한다.

export const MOODS = ['normal', 'happy', 'sad'] as const;
export type Mood = typeof MOODS[number];

/** 처음부터 있는 사람. id 는 저장과 그림 파일의 이름에 쓰이므로 바꾸지 않는다. 새 사람은 끝에 더한다. */
export const BUILT_IN: readonly { id: string; name: string }[] = [
  { id: 'bohee', name: '보희' }, { id: 'jihee', name: '지희' }, { id: 'younghee', name: '영희' }, { id: 'cheolsu', name: '철수' },
  { id: 'dongsu', name: '동수' }, { id: 'seunghwa', name: '승화' }, { id: 'chaewon', name: '채원' }, { id: 'doyun', name: '도윤' },
  { id: 'jia', name: '지아' }, { id: 'seojun', name: '서준' },
];

/** 사용자가 더한 사람. picture 는 정사각형 그림의 data: 주소이고 표정은 하나뿐이다. */
export interface AddedCharacter { id: string; name: string; picture: string }
export interface Character { id: string; name: string; picture?: string }
export interface Roster { picked: string; added: AddedCharacter[] }

export const NAME_MAX = 8;
export const ADDED_MAX = 6;
/** 줄여서 저장한 그림은 수십 KB 다. 이보다 크면 우리가 만든 것이 아니다. */
const PICTURE_MAX = 400_000;
const PICTURE = /^data:image\/(webp|png|jpeg);base64,[A-Za-z0-9+/=]+$/;

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

/** 빈칸을 하나로, 제어 문자와 글의 방향을 바꾸는 문자는 빼고, 눈에 보이는 글자로 여덟 자. */
export function cleanName(v: unknown): string {
  if (typeof v !== 'string') return '';
  const text = v.replace(/\s+/g, ' ').replace(/[\p{Cc}\p{Co}\p{Cs}\u200b\u200e\u200f\u2028-\u202e\u2060-\u206f\ufeff]/gu, '').trim();
  return Array.from(new Intl.Segmenter('ko', { granularity: 'grapheme' }).segment(text), s => s.segment).slice(0, NAME_MAX).join('').trim();
}

export const firstRoster = (): Roster => ({ picked: BUILT_IN[0].id, added: [] });

/** 저장에서 읽은 것을 다듬는다. 알 수 없는 것은 버리고, 고른 사람이 없으면 첫 사람으로 한다. */
export function readRoster(v: unknown): Roster {
  if (!isObject(v)) return firstRoster();
  const added: AddedCharacter[] = [];
  for (const c of Array.isArray(v.added) ? v.added : []) {
    if (!isObject(c) || typeof c.id !== 'string' || !/^my-\d+$/.test(c.id) || added.some(o => o.id === c.id)) continue;
    const name = cleanName(c.name);
    if (!name || typeof c.picture !== 'string' || c.picture.length > PICTURE_MAX || !PICTURE.test(c.picture)) continue;
    if (added.length < ADDED_MAX) added.push({ id: c.id, name, picture: c.picture });
  }
  const r: Roster = { picked: BUILT_IN[0].id, added };
  return typeof v.picked === 'string' ? pick(r, v.picked) : r;
}

export const everyone = (r: Roster): Character[] => [...BUILT_IN, ...r.added];
export const isAdded = (id: string): boolean => id.startsWith('my-');
export const canAdd = (r: Roster): boolean => r.added.length < ADDED_MAX;
export const pickedOne = (r: Roster): Character => everyone(r).find(c => c.id === r.picked) ?? BUILT_IN[0];

/** 없는 사람을 고르면 그대로다. */
export function pick(r: Roster, id: string): Roster {
  return everyone(r).some(c => c.id === id) ? { ...r, picked: id } : r;
}

/** 새 사람을 더하고 바로 고른다. 자리나 이름이나 그림이 없으면 그대로다. */
export function add(r: Roster, name: string, picture: string): Roster {
  const clean = cleanName(name);
  if (!canAdd(r) || !clean || picture.length > PICTURE_MAX || !PICTURE.test(picture)) return r;
  const id = `my-${Math.max(0, ...r.added.map(c => Number(c.id.slice(3)))) + 1}`;
  return { picked: id, added: [...r.added, { id, name: clean, picture }] };
}

/** 더한 사람만 지울 수 있다. 고른 사람을 지우면 첫 사람으로 돌아간다. */
export function remove(r: Roster, id: string): Roster {
  if (!r.added.some(c => c.id === id)) return r;
  return { picked: r.picked === id ? BUILT_IN[0].id : r.picked, added: r.added.filter(c => c.id !== id) };
}
