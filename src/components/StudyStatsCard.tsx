import { BlurView } from 'expo-blur';
import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { AppPalette } from '../constants/appPalette';
import { loadStats, type StudyStats } from '../lib/studyStats';
import ProgressRing from './ProgressRing';

/** Glass card on the hub: daily-goal ring + streak. `refreshKey` reloads stats when it changes. */
export default function StudyStatsCard({ palette, refreshKey }: { palette: AppPalette; refreshKey?: string }) {
  const [stats, setStats] = useState<StudyStats | null>(null);

  useEffect(() => {
    let alive = true;
    loadStats().then((s) => alive && setStats(s));
    return () => {
      alive = false;
    };
  }, [refreshKey]);

  if (!stats) return null;
  const progress = stats.dailyGoal > 0 ? stats.todayCount / stats.dailyGoal : 0;
  const done = progress >= 1;

  return (
    <View style={[s.wrap, { borderColor: palette.glassBorder, backgroundColor: palette.glassBg }]}>
      <BlurView intensity={40} tint={palette.isDark ? 'dark' : 'light'} style={StyleSheet.absoluteFill} />
      <View style={s.row}>
        <ProgressRing progress={progress} color={done ? '#34D399' : palette.accent} trackColor={palette.border}>
          <Text style={[s.ringNum, { color: palette.text }]}>{Math.min(stats.todayCount, stats.dailyGoal)}</Text>
          <Text style={[s.ringSub, { color: palette.subtext }]}>/ {stats.dailyGoal}</Text>
        </ProgressRing>

        <View style={s.info}>
          <Text style={[s.streak, { color: palette.text }]}>🔥 {stats.streak}-day streak</Text>
          <Text style={[s.line, { color: palette.subtext }]}>
            {done ? 'Daily goal complete — great work!' : `${stats.dailyGoal - stats.todayCount} more cards to hit today's goal`}
          </Text>
          <Text style={[s.line, { color: palette.subtext }]}>
            Best {stats.best} days · {stats.total} reviewed in total
          </Text>
        </View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { marginHorizontal: 16, marginVertical: 12, borderRadius: 28, borderWidth: 1, overflow: 'hidden', padding: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  info: { flex: 1, gap: 3 },
  streak: { fontSize: 18, fontWeight: '800' },
  line: { fontSize: 12.5, lineHeight: 17 },
  ringNum: { fontSize: 24, fontWeight: '800' },
  ringSub: { fontSize: 11, marginTop: -2 },
});
