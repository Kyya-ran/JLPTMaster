import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Updates from 'expo-updates';
import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';

type JLPTLevel = 'N5' | 'N4' | 'N3' | 'N2' | 'N1';
type ActiveTab = 'home' | 'lessons' | 'settings';
type ThemeMode = 'paper' | 'indigo' | 'dark';

interface LessonItem {
  id: number;
  title: string;
  subtitle: string;
  stats: string;
  unlocked: boolean;
  comingSoon?: boolean;
}

interface UserPrefs {
  level: JLPTLevel;
  theme: ThemeMode;
  showFurigana: boolean;
  shuffleQuiz: boolean;
}

const PREFS_STORAGE_KEY = '@jlptmaster/prefs_v1';

const DEFAULT_PREFS: UserPrefs = {
  level: 'N5',
  theme: 'paper',
  showFurigana: true,
  shuffleQuiz: true,
};

const LEVELS: JLPTLevel[] = ['N5', 'N4', 'N3', 'N2', 'N1'];

const LESSONS_BY_LEVEL: Record<JLPTLevel, LessonItem[]> = {
  N5: [
    {
      id: 1,
      title: 'Lesson 1: Introductions, Countries & Identity',
      subtitle: 'Core greetings, nationalities, and わたしは〜です',
      stats: '38 Words · 6 Grammar · 10 Kanji',
      unlocked: true,
    },
    {
      id: 2,
      title: 'Lesson 2: Objects, Stationery & Ownership',
      subtitle: 'Pass Lesson 1 Shuffled Quiz (75%+) to unlock',
      stats: 'これ・それ・あれ · 42 Words · 8 Kanji',
      unlocked: false,
    },
    {
      id: 3,
      title: 'Lesson 3: Places, Buildings & Prices',
      subtitle: 'Pass Lesson 2 Shuffled Quiz (75%+) to unlock',
      stats: 'ここ・そこ・あそこ · 40 Words · 9 Kanji',
      unlocked: false,
    },
    {
      id: 4,
      title: 'Lesson 4: Time, Hours & Daily Verbs',
      subtitle: 'Pass Lesson 3 Shuffled Quiz (75%+) to unlock',
      stats: 'Telling time · 44 Words · 11 Kanji',
      unlocked: false,
    },
    {
      id: 5,
      title: 'Lesson 5: Going, Coming & Transport',
      subtitle: 'Pass Lesson 4 Shuffled Quiz (75%+) to unlock',
      stats: 'いく・くる・かえる · 36 Words · 10 Kanji',
      unlocked: false,
    },
    {
      id: 6,
      title: 'Lesson 6: N5 Master Lesson 6',
      subtitle: 'Coming in next content pack',
      stats: 'Offline bundle queued',
      unlocked: false,
      comingSoon: true,
    },
    {
      id: 7,
      title: 'Lesson 7: N5 Master Lesson 7',
      subtitle: 'Coming in next content pack',
      stats: 'Offline bundle queued',
      unlocked: false,
      comingSoon: true,
    },
    {
      id: 8,
      title: 'Lesson 8: N5 Master Lesson 8',
      subtitle: 'Coming in next content pack',
      stats: 'Offline bundle queued',
      unlocked: false,
      comingSoon: true,
    },
  ],
  N4: [
    {
      id: 1,
      title: 'N4 Lesson 1: Volitional & Intentions',
      subtitle: 'Expressing plans and offers with 〜ようと思う',
      stats: '45 Words · 7 Grammar · 14 Kanji',
      unlocked: true,
    },
    {
      id: 2,
      title: 'N4 Lesson 2: Conditionals & Advice',
      subtitle: 'Pass N4 Lesson 1 Shuffled Quiz (75%+) to unlock',
      stats: '〜たら・〜ば · 48 Words · 12 Kanji',
      unlocked: false,
      comingSoon: true,
    },
  ],
  N3: [
    {
      id: 1,
      title: 'N3 Bridge: Nuance & Context',
      subtitle: 'Intermediate pack preview — add N3 JSON lessons next',
      stats: 'Starter pack',
      unlocked: true,
      comingSoon: true,
    },
  ],
  N2: [
    {
      id: 1,
      title: 'N2 Bridge: Abstract Expressions',
      subtitle: 'Upper-intermediate pack preview — add N2 JSON lessons next',
      stats: 'Starter pack',
      unlocked: true,
      comingSoon: true,
    },
  ],
  N1: [
    {
      id: 1,
      title: 'N1 Bridge: Formal & Editorial Japanese',
      subtitle: 'Advanced pack preview — add N1 JSON lessons next',
      stats: 'Starter pack',
      unlocked: true,
      comingSoon: true,
    },
  ],
};

