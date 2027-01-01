import { assetUrl } from '../assetUrl';

describe('assetUrl', () => {
  afterEach(() => { globalThis.__ASSETS__ = undefined; });

  test('returns the path when nothing is embedded', () => {
    expect(assetUrl('assets/blocks/hint.png')).toBe('assets/blocks/hint.png');
  });

  test('returns the embedded data, and the path for what is missing', () => {
    globalThis.__ASSETS__ = { 'assets/blocks/hint.png': 'data:image/png;base64,AAAA' };
    expect(assetUrl('assets/blocks/hint.png')).toBe('data:image/png;base64,AAAA');
    expect(assetUrl('assets/blocks/block0.png')).toBe('assets/blocks/block0.png');
  });
});
