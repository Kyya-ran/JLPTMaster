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

interface VocabEntry {
  jp: string;
  reading: string;
  en: string;
}

interface GrammarEntry {
  pattern: string;
  meaning: string;
  exampleJp: string;
  exampleReading: string;
  exampleEn: string;
}

interface KanjiEntry {
  char: string;
  reading: string;
  meaning: string;
}

interface QuizQuestion {
  prompt: string;
  options: string[];
  answerIndex: number;
}

interface LessonItem {
  id: number;
  title: string;
  subtitle: string;
  stats: string;
  unlocked: boolean;
  comingSoon?: boolean;
  vocab: VocabEntry[];
  grammar: GrammarEntry[];
  kanji: KanjiEntry[];
  quiz: QuizQuestion[];
}

interface UserPrefs {
  level: JLPTLevel;
  theme: ThemeMode;
  showFurigana: boolean;
  shuffleQuiz: boolean;
  completedIds: Record<string, boolean>;
}

const PREFS_STORAGE_KEY = '@jlptmaster/prefs_v2';

const DEFAULT_PREFS: UserPrefs = {
  level: 'N5',
  theme: 'dark',
  showFurigana: true,
  shuffleQuiz: true,
  completedIds: {},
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
      vocab: [
        { jp: 'わたし', reading: 'watashi', en: 'I / me' },
        { jp: '学生', reading: 'がくせい (gakusei)', en: 'student' },
        { jp: '先生', reading: 'せんせい (sensei)', en: 'teacher / instructor' },
        { jp: '日本', reading: 'にほん (Nihon)', en: 'Japan' },
        { jp: 'はじめまして', reading: 'hajimemashite', en: 'How do you do? (Nice to meet you)' },
      ],
      grammar: [
        {
          pattern: 'A は B です',
          meaning: 'A is B (polite identification)',
          exampleJp: 'わたしは学生です。',
          exampleReading: 'Watashi wa gakusei desu.',
          exampleEn: 'I am a student.',
        },
        {
          pattern: 'A は B ではありません',
          meaning: 'A is not B (polite negative)',
          exampleJp: 'わたしは先生ではありません。',
          exampleReading: 'Watashi wa sensei dewa arimasen.',
          exampleEn: 'I am not a teacher.',
        },
      ],
      kanji: [
        { char: '私', reading: 'わたし / し', meaning: 'I, private' },
        { char: '学', reading: 'まな・ぶ / がく', meaning: 'study, learning' },
        { char: '生', reading: 'い・きる / せい', meaning: 'life, birth, student' },
        { char: '日', reading: 'ひ / にち', meaning: 'day, sun, Japan' },
      ],
      quiz: [
        {
          prompt: 'How do you say "I am a student" politely?',
          options: [
            'わたしは学生です。',
            'わたしは学生ではありません。',
            'これは先生です。',
          ],
          answerIndex: 0,
        },
        {
          prompt: 'What does 先生 (せんせい) mean?',
          options: ['Student', 'Teacher', 'Country'],
          answerIndex: 1,
        },
      ],
    },
    {
      id: 2,
      title: 'Lesson 2: Objects, Stationery & Ownership',
      subtitle: 'Pass Lesson 1 Shuffled Quiz (75%+) to unlock',
      stats: 'これ・それ・あれ · 42 Words · 8 Kanji',
      unlocked: false,
      vocab: [
        { jp: 'これ', reading: 'kore', en: 'this thing (near speaker)' },
        { jp: 'それ', reading: 'sore', en: 'that thing (near listener)' },
        { jp: 'あれ', reading: 'are', en: 'that thing over there (away from both)' },
        { jp: '本', reading: 'ほん (hon)', en: 'book' },
        { jp: 'かばん', reading: 'kaban', en: 'bag' },
      ],
      grammar: [
        {
          pattern: 'これ / それ / あれ は 〜です',
          meaning: 'This / that / that over there is ~',
          exampleJp: 'これはわたしの本です。',
          exampleReading: 'Kore wa watashi no hon desu.',
          exampleEn: 'This is my book.',
        },
      ],
      kanji: [
        { char: '本', reading: 'ほん / もと', meaning: 'book, origin' },
        { char: '何', reading: 'なに / なん', meaning: 'what' },
      ],
      quiz: [
        {
          prompt: 'Which word means "this thing" near the speaker?',
          options: ['それ', 'これ', 'あれ'],
          answerIndex: 1,
        },
      ],
    },
    {
      id: 3,
      title: 'Lesson 3: Places, Buildings & Prices',
      subtitle: 'Pass Lesson 2 Shuffled Quiz (75%+) to unlock',
      stats: 'ここ・そこ・あそこ · 40 Words · 9 Kanji',
      unlocked: false,
      vocab: [
        { jp: 'ここ', reading: 'koko', en: 'here' },
        { jp: 'そこ', reading: 'soko', en: 'there (near listener)' },
        { jp: 'あそこ', reading: 'asoko', en: 'over there' },
        { jp: 'いくら', reading: 'ikura', en: 'how much (price)' },
      ],
      grammar: [
        {
          pattern: 'ここは 〜 です',
          meaning: 'Here is ~',
          exampleJp: 'ここは図書館です。',
          exampleReading: 'Koko wa toshokan desu.',
          exampleEn: 'Here is the library.',
        },
      ],
      kanji: [
        { char: '今', reading: 'いま / こん', meaning: 'now' },
        { char: '円', reading: 'えん', meaning: 'yen, circle' },
      ],
      quiz: [
        {
          prompt: 'What does いくら ask about?',
          options: ['Time', 'Price', 'Location'],
          answerIndex: 1,
        },
      ],
    },
    {
      id: 4,
      title: 'Lesson 4: Time, Hours & Daily Verbs',
      subtitle: 'Pass Lesson 3 Shuffled Quiz (75%+) to unlock',
      stats: 'Telling time · 44 Words · 11 Kanji',
      unlocked: false,
      comingSoon: true,
      vocab: [{ jp: 'いま', reading: 'いま', en: 'now' }],
      grammar: [],
      kanji: [{ char: '時', reading: 'とき / じ', meaning: 'time, hour' }],
      quiz: [],
    },
    {
      id: 5,
      title: 'Lesson 5: Going, Coming & Transport',
      subtitle: 'Pass Lesson 4 Shuffled Quiz (75%+) to unlock',
      stats: 'いく・くる・かえる · 36 Words · 10 Kanji',
      unlocked: false,
      comingSoon: true,
      vocab: [{ jp: 'いきます', reading: 'いきます', en: 'to go' }],
      grammar: [],
      kanji: [{ char: '行', reading: 'い・く / こう', meaning: 'go' }],
      quiz: [],
    },
    {
      id: 6,
      title: 'Lesson 6: N5 Master Lesson 6',
      subtitle: 'Coming in next content pack',
      stats: 'Offline bundle queued',
      unlocked: false,
      comingSoon: true,
      vocab: [],
      grammar: [],
      kanji: [],
      quiz: [],
    },
    {
      id: 7,
      title: 'Lesson 7: N5 Master Lesson 7',
      subtitle: 'Coming in next content pack',
      stats: 'Offline bundle queued',
      unlocked: false,
      comingSoon: true,
      vocab: [],
      grammar: [],
      kanji: [],
      quiz: [],
    },
    {
      id: 8,
      title: 'Lesson 8: N5 Master Lesson 8',
      subtitle: 'Coming in next content pack',
      stats: 'Offline bundle queued',
      unlocked: false,
      comingSoon: true,
      vocab: [],
      grammar: [],
      kanji: [],
      quiz: [],
    },
  ],
  N4: [
    {
      id: 1,
      title: 'N4 Lesson 1: Volitional & Intentions',
      subtitle: 'Expressing plans and offers with 〜ようと思う',
      stats: '45 Words · 7 Grammar · 14 Kanji',
      unlocked: true,
      vocab: [
        { jp: '予定', reading: 'よてい (yotei)', en: 'plan / schedule' },
        { jp: '準備', reading: 'じゅんび (junbi)', en: 'preparation' },
      ],
      grammar: [
        {
          pattern: 'Volitional + と思っています',
          meaning: 'I am thinking of / planning to ~',
          exampleJp: '来月、京都へ行こうと思っています。',
          exampleReading: 'Raigetsu, Kyōto e ikō to omotte imasu.',
          exampleEn: 'I am planning to go to Kyoto next month.',
        },
      ],
      kanji: [{ char: '意', reading: 'い', meaning: 'mind, intention' }],
      quiz: [
        {
          prompt: '〜と思っています expresses:',
          options: ['A current plan/intention', 'Past regret', 'Permission'],
          answerIndex: 0,
        },
      ],
    },
  ],
  N3: [
    {
      id: 1,
      title: 'N3 Bridge: Nuance & Context',
      subtitle: 'Intermediate pack starter lesson',
      stats: 'Starter pack',
      unlocked: true,
      vocab: [{ jp: '雰囲気', reading: 'ふんいき (funʼiki)', en: 'atmosphere / mood' }],
      grammar: [],
      kanji: [],
      quiz: [],
    },
  ],
  N2: [
    {
      id: 1,
      title: 'N2 Bridge: Abstract Expressions',
      subtitle: 'Upper-intermediate starter lesson',
      stats: 'Starter pack',
      unlocked: true,
      vocab: [{ jp: '傾向', reading: 'けいこう (keikō)', en: 'tendency / trend' }],
      grammar: [],
      kanji: [],
      quiz: [],
    },
  ],
  N1: [
    {
      id: 1,
      title: 'N1 Bridge: Formal & Editorial Japanese',
      subtitle: 'Advanced starter lesson',
      stats: 'Starter pack',
      unlocked: true,
      vocab: [{ jp: '観点', reading: 'かんてん (kanten)', en: 'point of view / perspective' }],
      grammar: [],
      kanji: [],
      quiz: [],
    },
  ],
};

