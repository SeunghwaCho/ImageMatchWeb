// Mock localStorage
const localStorageMock: Record<string, string> = {};
(global as any).localStorage = {
  getItem: (key: string) => localStorageMock[key] ?? null,
  setItem: (key: string, value: string) => { localStorageMock[key] = value; },
  removeItem: (key: string) => { delete localStorageMock[key]; },
  clear: () => { Object.keys(localStorageMock).forEach(k => delete localStorageMock[k]); },
};

// Mock AudioContext: counts what is started
let started: string[] = [];
let contexts = 0;
class MockNode {
  type = 'sine';
  buffer: unknown = null;
  frequency = { value: 0 };
  gain = { value: 1, setValueAtTime() {}, exponentialRampToValueAtTime() {} };
  constructor(private kind = '') {}
  connect() { return this; }
  start() { started.push(this.kind); }
  stop() {}
}
class MockAudioContext {
  state = 'running';
  currentTime = 0;
  destination = {};
  constructor() { contexts++; }
  createOscillator() { return new MockNode('tone'); }
  createGain() { return new MockNode(); }
  createBufferSource() { return new MockNode('file'); }
  resume() { return Promise.resolve(); }
}

(global as any).AudioContext = MockAudioContext;
(global as any).window = {
  AudioContext: MockAudioContext,
};

import { readdirSync } from 'fs';
import { SOUND_NAMES, SoundManager } from '../audio/SoundManager';

describe('SoundManager', () => {
  beforeEach(() => {
    localStorage.clear();
    started = [];
    contexts = 0;
  });

  test('initial state is not muted', () => {
    const sm = new SoundManager();
    expect(sm.muted).toBe(false);
  });

  test('reads muted state from localStorage', () => {
    localStorage.setItem('imagematch_muted', 'true');
    const sm = new SoundManager();
    expect(sm.muted).toBe(true);
  });

  test('toggleMute flips muted state', () => {
    const sm = new SoundManager();
    expect(sm.muted).toBe(false);
    sm.toggleMute();
    expect(sm.muted).toBe(true);
    sm.toggleMute();
    expect(sm.muted).toBe(false);
  });

  test('toggleMute persists to localStorage', () => {
    const sm = new SoundManager();
    sm.toggleMute();
    expect(localStorage.getItem('imagematch_muted')).toBe('true');
    sm.toggleMute();
    expect(localStorage.getItem('imagematch_muted')).toBe('false');
  });

  test.each(SOUND_NAMES)('%s: 파일이 없으면 합성음으로 난다', (name) => {
    new SoundManager().play(name);
    expect(started.length).toBeGreaterThan(0);
    expect(new Set(started)).toEqual(new Set(['tone']));
  });

  test('음소거면 아무것도 만들지 않고, 풀면 다시 난다', () => {
    const sm = new SoundManager();
    sm.toggleMute();
    sm.play('win');
    expect([started.length, contexts]).toEqual([0, 0]);
    sm.toggleMute();
    sm.play('click');
    expect(started).toEqual(['tone']);
  });

  test('같은 소리를 한꺼번에 여러 번 내지 않는다', () => {
    const sm = new SoundManager();
    sm.play('click'); sm.play('click'); sm.play('pause');
    expect(started.length).toBe(3); // click 1, pause 2
  });

  test('파일을 읽은 뒤에는 파일로 나고, 못 읽은 것은 합성음으로 남는다', async () => {
    const g = globalThis as any;
    g.OfflineAudioContext = class { decodeAudioData() { return Promise.resolve({}); } };
    g.fetch = (url: string) => Promise.resolve({ ok: !url.includes('miss'), arrayBuffer: () => Promise.resolve(new ArrayBuffer(4)) });
    const sm = new SoundManager();
    await sm.load();
    sm.play('win'); sm.play('miss');
    expect(started).toEqual(['file', 'tone']);
    delete g.OfflineAudioContext; delete g.fetch;
  });

  test('모든 소리의 파일이 있다', () => {
    expect(readdirSync('assets/sounds').sort()).toEqual(SOUND_NAMES.map(n => `${n}.wav`).sort());
  });
});
