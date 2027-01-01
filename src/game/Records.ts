// 오래 남는 기록: 스테이지마다 가장 많이 받은 별과 오늘의 퍼즐. 새 게임을 해도 지워지지 않는다.

/** 오늘의 퍼즐의 기록. last 는 마지막으로 이긴 날, stars 는 그날 받은 별. */
export interface DailyRecord { last: string; stars: number; streak: number; best: number; days: number }

const noDaily = (): DailyRecord => ({ last: '', stars: 0, streak: 0, best: 0, days: 0 });
const isDay = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v);
const count = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0);

/** 바로 앞날. */
function dayBefore(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d - 1)).toISOString().slice(0, 10);
}

export class Records {
  /** n 번째 글자가 n 스테이지의 별(0~3). 첫 글자는 쓰지 않는다. */
  private stars = '0';
  private daily = noDaily();

  starsOf(stage: number): number { return Number(this.stars[stage] ?? 0); }
  get total(): number { return [...this.stars].reduce((sum, c) => sum + Number(c), 0); }

  /** 별을 적는다. 전보다 많이 받았으면 true. */
  winStage(stage: number, stars: number): boolean {
    if (stage < 1 || stars <= this.starsOf(stage)) return false;
    const all = this.stars.padEnd(stage + 1, '0');
    this.stars = all.slice(0, stage) + stars + all.slice(stage + 1);
    return true;
  }

  /** 그날의 퍼즐에서 받은 별. 아직 못 이겼으면 0. */
  dailyStars(day: string): number { return this.daily.last === day ? this.daily.stars : 0; }
  /** 이어서 이긴 날의 수. 오늘 아직 안 했어도 어제 이겼으면 끊기지 않았다. */
  streakOn(day: string): number { return this.daily.last >= dayBefore(day) ? this.daily.streak : 0; }
  get bestStreak(): number { return this.daily.best; }

  /** 그날의 퍼즐을 이겼다. 같은 날 여러 번 이기면 가장 많은 별만 남는다. */
  winDaily(day: string, stars: number): boolean {
    if (this.daily.last === day) {
      const better = stars > this.daily.stars;
      if (better) this.daily = { ...this.daily, stars };
      return better;
    }
    if (day < this.daily.last) return false; // 시계가 거꾸로 갔다(서쪽으로 날아갔다). 이어 온 기록을 지킨다
    const streak = this.streakOn(day) + 1;
    this.daily = { last: day, stars, streak, best: Math.max(this.daily.best, streak), days: this.daily.days + 1 };
    return true;
  }

  toJSON(): object { return { stars: this.stars, daily: { ...this.daily } }; }

  /** 이상한 값은 없는 것으로 본다. */
  static from(v: unknown): Records {
    const r = new Records();
    const data = (v ?? {}) as { stars?: unknown; daily?: Partial<DailyRecord> };
    if (typeof data.stars === 'string' && /^0[0-3]{0,1123}$/.test(data.stars)) r.stars = data.stars;
    const d = data.daily;
    if (d && isDay(d.last)) r.daily = { last: d.last, stars: Math.min(3, count(d.stars)), streak: count(d.streak), best: count(d.best), days: count(d.days) };
    return r;
  }
}
