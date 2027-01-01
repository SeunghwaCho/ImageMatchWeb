// 설정 화면에서 켜고 끄는 것. 켜자마자 필요해서 IndexedDB 가 아니라 localStorage 에 둔다. 소리는 SoundManager 가 맡는다.
export type Pref = 'buzz' | 'logo';
const KEYS: Record<Pref, string> = { buzz: 'imagematch_vibration', logo: 'imagematch_logo' };

/** 처음에는 켜져 있다. */
export const isOn = (p: Pref): boolean => localStorage.getItem(KEYS[p]) !== 'off';
export const turn = (p: Pref, on: boolean): void => localStorage.setItem(KEYS[p], on ? 'on' : 'off');

/** 1.2.1 까지는 소리를 끄면 진동도 꺼졌다. 그렇게 쓰던 사람의 진동이 갑자기 켜지지 않게 처음 한 번만 소리를 따른다. */
export function splitBuzz(muted: boolean): void {
  if (localStorage.getItem(KEYS.buzz) === null) turn('buzz', !muted);
}
