import { Measure } from '../help/HelpBook';
import { POLICY, POLICY_URL, PolicyScreen } from '../ui/PolicyScreen';

const measure: Measure = (text, px, bold) =>
  [...text].reduce((a, c) => a + (c.charCodeAt(0) > 0x2000 ? 0.95 : 0.56), 0) * px * (bold ? 1.05 : 1);

const SIZES: [string, number, number][] = [
  ['폴드 접힘', 344, 882], ['작은 전화기', 360, 640], ['전화기', 412, 915], ['폴드 펼침', 884, 1104],
  ['FHD 가로', 1920, 1080], ['FHD 세로', 1080, 1920], ['눕힌 전화기', 915, 412], ['작은 눕힘', 740, 360],
];
const bare = (s: string): string => s.replace(/\s/g, '');

describe('개인정보 처리방침', () => {
  test.each(SIZES)('%s: 글이 빠짐없이 자리 안에 들어간다', (_n, w, h) => {
    const s = new PolicyScreen(measure), b = s.body(w, h), pages = s.pages(w, h);
    expect(bare(pages.flat().map(l => l.text).join(''))).toBe(bare(POLICY.flat().join('')));
    expect(b.px).toBeGreaterThanOrEqual(14);
    for (const p of pages) {
      expect(p.reduce((a, l, i) => a + 1 + (i > 0 ? l.gap : 0), 0) * b.line).toBeLessThanOrEqual(b.h + 0.01);
      expect(p[p.length - 1].head).toBe(false); // 제목만 남기지 않는다
      for (const l of p) expect(measure(l.text, l.head ? b.px * 1.1 : b.px, l.head)).toBeLessThanOrEqual(b.w);
    }
  });

  test.each(SIZES)('%s: 끝까지 넘겼다가 돌아온다. 단추는 화면 안에 있고 겹치지 않는다', (_n, w, h) => {
    const s = new PolicyScreen(measure), last = s.pages(w, h).length - 1;
    s.open();
    for (let i = 0; i <= last; i++) {
      const list = s.buttons(w, h), ids = list.map(b => b.id);
      expect([s.at(w, h), ids.includes('policy-prev'), ids.includes('policy-next'), ids.includes('policy-close')]).toEqual([i, i > 0, i < last, true]);
      list.forEach((b, j) => {
        expect(b.x).toBeGreaterThanOrEqual(0);
        expect(b.x + b.w).toBeLessThanOrEqual(w);
        expect(b.y + b.h).toBeLessThanOrEqual(h);
        if (j > 0) expect(list[j - 1].x + list[j - 1].w).toBeLessThanOrEqual(b.x);
      });
      s.turn(1, w, h);
    }
    expect(s.at(w, h)).toBe(last);
    for (let i = 0; i <= last; i++) s.turn(-1, w, h);
    expect(s.at(w, h)).toBe(0);
  });

  test('화면이 커져 쪽이 줄어도 글이 있는 쪽이다', () => {
    const s = new PolicyScreen(measure);
    for (let i = 0; i < 20; i++) s.turn(1, 740, 360);
    expect(s.pages(1080, 1920)[s.at(1080, 1920)].length).toBeGreaterThan(0);
  });

  test('블로그의 주소와 문의할 데가 있다', () => {
    expect(POLICY.flat().join()).toContain(POLICY_URL);
    expect(POLICY.flat().join()).toContain('문의');
  });
});
