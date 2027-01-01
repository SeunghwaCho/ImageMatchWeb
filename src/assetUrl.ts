// 그림과 소리의 주소. 한 파일 배포본(release.js)은 파일 내용을 data: 주소로 미리 넣어 둔다.

declare global {
  var __ASSETS__: Record<string, string> | undefined;
}

/** 넣어 둔 것이 있으면 그것을, 없으면 path 를 그대로 돌려준다. */
export function assetUrl(path: string): string {
  return globalThis.__ASSETS__?.[path] ?? path;
}
