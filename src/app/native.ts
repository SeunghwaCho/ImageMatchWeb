// 안드로이드 앱(chobocho/ImageMatch)과의 약속. 웹에서는 아무 일도 하지 않는다.
//   앱 → 페이지  window.imagematchBack()  뒤로 가기. 게임이 처리했으면 'done', 앱을 닫아도 되면 'exit'
//   페이지 → 앱  ImageMatchApp.postMessage('exit')  앱을 닫는다
//   앱 → 페이지  주소의 #legacy=최고점수,최고스테이지[,스테이지,점수,힌트]  웹으로 바뀌기 전 앱의 기록
import { LegacyRecord } from '../game/GameSession';

declare global {
  var ImageMatchApp: { postMessage(message: string): void } | undefined;
  var imagematchBack: (() => 'done' | 'exit') | undefined;
}

export const inApp = (): boolean => globalThis.ImageMatchApp !== undefined;
export const exitApp = (): void => globalThis.ImageMatchApp?.postMessage('exit');
export const onAppBack = (handle: () => 'done' | 'exit'): void => { globalThis.imagematchBack = handle; };

/** 옛 앱의 기록. 없거나 이상하면 null. */
export function legacyRecord(hash: string): LegacyRecord | null {
  const m = /^#legacy=(\d{1,9}(?:,\d{1,9}){1,4})$/.exec(hash);
  if (!m) return null;
  const n = m[1].split(',').map(Number);
  if (n.length !== 2 && n.length !== 5) return null;
  const [highScore, highStage, stage, score, hint] = n;
  return n.length === 5 ? { highScore, highStage, going: { stage, score, hint } } : { highScore, highStage };
}
