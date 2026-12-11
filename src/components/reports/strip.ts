export const STRIP_HEIGHT = 64;
const MIN_BAR = 4;
export const EMPTY_BAR = 2;

export interface StripDay {
  day: number;
  date: string;
  total: number;
}

function pad(n: number) {
  return n < 10 ? `0${n}` : `${n}`;
}

export function buildMonthDays(monthOffset: number, totals: Map<string, number>, now = new Date()): StripDay[] {
  const first = new Date(now.getFullYear(), now.getMonth() - monthOffset, 1);
  const count = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const prefix = `${first.getFullYear()}-${pad(first.getMonth() + 1)}`;
  return Array.from({ length: count }, (_, i) => {
    const date = `${prefix}-${pad(i + 1)}`;
    return { day: i + 1, date, total: totals.get(date) ?? 0 };
  });
}

export function peakDay(days: StripDay[]): StripDay | null {
  let best: StripDay | null = null;
  for (const d of days) if (d.total > 0 && (!best || d.total > best.total)) best = d;
  return best;
}

export function barHeight(total: number, max: number, height = STRIP_HEIGHT): number {
  if (total <= 0 || max <= 0) return EMPTY_BAR;
  return Math.max(MIN_BAR, Math.round((total / max) * height));
}

export const WINDOW_DAYS = 30;

function isoOf(y: number, m: number, d: number): string {
  const date = new Date(y, m, d);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function buildWindowDays(todayKey: string, totals: Map<string, number>, count = WINDOW_DAYS): StripDay[] {
  const [y, m, d] = todayKey.split('-').map(Number);
  return Array.from({ length: count }, (_, i) => {
    const date = isoOf(y, m - 1, d - (count - 1 - i));
    return { day: Number(date.slice(8, 10)), date, total: totals.get(date) ?? 0 };
  });
}

export function buildChartDays(monthOffset: number, todayKey: string, totals: Map<string, number>): StripDay[] {
  if (monthOffset === 0) return buildWindowDays(todayKey, totals);
  const [y, m, d] = todayKey.split('-').map(Number);
  return buildMonthDays(monthOffset, totals, new Date(y, m - 1, d));
}

export function lowDay(days: StripDay[]): StripDay | null {
  let best: StripDay | null = null;
  for (const d of days) if (d.total > 0 && (!best || d.total < best.total)) best = d;
  return best;
}

export type DayTone = 'high' | 'low' | 'neutral';

export interface DayMarks {
  high: string | null;
  low: string | null;
}

export function dayMarks(days: StripDay[]): DayMarks {
  const high = peakDay(days);
  const low = lowDay(days);
  return { high: high?.date ?? null, low: low && low.date !== high?.date && low.total < (high?.total ?? 0) ? low.date : null };
}

export function dayTone(date: string, marks: DayMarks): DayTone {
  if (date === marks.high) return 'high';
  if (date === marks.low) return 'low';
  return 'neutral';
}

export interface AxisTick {
  index: number;
  date: string;
  today: boolean;
  withMonth: boolean;
}

const TICK_STEP = 7;
const TICK_GAP = 6;

export function axisTicks(days: StripDay[], todayKey: string): AxisTick[] {
  if (days.length === 0) return [];
  const last = days.length - 1;
  const rolling = days[last].date === todayKey && days[0].date.slice(0, 7) !== days[last].date.slice(0, 7);
  const picked = new Set<number>([0]);
  const todayIndex = days.findIndex((d) => d.date === todayKey);
  if (todayIndex >= 0) picked.add(todayIndex);
  if (rolling) {
    const boundary = days.findIndex((d, i) => i > 0 && d.date.slice(0, 7) !== days[i - 1].date.slice(0, 7));
    if (boundary > 0 && [...picked].every((p) => Math.abs(p - boundary) >= TICK_GAP)) picked.add(boundary);
  }
  for (let i = TICK_STEP; i <= last; i += TICK_STEP) {
    if ([...picked].every((p) => Math.abs(p - i) >= TICK_GAP)) picked.add(i);
  }
  let prevMonth = '';
  return [...picked]
    .sort((a, b) => a - b)
    .map((index) => {
      const date = days[index].date;
      const month = date.slice(0, 7);
      const withMonth = rolling && month !== prevMonth;
      prevMonth = month;
      return { index, date, today: date === todayKey, withMonth };
    });
}