function getPalette(theme: ThemeMode) {
  if (theme === 'dark') {
    return {
      bg: '#08111E',
      card: '#101D30',
      cardMuted: '#162740',
      text: '#F8FAFC',
      subtext: '#94A3B8',
      border: 'rgba(148, 163, 184, 0.22)',
      accent: '#38BDF8',
      accentText: '#062438',
      badgeBg: 'rgba(20, 184, 166, 0.18)',
      badgeText: '#5EEAD4',
      glassBg: 'rgba(16, 29, 48, 0.84)',
      glassPill: 'rgba(56, 189, 248, 0.18)',
      glassBorder: 'rgba(186, 230, 253, 0.28)',
    };
  }
  if (theme === 'indigo') {
    return {
      bg: '#EEF2FF',
      card: '#FFFFFF',
      cardMuted: '#E0E7FF',
      text: '#1E1B4B',
      subtext: '#4338CA',
      border: 'rgba(79, 70, 229, 0.2)',
      accent: '#4F46E5',
      accentText: '#FFFFFF',
      badgeBg: 'rgba(79, 70, 229, 0.14)',
      badgeText: '#3730A3',
      glassBg: 'rgba(255, 255, 255, 0.84)',
      glassPill: 'rgba(79, 70, 229, 0.16)',
      glassBorder: 'rgba(255, 255, 255, 0.85)',
    };
  }
  return {
    bg: '#F8FAFC',
    card: '#FFFFFF',
    cardMuted: '#F1F5F9',
    text: '#0F172A',
    subtext: '#64748B',
    border: 'rgba(15, 23, 42, 0.12)',
    accent: '#2563EB',
    accentText: '#FFFFFF',
    badgeBg: 'rgba(22, 163, 74, 0.14)',
    badgeText: '#166534',
    glassBg: 'rgba(255, 255, 255, 0.86)',
    glassPill: 'rgba(37, 99, 235, 0.14)',
    glassBorder: 'rgba(255, 255, 255, 0.9)',
  };
}

