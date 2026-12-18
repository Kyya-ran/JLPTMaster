import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = '@jlptmaster/study_stats_v1';

export interface StudyStats {
  streak: number;
  best: number;
  lastDay: string;
  todayCount: number;
  total: number;
  dailyGoal: number;
}

const DEFAULT_STATS: StudyStats = { streak: 0, best: 0, lastDay: '', todayCount: 0, total: 0, dailyGoal: 20 };

const pad = (n: number) => String(n).padStart(2, '0');
const dayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => dayKey(new Date());
const yesterday = () => {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return dayKey(d);
};

async function readRaw(): Promise<StudyStats> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    return raw ? { ...DEFAULT_STATS, ...JSON.parse(raw) } : DEFAULT_STATS;
  } catch {
    return DEFAULT_STATS;
  }
}

/** Stats as they should be displayed right now (stale streak/day counters are zeroed). */
export async function loadStats(): Promise<StudyStats> {
  const s = await readRaw();
  const live = s.lastDay === today();
  const alive = live || s.lastDay === yesterday();
  return { ...s, todayCount: live ? s.todayCount : 0, streak: alive ? s.streak : 0 };
}

let queue: Promise<unknown> = Promise.resolve();

/** Records study activity (cards reviewed, questions answered). Writes are serialised to avoid races. */
export function recordActivity(amount = 1): Promise<StudyStats> {
  const job = queue.then(async () => {
    const s = await readRaw();
    const t = today();
    let { streak, todayCount } = s;
    if (s.lastDay === t) {
      todayCount += amount;
    } else {
      streak = s.lastDay === yesterday() ? streak + 1 : 1;
      todayCount = amount;
    }
    const next: StudyStats = { ...s, streak, todayCount, lastDay: t, total: s.total + amount, best: Math.max(s.best, streak) };
    await AsyncStorage.setItem(KEY, JSON.stringify(next));
    return next;
  });
  queue = job.catch(() => undefined);
  return job;
}