function getPalette(theme: ThemeMode) {
  if (theme === 'dark') {
    return {
      bg: '#0F172A',
      card: '#1E293B',
      cardMuted: '#172033',
      text: '#F8FAFC',
      subtext: '#94A3B8',
      border: '#334155',
      accent: '#38BDF8',
      accentText: '#082F49',
      badgeBg: '#164E63',
      badgeText: '#BAE6FD',
      navBg: '#0B1120',
    };
  }
  if (theme === 'indigo') {
    return {
      bg: '#EEF2FF',
      card: '#FFFFFF',
      cardMuted: '#E0E7FF',
      text: '#1E1B4B',
      subtext: '#4338CA',
      border: '#C7D2FE',
      accent: '#4F46E5',
      accentText: '#FFFFFF',
      badgeBg: '#E0E7FF',
      badgeText: '#3730A3',
      navBg: '#FFFFFF',
    };
  }
  return {
    bg: '#F8FAFC',
    card: '#FFFFFF',
    cardMuted: '#F1F5F9',
    text: '#0F172A',
    subtext: '#64748B',
    border: '#E2E8F0',
    accent: '#2563EB',
    accentText: '#FFFFFF',
    badgeBg: '#DCFCE7',
    badgeText: '#166534',
    navBg: '#FFFFFF',
  };
}