export default function JLPTMasterHomeScreen() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('home');
  const [prefs, setPrefs] = useState<UserPrefs>(DEFAULT_PREFS);
  const [selectedLesson, setSelectedLesson] = useState<LessonItem | null>(null);
  const [lessonSection, setLessonSection] = useState<'vocab' | 'grammar' | 'kanji' | 'quiz'>('vocab');
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, number>>({});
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
          completedIds:
            parsed.completedIds && typeof parsed.completedIds === 'object'
              ? parsed.completedIds
              : prev.completedIds,
        }));
      })
      .catch(() => {});
  }, []);

  const savePrefs = async (next: UserPrefs) => {
    setPrefs(next);
    try {
      await AsyncStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(next));
    } catch {}
  };

  const palette = useMemo(() => getPalette(prefs.theme), [prefs.theme]);

  const lessons = useMemo(() => {
    const base = LESSONS_BY_LEVEL[prefs.level];
    return base.map((item, index) => {
      if (index === 0) return { ...item, unlocked: true };
      const prevKey = `${prefs.level}-${base[index - 1].id}`;
      const unlockedByPrev = Boolean(prefs.completedIds[prevKey]);
      return {
        ...item,
        unlocked: item.unlocked || unlockedByPrev,
      };
    });
  }, [prefs.level, prefs.completedIds]);

  const openLesson = (lesson: LessonItem) => {
    if (!lesson.unlocked) {
      Alert.alert(
        'Lesson Locked',
        'Complete the previous lesson quiz (75%+) to unlock this lesson.'
      );
      return;
    }
    setSelectedLesson(lesson);
    setLessonSection('vocab');
    setSelectedAnswers({});
  };

  const handleSubmitQuiz = (lesson: LessonItem) => {
    if (lesson.quiz.length === 0) {
      const nextCompleted = {
        ...prefs.completedIds,
        [`${prefs.level}-${lesson.id}`]: true,
      };
      savePrefs({ ...prefs, completedIds: nextCompleted });
      Alert.alert('Lesson Completed', 'Marked as completed and next lesson unlocked.');
      return;
    }

    let correct = 0;
    lesson.quiz.forEach((q, idx) => {
      if (selectedAnswers[idx] === q.answerIndex) {
        correct += 1;
      }
    });
    const scorePct = Math.round((correct / lesson.quiz.length) * 100);
    const passed = scorePct >= 75;

    if (passed) {
      const nextCompleted = {
        ...prefs.completedIds,
        [`${prefs.level}-${lesson.id}`]: true,
      };
      savePrefs({ ...prefs, completedIds: nextCompleted });
      Alert.alert(
        `Quiz Passed (${scorePct}%)`,
        `${correct}/${lesson.quiz.length} correct! The next lesson is now unlocked.`
      );
    } else {
      Alert.alert(
        `Score: ${scorePct}%`,
        `${correct}/${lesson.quiz.length} correct. Aim for 75%+ to unlock the next lesson.`
      );
    }
  };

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
          Updates.channel ?? 'production'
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
            onPress={() => {
              setSelectedLesson(null);
              setActiveTab(activeTab === 'settings' ? 'home' : 'settings');
            }}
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

        {/* Main Scrollable View */}
        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {selectedLesson ? (
            <>
              <Pressable
                onPress={() => setSelectedLesson(null)}
                style={[
                  styles.backBtn,
                  { backgroundColor: palette.card, borderColor: palette.border },
                ]}
              >
                <Text style={[styles.backBtnText, { color: palette.text }]}>
                  ← Back to {prefs.level} Lessons
                </Text>
              </Pressable>

              <Text style={[styles.pageTitle, { color: palette.text }]}>{selectedLesson.title}</Text>
              <Text style={[styles.pageSubtitle, { color: palette.subtext }]}>
                {selectedLesson.subtitle}
              </Text>

              {/* Lesson Sub-Sections */}
              <View style={styles.levelRow}>
                {(
                  [
                    { id: 'vocab', label: `Vocab (${selectedLesson.vocab.length})` },
                    { id: 'grammar', label: `Grammar (${selectedLesson.grammar.length})` },
                    { id: 'kanji', label: `Kanji (${selectedLesson.kanji.length})` },
                    { id: 'quiz', label: `Quiz (${selectedLesson.quiz.length})` },
                  ] as { id: 'vocab' | 'grammar' | 'kanji' | 'quiz'; label: string }[]
                ).map((sec) => {
                  const active = lessonSection === sec.id;
                  return (
                    <Pressable
                      key={sec.id}
                      onPress={() => setLessonSection(sec.id)}
                      style={[
                        styles.levelChip,
                        {
                          backgroundColor: active ? palette.accent : palette.cardMuted,
                          borderColor: active ? palette.accent : palette.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.levelChipText,
                          { color: active ? palette.accentText : palette.text },
                        ]}
                      >
                        {sec.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {lessonSection === 'vocab' &&
                selectedLesson.vocab.map((word, idx) => (
                  <View
                    key={`${word.jp}-${idx}`}
                    style={[
                      styles.card,
                      { backgroundColor: palette.card, borderColor: palette.border },
                    ]}
                  >
                    <Text style={[styles.jpLarge, { color: palette.text }]}>{word.jp}</Text>
                    {prefs.showFurigana && (
                      <Text style={[styles.readingText, { color: palette.accent }]}>
                        {word.reading}
                      </Text>
                    )}
                    <Text style={[styles.cardMutedText, { color: palette.subtext }]}>{word.en}</Text>
                  </View>
                ))}

              {lessonSection === 'grammar' &&
                selectedLesson.grammar.map((item, idx) => (
                  <View
                    key={`${item.pattern}-${idx}`}
                    style={[
                      styles.card,
                      { backgroundColor: palette.card, borderColor: palette.border },
                    ]}
                  >
                    <Text style={[styles.sectionTitle, { color: palette.text }]}>{item.pattern}</Text>
                    <Text style={[styles.cardMutedText, { color: palette.subtext }]}>
                      {item.meaning}
                    </Text>
                    <Text style={[styles.jpMedium, { color: palette.text }]}>{item.exampleJp}</Text>
                    {prefs.showFurigana && (
                      <Text style={[styles.readingText, { color: palette.accent }]}>
                        {item.exampleReading}
                      </Text>
                    )}
                    <Text style={[styles.cardMutedText, { color: palette.subtext }]}>
                      {item.exampleEn}
                    </Text>
                  </View>
                ))}

              {lessonSection === 'kanji' &&
                selectedLesson.kanji.map((k, idx) => (
                  <View
                    key={`${k.char}-${idx}`}
                    style={[
                      styles.card,
                      { backgroundColor: palette.card, borderColor: palette.border },
                    ]}
                  >
                    <Text style={[styles.kanjiChar, { color: palette.text }]}>{k.char}</Text>
                    {prefs.showFurigana && (
                      <Text style={[styles.readingText, { color: palette.accent }]}>{k.reading}</Text>
                    )}
                    <Text style={[styles.cardMutedText, { color: palette.subtext }]}>{k.meaning}</Text>
                  </View>
                ))}

              {lessonSection === 'quiz' && (
                <View style={{ gap: 12 }}>
                  {selectedLesson.quiz.map((q, qIdx) => (
                    <View
                      key={`q-${qIdx}`}
                      style={[
                        styles.card,
                        { backgroundColor: palette.card, borderColor: palette.border },
                      ]}
                    >
                      <Text style={[styles.sectionTitle, { color: palette.text }]}>
                        {qIdx + 1}. {q.prompt}
                      </Text>
                      {q.options.map((opt, optIdx) => {
                        const chosen = selectedAnswers[qIdx] === optIdx;
                        return (
                          <Pressable
                            key={`opt-${optIdx}`}
                            onPress={() =>
                              setSelectedAnswers((prev) => ({ ...prev, [qIdx]: optIdx }))
                            }
                            style={[
                              styles.quizOption,
                              {
                                backgroundColor: chosen ? palette.glassPill : palette.cardMuted,
                                borderColor: chosen ? palette.accent : palette.border,
                              },
                            ]}
                          >
                            <Text style={[styles.quizOptionText, { color: palette.text }]}>
                              {opt}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  ))}

                  <Pressable
                    onPress={() => handleSubmitQuiz(selectedLesson)}
                    style={[styles.primaryBtn, { backgroundColor: palette.accent }]}
                  >
                    <Text style={[styles.primaryBtnText, { color: palette.accentText }]}>
                      Submit Quiz & Check Unlock
                    </Text>
                  </Pressable>
                </View>
              )}
            </>
          ) : activeTab === 'home' ? (
            <>
              <Text style={[styles.pageTitle, { color: palette.text }]}>JLPTMaster Home</Text>
              <Text style={[styles.pageSubtitle, { color: palette.subtext }]}>
                Pick your JLPT level, open lessons to study, or manage appearance and OTA updates.
              </Text>

              <View
                style={[
                  styles.card,
                  { backgroundColor: palette.card, borderColor: palette.border },
                ]}
              >
                <Text style={[styles.sectionTitle, { color: palette.text }]}>Choose JLPT Level</Text>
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

              <View
                style={[
                  styles.card,
                  { backgroundColor: palette.card, borderColor: palette.border },
                ]}
              >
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

              <Text style={[styles.sectionHeading, { color: palette.text }]}>
                {prefs.level} Curriculum Preview
              </Text>
              {lessons.slice(0, 3).map((lesson) => (
                <Pressable
                  key={lesson.id}
                  onPress={() => openLesson(lesson)}
                  style={[
                    styles.lessonCard,
                    {
                      backgroundColor: palette.card,
                      borderColor: palette.border,
                      opacity: lesson.unlocked ? 1 : 0.75,
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.lessonNumber,
                      { backgroundColor: lesson.unlocked ? palette.accent : palette.cardMuted },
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
          ) : activeTab === 'lessons' ? (
            <>
              <Text style={[styles.pageTitle, { color: palette.text }]}>
                {prefs.level} Lesson Curriculum
              </Text>
              <Text style={[styles.pageSubtitle, { color: palette.subtext }]}>
                Tap an unlocked lesson to read vocabulary, grammar, kanji, and take the quiz.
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
                  onPress={() => openLesson(lesson)}
                  style={[
                    styles.lessonCard,
                    {
                      backgroundColor: palette.card,
                      borderColor: palette.border,
                      opacity: lesson.unlocked ? 1 : 0.75,
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.lessonNumber,
                      { backgroundColor: lesson.unlocked ? palette.accent : palette.cardMuted },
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
          ) : (
            <>
              <Text style={[styles.pageTitle, { color: palette.text }]}>
                Appearance & OTA Settings
              </Text>
              <Text style={[styles.pageSubtitle, { color: palette.subtext }]}>
                Customize how JLPTMaster looks and check over-the-air updates.
              </Text>

              <View
                style={[
                  styles.card,
                  { backgroundColor: palette.card, borderColor: palette.border },
                ]}
              >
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

              <View
                style={[
                  styles.card,
                  { backgroundColor: palette.card, borderColor: palette.border },
                ]}
              >
                <Text style={[styles.sectionTitle, { color: palette.text }]}>Study Preferences</Text>

                <View style={styles.switchRow}>
                  <View style={styles.switchLabelWrap}>
                    <Text style={[styles.switchTitle, { color: palette.text }]}>Show Furigana</Text>
                    <Text style={[styles.cardMutedText, { color: palette.subtext }]}>
                      Display reading hints above kanji & vocab
                    </Text>
                  </View>
                  <Switch
                    value={prefs.showFurigana}
                    onValueChange={(val) => savePrefs({ ...prefs, showFurigana: val })}
                  />
                </View>

                <View
                  style={[
                    styles.switchRow,
                    styles.switchRowDivider,
                    { borderTopColor: palette.border },
                  ]}
                >
                  <View style={styles.switchLabelWrap}>
                    <Text style={[styles.switchTitle, { color: palette.text }]}>
                      Shuffle Quiz Choices
                    </Text>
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

              <View
                style={[
                  styles.card,
                  { backgroundColor: palette.card, borderColor: palette.border },
                ]}
              >
                <Text style={[styles.sectionTitle, { color: palette.text }]}>
                  Over-the-Air (OTA) Updates
                </Text>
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

        {/* Floating Liquid / Tinted Glass Deck */}
        <View
          style={[
            styles.floatingGlassDeck,
            {
              backgroundColor: palette.glassBg,
              borderColor: palette.glassBorder,
            },
          ]}
        >
          {(
            [
              { key: 'home', label: 'Home' },
              { key: 'lessons', label: `${prefs.level} Lessons` },
              { key: 'settings', label: 'Settings' },
            ] as { key: ActiveTab; label: string }[]
          ).map((tab) => {
            const focused = activeTab === tab.key && !selectedLesson;
            return (
              <Pressable
                key={tab.key}
                onPress={() => {
                  setSelectedLesson(null);
                  setActiveTab(tab.key);
                }}
                style={[
                  styles.glassNavPill,
                  focused && {
                    backgroundColor: palette.glassPill,
                    borderColor: palette.accent,
                    borderWidth: 1,
                  },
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
    borderRadius: 12,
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
    paddingBottom: 108,
    gap: 12,
  },
  backBtn: {
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
  },
  backBtnText: {
    fontSize: 13,
    fontWeight: '700',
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
    borderRadius: 18,
    borderWidth: 1,
    padding: 14,
    gap: 8,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  cardMutedText: {
    fontSize: 13,
    lineHeight: 18,
  },
  jpLarge: {
    fontSize: 24,
    fontWeight: '800',
  },
  jpMedium: {
    fontSize: 16,
    fontWeight: '700',
    marginTop: 4,
  },
  kanjiChar: {
    fontSize: 32,
    fontWeight: '800',
  },
  readingText: {
    fontSize: 13,
    fontWeight: '700',
  },
  quizOption: {
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    marginTop: 4,
  },
  quizOptionText: {
    fontSize: 14,
    fontWeight: '600',
  },
  levelRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  levelChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12,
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
    borderRadius: 12,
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
    borderRadius: 14,
    alignItems: 'center',
  },
  primaryBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  secondaryBtn: {
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 14,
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
    borderRadius: 18,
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
  floatingGlassDeck: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 16,
    flexDirection: 'row',
    borderRadius: 26,
    borderWidth: 1,
    padding: 6,
    gap: 6,
    shadowColor: '#020617',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.28,
    shadowRadius: 18,
    elevation: 8,
  },
  glassNavPill: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 20,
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