export default function JLPTMasterHomeScreen() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('home');
  const [prefs, setPrefs] = useState<UserPrefs>(DEFAULT_PREFS);
  const [checkingOta, setCheckingOta] = useState(false);
  const [otaStatus, setOtaStatus] = useState<string>('Ready to check for OTA updates');

  useEffect(() => {
    AsyncStorage.getItem(PREFS_STORAGE_KEY)
      .then((raw) => {
        if (!raw) return;
        const parsed = JSON.parse(raw) as Partial<UserPrefs>;
        setPrefs((prev) => ({
          level: parsed.level && LEVELS.includes(parsed.level) ? parsed.level : prev.level,
          theme:
            parsed.theme === 'paper' || parsed.theme === 'indigo' || parsed.theme === 'dark'
              ? parsed.theme
              : prev.theme,
          showFurigana:
            typeof parsed.showFurigana === 'boolean' ? parsed.showFurigana : prev.showFurigana,
          shuffleQuiz:
            typeof parsed.shuffleQuiz === 'boolean' ? parsed.shuffleQuiz : prev.shuffleQuiz,
        }));
      })
      .catch(() => {
        // Keep defaults if storage is empty or unreadable
      });
  }, []);

  const savePrefs = async (next: UserPrefs) => {
    setPrefs(next);
    try {
      await AsyncStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage write errors
    }
  };

  const palette = useMemo(() => getPalette(prefs.theme), [prefs.theme]);
  const lessons = LESSONS_BY_LEVEL[prefs.level];

  const handleCheckOta = async () => {
    if (__DEV__) {
      const msg = 'Running in dev mode (__DEV__ is true). OTA checks run in built apps.';
      setOtaStatus(msg);
      Alert.alert('Dev Mode', msg);
      return;
    }

    if (!Updates.isEnabled) {
      const msg =
        'expo-updates is disabled in this installed build. Build and sideload a new .ipa first.';
      setOtaStatus(msg);
      Alert.alert('OTA Not Enabled', msg);
      return;
    }

    try {
      setCheckingOta(true);
      setOtaStatus('Checking Expo servers for updates...');
      const check = await Updates.checkForUpdateAsync();

      if (!check.isAvailable) {
        const msg = `Up to date (runtime: ${Updates.runtimeVersion ?? 'none'}, channel: ${
          Updates.channel ?? 'default'
        }).`;
        setOtaStatus(msg);
        Alert.alert('Already Up to Date', msg);
        return;
      }

      setOtaStatus('Update found! Downloading bundle...');
      await Updates.fetchUpdateAsync();
      setOtaStatus('Update downloaded! Reloading JLPTMaster...');
      Alert.alert('Update Downloaded', 'Restarting JLPTMaster to apply your update.');
      await Updates.reloadAsync();
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setOtaStatus(`OTA check failed: ${message}`);
      Alert.alert('OTA Check Failed', message);
    } finally {
      setCheckingOta(false);
    }
  };

  const handleShowBuildInfo = () => {
    Alert.alert(
      'Build & OTA Info',
      [
        `isEnabled: ${String(Updates.isEnabled)}`,
        `runtimeVersion: ${Updates.runtimeVersion ?? 'none'}`,
        `channel: ${Updates.channel ?? 'none'}`,
        `updateId: ${Updates.updateId ?? 'embedded'}`,
      ].join('\n')
    );
  };

  const handleLessonPress = (lesson: LessonItem) => {
    if (lesson.comingSoon) {
      Alert.alert(
        lesson.title,
        'This lesson pack is queued for offline JSON expansion. You can still review unlocked lessons right now.'
      );
      return;
    }
    if (!lesson.unlocked) {
      Alert.alert(
        'Lesson Locked',
        'Complete the previous lesson quiz with 75%+ to unlock this lesson.'
      );
      return;
    }
    Alert.alert(
      lesson.title,
      `${lesson.subtitle}\n\nFurigana: ${prefs.showFurigana ? 'ON' : 'OFF'} · Quiz Shuffle: ${
        prefs.shuffleQuiz ? 'ON' : 'OFF'
      }`
    );
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: palette.bg }]}>
      <View style={styles.container}>
        {/* Top Bar */}
        <View style={styles.topBar}>
          <View style={[styles.pillBadge, { backgroundColor: palette.badgeBg }]}>
            <Text style={[styles.pillBadgeText, { color: palette.badgeText }]}>
              JLPT {prefs.level} · OFFLINE READY · {prefs.theme.toUpperCase()}
            </Text>
          </View>

          <Pressable
            onPress={() => setActiveTab(activeTab === 'settings' ? 'home' : 'settings')}
            style={[
              styles.headerButton,
              {
                backgroundColor: activeTab === 'settings' ? palette.accent : palette.card,
                borderColor: palette.border,
              },
            ]}
          >
            <Text
              style={[
                styles.headerButtonText,
                { color: activeTab === 'settings' ? palette.accentText : palette.text },
              ]}
            >
              {activeTab === 'settings' ? 'Done' : 'Settings & OTA'}
            </Text>
          </Pressable>
        </View>

        {/* Main Content */}
        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {activeTab === 'home' && (
            <>
              <Text style={[styles.pageTitle, { color: palette.text }]}>JLPTMaster Home</Text>
              <Text style={[styles.pageSubtitle, { color: palette.subtext }]}>
                Pick your JLPT level, jump into lessons, or customize appearance and OTA updates.
              </Text>

              {/* Level Picker */}
              <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border }]}>
                <Text style={[styles.sectionTitle, { color: palette.text }]}>
                  Choose JLPT Level
                </Text>
                <Text style={[styles.cardMutedText, { color: palette.subtext }]}>
                  Active level: {prefs.level}
                </Text>

                <View style={styles.levelRow}>
                  {LEVELS.map((lvl) => {
                    const selected = prefs.level === lvl;
                    return (
                      <Pressable
                        key={lvl}
                        onPress={() => savePrefs({ ...prefs, level: lvl })}
                        style={[
                          styles.levelChip,
                          {
                            backgroundColor: selected ? palette.accent : palette.cardMuted,
                            borderColor: selected ? palette.accent : palette.border,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.levelChipText,
                            { color: selected ? palette.accentText : palette.text },
                          ]}
                        >
                          {lvl}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              {/* Quick Actions */}
              <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border }]}>
                <Text style={[styles.sectionTitle, { color: palette.text }]}>Quick Actions</Text>
                <View style={styles.actionRow}>
                  <Pressable
                    onPress={() => setActiveTab('lessons')}
                    style={[styles.primaryBtn, { backgroundColor: palette.accent }]}
                  >
                    <Text style={[styles.primaryBtnText, { color: palette.accentText }]}>
                      Open {prefs.level} Lessons ({lessons.length})
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={handleCheckOta}
                    disabled={checkingOta}
                    style={[
                      styles.secondaryBtn,
                      { backgroundColor: palette.cardMuted, borderColor: palette.border },
                    ]}
                  >
                    <Text style={[styles.secondaryBtnText, { color: palette.text }]}>
                      {checkingOta ? 'Checking...' : 'Check OTA Update'}
                    </Text>
                  </Pressable>
                </View>
                <Text style={[styles.statusFootnote, { color: palette.subtext }]}>{otaStatus}</Text>
              </View>

              {/* Preview of Selected Level Lessons */}
              <Text style={[styles.sectionHeading, { color: palette.text }]}>
                {prefs.level} Curriculum Preview
              </Text>
              {lessons.slice(0, 3).map((lesson) => (
                <Pressable
                  key={lesson.id}
                  onPress={() => handleLessonPress(lesson)}
                  style={[
                    styles.lessonCard,
                    {
                      backgroundColor: palette.card,
                      borderColor: palette.border,
                      opacity: lesson.unlocked ? 1 : 0.78,
                    },
                  ]}
                >
                  <View style={[styles.lessonNumber, { backgroundColor: palette.accent }]}>
                    <Text style={[styles.lessonNumberText, { color: palette.accentText }]}>
                      {lesson.id}
                    </Text>
                  </View>
                  <View style={styles.lessonBody}>
                    <Text style={[styles.lessonTitle, { color: palette.text }]}>{lesson.title}</Text>
                    <Text style={[styles.lessonSub, { color: palette.subtext }]}>
                      {lesson.subtitle}
                    </Text>
                    <Text style={[styles.lessonMeta, { color: palette.subtext }]}>
                      {lesson.stats}
                    </Text>
                  </View>
                </Pressable>
              ))}
            </>
          )}

          {activeTab === 'lessons' && (
            <>
              <Text style={[styles.pageTitle, { color: palette.text }]}>
                {prefs.level} Lesson Curriculum
              </Text>
              <Text style={[styles.pageSubtitle, { color: palette.subtext }]}>
                Pass each shuffled quiz (75%+) to unlock the next lesson.
              </Text>

              <View style={styles.levelRow}>
                {LEVELS.map((lvl) => {
                  const selected = prefs.level === lvl;
                  return (
                    <Pressable
                      key={lvl}
                      onPress={() => savePrefs({ ...prefs, level: lvl })}
                      style={[
                        styles.levelChip,
                        {
                          backgroundColor: selected ? palette.accent : palette.cardMuted,
                          borderColor: selected ? palette.accent : palette.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.levelChipText,
                          { color: selected ? palette.accentText : palette.text },
                        ]}
                      >
                        {lvl}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {lessons.map((lesson) => (
                <Pressable
                  key={lesson.id}
                  onPress={() => handleLessonPress(lesson)}
                  style={[
                    styles.lessonCard,
                    {
                      backgroundColor: palette.card,
                      borderColor: palette.border,
                      opacity: lesson.unlocked ? 1 : 0.78,
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.lessonNumber,
                      {
                        backgroundColor: lesson.unlocked ? palette.accent : palette.cardMuted,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.lessonNumberText,
                        { color: lesson.unlocked ? palette.accentText : palette.subtext },
                      ]}
                    >
                      {lesson.unlocked ? lesson.id : '🔒'}
                    </Text>
                  </View>
                  <View style={styles.lessonBody}>
                    <Text style={[styles.lessonTitle, { color: palette.text }]}>{lesson.title}</Text>
                    <Text style={[styles.lessonSub, { color: palette.subtext }]}>
                      {lesson.subtitle}
                    </Text>
                    <Text style={[styles.lessonMeta, { color: palette.subtext }]}>
                      {lesson.stats}
                    </Text>
                  </View>
                </Pressable>
              ))}
            </>
          )}

          {activeTab === 'settings' && (
            <>
              <Text style={[styles.pageTitle, { color: palette.text }]}>
                Appearance & OTA Settings
              </Text>
              <Text style={[styles.pageSubtitle, { color: palette.subtext }]}>
                Customize how JLPTMaster looks and check over-the-air updates.
              </Text>

              {/* Appearance Theme */}
              <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border }]}>
                <Text style={[styles.sectionTitle, { color: palette.text }]}>Appearance Theme</Text>
                <View style={styles.themeRow}>
                  {(
                    [
                      { id: 'paper', label: 'Warm Paper' },
                      { id: 'indigo', label: 'Indigo Mist' },
                      { id: 'dark', label: 'Slate Night' },
                    ] as { id: ThemeMode; label: string }[]
                  ).map((item) => {
                    const active = prefs.theme === item.id;
                    return (
                      <Pressable
                        key={item.id}
                        onPress={() => savePrefs({ ...prefs, theme: item.id })}
                        style={[
                          styles.themeChip,
                          {
                            backgroundColor: active ? palette.accent : palette.cardMuted,
                            borderColor: active ? palette.accent : palette.border,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.themeChipText,
                            { color: active ? palette.accentText : palette.text },
                          ]}
                        >
                          {item.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              {/* Study Preferences */}
              <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border }]}>
                <Text style={[styles.sectionTitle, { color: palette.text }]}>Study Preferences</Text>

                <View style={styles.switchRow}>
                  <View style={styles.switchLabelWrap}>
                    <Text style={[styles.switchTitle, { color: palette.text }]}>Show Furigana</Text>
                    <Text style={[styles.cardMutedText, { color: palette.subtext }]}>
                      Display reading hints above kanji
                    </Text>
                  </View>
                  <Switch
                    value={prefs.showFurigana}
                    onValueChange={(val) => savePrefs({ ...prefs, showFurigana: val })}
                  />
                </View>

                <View style={[styles.switchRow, styles.switchRowDivider, { borderTopColor: palette.border }]}>
                  <View style={styles.switchLabelWrap}>
                    <Text style={[styles.switchTitle, { color: palette.text }]}>Shuffle Quiz Choices</Text>
                    <Text style={[styles.cardMutedText, { color: palette.subtext }]}>
                      Randomize answer order during drills
                    </Text>
                  </View>
                  <Switch
                    value={prefs.shuffleQuiz}
                    onValueChange={(val) => savePrefs({ ...prefs, shuffleQuiz: val })}
                  />
                </View>
              </View>

              {/* OTA Update Controls */}
              <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border }]}>
                <Text style={[styles.sectionTitle, { color: palette.text }]}>Over-the-Air (OTA) Updates</Text>
                <Text style={[styles.cardMutedText, { color: palette.subtext }]}>
                  Runtime: {Updates.runtimeVersion ?? 'none'} · Enabled: {String(Updates.isEnabled)}
                </Text>
                <Text style={[styles.statusFootnote, { color: palette.subtext }]}>{otaStatus}</Text>

                <View style={styles.actionRow}>
                  <Pressable
                    onPress={handleCheckOta}
                    disabled={checkingOta}
                    style={[styles.primaryBtn, { backgroundColor: palette.accent }]}
                  >
                    <Text style={[styles.primaryBtnText, { color: palette.accentText }]}>
                      {checkingOta ? 'Checking...' : 'Check & Apply OTA Update'}
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={handleShowBuildInfo}
                    style={[
                      styles.secondaryBtn,
                      { backgroundColor: palette.cardMuted, borderColor: palette.border },
                    ]}
                  >
                    <Text style={[styles.secondaryBtnText, { color: palette.text }]}>
                      Show Build Info
                    </Text>
                  </Pressable>
                </View>
              </View>
            </>
          )}
        </ScrollView>

        {/* Bottom Navigation Bar */}
        <View
          style={[
            styles.bottomNav,
            { backgroundColor: palette.navBg, borderTopColor: palette.border },
          ]}
        >
          {(
            [
              { key: 'home', label: 'Home' },
              { key: 'lessons', label: `${prefs.level} Lessons` },
              { key: 'settings', label: 'Settings' },
            ] as { key: ActiveTab; label: string }[]
          ).map((tab) => {
            const focused = activeTab === tab.key;
            return (
              <Pressable
                key={tab.key}
                onPress={() => setActiveTab(tab.key)}
                style={[
                  styles.navItem,
                  focused && { backgroundColor: palette.cardMuted },
                ]}
              >
                <Text
                  style={[
                    styles.navLabel,
                    { color: focused ? palette.accent : palette.subtext },
                    focused && styles.navLabelActive,
                  ]}
                >
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  container: {
    flex: 1,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 6,
    gap: 8,
  },
  pillBadge: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  pillBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  headerButton: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
  },
  headerButtonText: {
    fontSize: 12,
    fontWeight: '700',
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 28,
    gap: 12,
  },
  pageTitle: {
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  pageSubtitle: {
    fontSize: 14,
    lineHeight: 20,
  },
  sectionHeading: {
    fontSize: 17,
    fontWeight: '700',
    marginTop: 4,
  },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  cardMutedText: {
    fontSize: 13,
  },
  levelRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  levelChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  levelChipText: {
    fontSize: 13,
    fontWeight: '700',
  },
  themeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  themeChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  themeChipText: {
    fontSize: 12,
    fontWeight: '700',
  },
  actionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  primaryBtn: {
    flexGrow: 1,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  primaryBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  secondaryBtn: {
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
  },
  secondaryBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  statusFootnote: {
    fontSize: 12,
    lineHeight: 17,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  switchRowDivider: {
    borderTopWidth: 1,
    paddingTop: 10,
  },
  switchLabelWrap: {
    flex: 1,
    gap: 2,
  },
  switchTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  lessonCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    gap: 12,
  },
  lessonNumber: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lessonNumberText: {
    fontSize: 15,
    fontWeight: '800',
  },
  lessonBody: {
    flex: 1,
    gap: 3,
  },
  lessonTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  lessonSub: {
    fontSize: 12,
    lineHeight: 17,
  },
  lessonMeta: {
    fontSize: 11,
    fontWeight: '600',
    marginTop: 2,
  },
  bottomNav: {
    flexDirection: 'row',
    borderTopWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 6,
  },
  navItem: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 12,
    alignItems: 'center',
  },
  navLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  navLabelActive: {
    fontWeight: '800',
  },
});