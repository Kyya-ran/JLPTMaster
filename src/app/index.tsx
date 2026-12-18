import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Updates from 'expo-updates';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Animated,
  Easing,
  LayoutAnimation,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Switch,
  Text,
  UIManager,
  View,
} from 'react-native';

import RestoredCurriculumApp from '../components/RestoredCurriculumApp';
import StudyStatsCard from '../components/StudyStatsCard';
import { APP_META } from '../constants/appMeta';
import { getAppPalette, JLPTLevel, ThemeMode } from '../constants/appPalette';
import { buildLessonVocabQuestions } from '../data/lessonVocabQuizzes';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

type ShellView = 'home' | 'study' | 'settings';

interface HubPrefs {
  level: JLPTLevel;
  theme: ThemeMode;
  defaultStartOnHome: boolean;
  unlockAllChapters: boolean;
}

const HUB_PREFS_KEY = '@jlptmaster/hub_prefs_v2';
const IDLE_HIDE_MS = 5000;
const LESSON_NUMBERS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

const DEFAULT_PREFS: HubPrefs = {
  level: 'N5',
  theme: 'dark',
  defaultStartOnHome: true,
  unlockAllChapters: true,
};

const LEVELS: { id: JLPTLevel; desc: string; status: string }[] = [
  {
    id: 'N5',
    desc: 'Foundational Kana, 38+ Words/Lesson, Core Grammar, Kanji, Audio & Shuffled Quizzes',
    status: 'Full Interactive Pack Ready',
  },
  {
    id: 'N4',
    desc: 'Everyday conversations, volitional forms, conditionals, and N4 Kanji drills',
    status: 'Track Selected · Expandable via OTA',
  },
  {
    id: 'N3',
    desc: 'Bridge to intermediate reading, spoken nuance, and natural speed patterns',
    status: 'Track Selected · Expandable via OTA',
  },
  {
    id: 'N2',
    desc: 'Business & news Japanese, formal connectors, and high-frequency compounds',
    status: 'Track Selected · Expandable via OTA',
  },
  {
    id: 'N1',
    desc: 'Advanced academic, editorial, and classical literary expressions',
    status: 'Track Selected · Expandable via OTA',
  },
];

export default function CombinedJLPTMasterRoot() {
  const [view, setView] = useState<ShellView>('home');
  const [prefs, setPrefs] = useState<HubPrefs>(DEFAULT_PREFS);
  const [deckExpandedInStudy, setDeckExpandedInStudy] = useState<boolean>(false);
  const [chromeVisible, setChromeVisible] = useState<boolean>(true);
  const [readingOnly, setReadingOnly] = useState<boolean>(false);
  const [checkingOta, setCheckingOta] = useState(false);
  const [otaStatus, setOtaStatus] = useState<string>(
    `${APP_META.japaneseName} ${APP_META.versionLabel} · Runtime: ${
      Updates.runtimeVersion ?? '1.0.0'
    } · Channel: ${Updates.channel ?? 'production'}`
  );

  const [selectedVocabLesson, setSelectedVocabLesson] = useState<number>(1);
  const [quizRound, setQuizRound] = useState<number>(0);
  const [questionIndex, setQuestionIndex] = useState<number>(0);
  const [pickedOption, setPickedOption] = useState<number | null>(null);
  const [correctCount, setCorrectCount] = useState<number>(0);

  const lastScrollY = useRef(0);
  const isExpandedRef = useRef(true);
  const readingOnlyRef = useRef(false);
  const idleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const chromeAnim = useRef(new Animated.Value(1)).current;
  const deckMorphAnim = useRef(new Animated.Value(0)).current;
  const deckExpandAnim = useRef(new Animated.Value(0)).current;

  const vocabQuestions = useMemo(
    () => buildLessonVocabQuestions(selectedVocabLesson, quizRound),
    [selectedVocabLesson, quizRound]
  );
  const currentQuestion = vocabQuestions[questionIndex] ?? vocabQuestions[0];

  const handleSelectVocabLesson = (lessonNum: number) => {
    setSelectedVocabLesson(lessonNum);
    setQuizRound((r) => r + 1);
    setQuestionIndex(0);
    setPickedOption(null);
    setCorrectCount(0);
  };

  const handlePickVocabAnswer = (optionIndex: number) => {
    if (pickedOption !== null || !currentQuestion) return;
    setPickedOption(optionIndex);
    if (optionIndex === currentQuestion.correctIndex) {
      setCorrectCount((c) => c + 1);
    }
  };

  const handleNextVocabQuestion = () => {
    if (questionIndex + 1 < vocabQuestions.length) {
      setQuestionIndex((i) => i + 1);
      setPickedOption(null);
    } else {
      setQuizRound((r) => r + 1);
      setQuestionIndex(0);
      setPickedOption(null);
      setCorrectCount(0);
    }
  };

  const animateDeckLayout = useCallback(() => {
    LayoutAnimation.configureNext(
      LayoutAnimation.create(
        340,
        LayoutAnimation.Types.easeInEaseOut,
        LayoutAnimation.Properties.opacity
      )
    );
  }, []);

  const toggleStudyDeckExpanded = useCallback(
    (nextExpanded: boolean) => {
      animateDeckLayout();
      setDeckExpandedInStudy(nextExpanded);
      Animated.spring(deckExpandAnim, {
        toValue: nextExpanded ? 1 : 0,
        friction: 8,
        tension: 75,
        useNativeDriver: false,
      }).start();
    },
    [animateDeckLayout, deckExpandAnim]
  );

  const setChromeExpanded = useCallback(
    (expanded: boolean) => {
      if (isExpandedRef.current === expanded) return;
      isExpandedRef.current = expanded;
      setChromeVisible(expanded);
      Animated.timing(chromeAnim, {
        toValue: expanded ? 1 : 0,
        duration: expanded ? 320 : 240,
        easing: expanded ? Easing.out(Easing.cubic) : Easing.in(Easing.cubic),
        useNativeDriver: false,
      }).start();
    },
    [chromeAnim]
  );

  const scheduleIdleHide = useCallback(() => {
    if (idleTimer.current) {
      clearTimeout(idleTimer.current);
    }
    idleTimer.current = setTimeout(() => {
      setChromeExpanded(false);
      if (!readingOnlyRef.current) {
        readingOnlyRef.current = true;
        setReadingOnly(true);
      }
    }, IDLE_HIDE_MS);
  }, [setChromeExpanded]);

  const wakeChrome = useCallback(() => {
    scheduleIdleHide();
    if (readingOnlyRef.current) {
      readingOnlyRef.current = false;
      setReadingOnly(false);
    }
    setChromeExpanded(true);
  }, [scheduleIdleHide, setChromeExpanded]);

  useEffect(() => {
    animateDeckLayout();
    if (view !== 'study') {
      setDeckExpandedInStudy(false);
      deckExpandAnim.setValue(0);
    }
    Animated.timing(deckMorphAnim, {
      toValue: view === 'study' ? 1 : 0,
      duration: 380,
      easing: Easing.bezier(0.22, 1, 0.36, 1),
      useNativeDriver: false,
    }).start();
  }, [view, animateDeckLayout, deckMorphAnim, deckExpandAnim]);

  useEffect(() => {
    scheduleIdleHide();
    return () => {
      if (idleTimer.current) clearTimeout(idleTimer.current);
    };
  }, [scheduleIdleHide, view]);

  useEffect(() => {
    AsyncStorage.getItem(HUB_PREFS_KEY)
      .then((raw) => {
        if (!raw) return;
        const parsed = JSON.parse(raw) as Partial<HubPrefs>;
        const next: HubPrefs = {
          level:
            parsed.level && ['N5', 'N4', 'N3', 'N2', 'N1'].includes(parsed.level)
              ? parsed.level
              : DEFAULT_PREFS.level,
          theme:
            parsed.theme === 'paper' || parsed.theme === 'indigo' || parsed.theme === 'dark'
              ? parsed.theme
              : DEFAULT_PREFS.theme,
          defaultStartOnHome:
            typeof parsed.defaultStartOnHome === 'boolean'
              ? parsed.defaultStartOnHome
              : DEFAULT_PREFS.defaultStartOnHome,
          unlockAllChapters:
            typeof parsed.unlockAllChapters === 'boolean'
              ? parsed.unlockAllChapters
              : DEFAULT_PREFS.unlockAllChapters,
        };
        setPrefs(next);
        if (!next.defaultStartOnHome) {
          setView('study');
        }
      })
      .catch(() => {});
  }, []);

  const savePrefs = async (next: HubPrefs) => {
    setPrefs(next);
    try {
      await AsyncStorage.setItem(HUB_PREFS_KEY, JSON.stringify(next));
    } catch {}
  };

  const palette = useMemo(() => getAppPalette(prefs.theme), [prefs.theme]);
  const activeLevelObj = LEVELS.find((l) => l.id === prefs.level) ?? LEVELS[0];

  const handleScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const y = e.nativeEvent.contentOffset.y;
    const diff = y - lastScrollY.current;
    lastScrollY.current = y;

    if (y > 32 && diff > 5) {
      setChromeExpanded(false);
    } else if (diff < -8 || y <= 8) {
      setChromeExpanded(true);
    }
    scheduleIdleHide();
  };

  const handleCheckOta = async () => {
    wakeChrome();
    if (__DEV__) {
      const msg = 'Dev mode (__DEV__) active. OTA checks run in built .ipa installs.';
      setOtaStatus(msg);
      Alert.alert('Dev Mode', msg);
      return;
    }
    if (!Updates.isEnabled) {
      const msg = 'expo-updates is not enabled in this binary. Sideload an enabled .ipa build.';
      setOtaStatus(msg);
      Alert.alert('OTA Disabled', msg);
      return;
    }
    try {
      setCheckingOta(true);
      setOtaStatus('Checking Expo production channel...');
      const check = await Updates.checkForUpdateAsync();
      if (!check.isAvailable) {
        const msg = `Up to date (${APP_META.japaneseName} ${APP_META.versionLabel} · runtime: ${
          Updates.runtimeVersion ?? '1.0.0'
        }, channel: ${Updates.channel ?? 'production'})`;
        setOtaStatus(msg);
        Alert.alert('Already Up to Date', msg);
        return;
      }
      setOtaStatus('Downloading update...');
      await Updates.fetchUpdateAsync();
      Alert.alert('Update Downloaded', 'Restarting to apply update...');
      await Updates.reloadAsync();
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setOtaStatus(`OTA Error: ${message}`);
      Alert.alert('OTA Check Failed', message);
    } finally {
      setCheckingOta(false);
    }
  };

  const handleShowBuildInfo = () => {
    wakeChrome();
    Alert.alert(
      'Build & OTA Diagnostics',
      [
        `appName: ${APP_META.japaneseName} (${APP_META.englishName})`,
        `appVersion: ${APP_META.versionLabel}`,
        `unlockAllChapters: ${String(prefs.unlockAllChapters)}`,
        `isEnabled: ${String(Updates.isEnabled)}`,
        `runtimeVersion: ${Updates.runtimeVersion ?? '1.0.0'}`,
        `channel: ${Updates.channel ?? 'production'}`,
        `updateId: ${Updates.updateId ?? 'embedded'}`,
      ].join('\n')
    );
  };

  const topBarTranslateY = chromeAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [-18, 0],
  });

  const topBarOpacity = chromeAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 1],
  });

  const isInStudy = view === 'study';
  const isFoldedIcon = isInStudy && !deckExpandedInStudy;

  const deckBottom = deckMorphAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [38, 102],
  });

  const deckScale = deckExpandAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.97, 1],
  });

  const deckOpacity = chromeAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.88, 0.99],
  });

  const hideAllOverlay = isInStudy && readingOnly;

  return (
    <View
      onTouchStart={wakeChrome}
      style={[styles.fullScreenRoot, { backgroundColor: palette.bg }]}
    >
      <StatusBar barStyle={prefs.theme === 'dark' ? 'light-content' : 'dark-content'} />

      {!hideAllOverlay && (
        <Animated.View
          pointerEvents={chromeVisible ? 'auto' : 'none'}
          style={[
            styles.safariTopOverlay,
            {
              opacity: topBarOpacity,
              transform: [{ translateY: topBarTranslateY }],
              backgroundColor: palette.glassBg,
              borderBottomColor: palette.border,
            },
          ]}
        >
          <View style={styles.safariTopInner}>
            <View style={[styles.pillBadge, { backgroundColor: palette.badgeBg }]}>
              <Text style={[styles.pillBadgeText, { color: palette.badgeText }]}>
                {APP_META.japaneseName} · {APP_META.versionLabel} · {prefs.level}
              </Text>
            </View>

            <View style={styles.topRightActions}>
              {isInStudy && (
                <Pressable
                  onPress={() => {
                    readingOnlyRef.current = true;
                    setReadingOnly(true);
                    setChromeExpanded(false);
                  }}
                  style={[
                    styles.headerButton,
                    { backgroundColor: palette.cardMuted, borderColor: palette.border },
                  ]}
                >
                  <Text style={[styles.headerButtonText, { color: palette.text }]}>Focus</Text>
                </Pressable>
              )}

              <Pressable
                onPress={() => {
                  wakeChrome();
                  setView(view === 'settings' ? 'home' : 'settings');
                }}
                style={[
                  styles.headerButton,
                  {
                    backgroundColor: view === 'settings' ? palette.accent : palette.cardMuted,
                    borderColor: palette.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.headerButtonText,
                    { color: view === 'settings' ? palette.accentText : palette.text },
                  ]}
                >
                  {view === 'settings' ? 'Done' : 'Settings'}
                </Text>
              </Pressable>
            </View>
          </View>
        </Animated.View>
      )}

      {hideAllOverlay && (
        <Pressable
          onPress={wakeChrome}
          style={[
            styles.minimalWakePill,
            {
              backgroundColor: palette.glassBg,
              borderColor: palette.glassBorder,
            },
          ]}
        >
          <Text style={[styles.minimalWakeText, { color: palette.subtext }]}>
            {APP_META.japaneseName} {APP_META.versionLabel} · Tap for controls
          </Text>
        </Pressable>
      )}

      {isInStudy ? (
        <View style={[styles.fullBleedStudy, { backgroundColor: palette.bg }]}>
          <RestoredCurriculumApp />
        </View>
      ) : (
        <ScrollView
          style={styles.fullBleedScroll}
          contentContainerStyle={styles.fullBleedContent}
          onScroll={handleScroll}
          scrollEventThrottle={16}
          showsVerticalScrollIndicator={false}
        >
          {view === 'home' ? (
            <>
              <View style={[styles.edgeBand, { borderBottomColor: palette.border }]}>
                <Text style={[styles.heroTitle, { color: palette.text }]}>
                  {APP_META.japaneseName}{' '}
                  <Text style={[styles.versionTag, { color: palette.accent }]}>
                    {APP_META.versionLabel}
                  </Text>
                </Text>
                <Text style={[styles.pageSubtitle, { color: palette.subtext }]}>
                  Full-bleed workspace for {APP_META.japaneseName} ({APP_META.versionLabel}). In
                  Lessons, the dock folds smoothly to the side as an icon and opens vertically when
                  tapped.
                </Text>
              </View>

              <StudyStatsCard palette={palette} refreshKey={view} />

              <View style={[styles.edgeBand, { borderBottomColor: palette.border }]}>
                <Text style={[styles.sectionTitle, { color: palette.text }]}>JLPT Level</Text>
                <View style={styles.levelRow}>
                  {LEVELS.map((item) => {
                    const selected = prefs.level === item.id;
                    return (
                      <Pressable
                        key={item.id}
                        onPress={() => savePrefs({ ...prefs, level: item.id })}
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
                          {item.id}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <View style={[styles.edgeNote, { backgroundColor: palette.cardMuted }]}>
                  <Text style={[styles.levelSummaryStatus, { color: palette.accent }]}>
                    {prefs.level} · {activeLevelObj.status}
                  </Text>
                  <Text style={[styles.cardMutedText, { color: palette.subtext }]}>
                    {activeLevelObj.desc}
                  </Text>
                </View>
              </View>

              <View style={[styles.edgeBand, { borderBottomColor: palette.border }]}>
                <View style={styles.quizHeaderRow}>
                  <Text style={[styles.sectionTitle, { color: palette.text }]}>
                    Lesson Vocab Quiz (Lesson {selectedVocabLesson} Only)
                  </Text>
                  <Text style={[styles.quizProgressBadge, { color: palette.accent }]}>
                    Q{questionIndex + 1}/{vocabQuestions.length} · Score {correctCount}
                  </Text>
                </View>

                <Text style={[styles.cardMutedText, { color: palette.subtext }]}>
                  Select a lesson below—every question and answer option comes solely from that
                  lesson&apos;s vocabulary.
                </Text>

                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.lessonSelectorRow}
                >
                  {LESSON_NUMBERS.map((num) => {
                    const active = selectedVocabLesson === num;
                    return (
                      <Pressable
                        key={num}
                        onPress={() => handleSelectVocabLesson(num)}
                        style={[
                          styles.lessonTabChip,
                          {
                            backgroundColor: active ? palette.accent : palette.cardMuted,
                            borderColor: active ? palette.accent : palette.border,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.lessonTabText,
                            { color: active ? palette.accentText : palette.text },
                          ]}
                        >
                          L{num}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>

                {currentQuestion && (
                  <View
                    style={[
                      styles.quizBox,
                      { backgroundColor: palette.cardMuted, borderColor: palette.border },
                    ]}
                  >
                    <Text style={[styles.quizWordText, { color: palette.text }]}>
                      {currentQuestion.promptWord}
                    </Text>
                    <Text style={[styles.quizRomajiText, { color: palette.subtext }]}>
                      {currentQuestion.readingHint} · Lesson {selectedVocabLesson} Vocab Only
                    </Text>

                    <View style={styles.quizOptionsWrap}>
                      {currentQuestion.options.map((opt, idx) => {
                        const isPicked = pickedOption === idx;
                        const isRight = idx === currentQuestion.correctIndex;
                        let bg = palette.bg;
                        let border = palette.border;
                        if (pickedOption !== null) {
                          if (isRight) {
                            bg = '#14532d';
                            border = '#22c55e';
                          } else if (isPicked) {
                            bg = '#7f1d1d';
                            border = '#ef4444';
                          }
                        }

                        return (
                          <Pressable
                            key={`${currentQuestion.id}-${opt}`}
                            onPress={() => handlePickVocabAnswer(idx)}
                            style={[
                              styles.quizOptionBtn,
                              { backgroundColor: bg, borderColor: border },
                            ]}
                          >
                            <Text style={[styles.quizOptionText, { color: palette.text }]}>
                              {opt}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>

                    {pickedOption !== null && (
                      <Pressable
                        onPress={handleNextVocabQuestion}
                        style={[styles.nextQuestionBtn, { backgroundColor: palette.accent }]}
                      >
                        <Text style={[styles.primaryBtnText, { color: palette.accentText }]}>
                          {questionIndex + 1 < vocabQuestions.length
                            ? 'Next Lesson Vocab Question →'
                            : 'New Lesson Vocab Round →'}
                        </Text>
                      </Pressable>
                    )}
                  </View>
                )}
              </View>

              <View style={[styles.edgeBand, { borderBottomColor: palette.border }]}>
                <Text style={[styles.sectionTitle, { color: palette.text }]}>
                  Full Study Suite
                </Text>
                <Text style={[styles.cardMutedText, { color: palette.subtext }]}>
                  Open your full Kana, Vocab, Pronunciation, Floating Translate Button, Kanji,
                  Grammar, Quiz & AI Sensei reader.
                </Text>

                <Pressable
                  onPress={() => {
                    wakeChrome();
                    toggleStudyDeckExpanded(false);
                    setView('study');
                  }}
                  style={[styles.fullWidthBtn, { backgroundColor: palette.accent }]}
                >
                  <Text style={[styles.primaryBtnText, { color: palette.accentText }]}>
                    Enter {prefs.level} {APP_META.japaneseName} ({APP_META.versionLabel}) →
                  </Text>
                </Pressable>
              </View>

              <View style={styles.edgeBand}>
                <Text style={[styles.sectionTitle, { color: palette.text }]}>Theme Mode</Text>
                <View style={styles.themeRow}>
                  {(
                    [
                      { id: 'paper', label: 'Warm Paper' },
                      { id: 'indigo', label: 'Indigo Mist' },
                      { id: 'dark', label: 'Slate Night' },
                    ] as { id: ThemeMode; label: string }[]
                  ).map((t) => {
                    const active = prefs.theme === t.id;
                    return (
                      <Pressable
                        key={t.id}
                        onPress={() => savePrefs({ ...prefs, theme: t.id })}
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
                          {t.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            </>
          ) : (
            <>
              <View style={[styles.edgeBand, { borderBottomColor: palette.border }]}>
                <Text style={[styles.pageTitle, { color: palette.text }]}>
                  Settings & OTA · {APP_META.japaneseName} {APP_META.versionLabel}
                </Text>
                <Text style={[styles.pageSubtitle, { color: palette.subtext }]}>
                  Appearance, startup view, and over-the-air updates for {APP_META.japaneseName}.
                </Text>
              </View>

              <View style={[styles.edgeBand, { borderBottomColor: palette.border }]}>
                <Text style={[styles.sectionTitle, { color: palette.text }]}>
                  Appearance Theme
                </Text>
                <View style={styles.themeRow}>
                  {(
                    [
                      { id: 'paper', label: 'Warm Paper' },
                      { id: 'indigo', label: 'Indigo Mist' },
                      { id: 'dark', label: 'Slate Night' },
                    ] as { id: ThemeMode; label: string }[]
                  ).map((t) => {
                    const active = prefs.theme === t.id;
                    return (
                      <Pressable
                        key={t.id}
                        onPress={() => savePrefs({ ...prefs, theme: t.id })}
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
                          {t.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <View style={[styles.switchRow, { borderTopColor: palette.border }]}>
                  <View style={styles.switchLabelWrap}>
                    <Text style={[styles.switchTitle, { color: palette.text }]}>
                      Start on Home Hub
                    </Text>
                    <Text style={[styles.cardMutedText, { color: palette.subtext }]}>
                      Turn off to launch directly into lessons
                    </Text>
                  </View>
                  <Switch
                    value={prefs.defaultStartOnHome}
                    onValueChange={(val) => savePrefs({ ...prefs, defaultStartOnHome: val })}
                  />
                </View>

                <View style={[styles.switchRow, { borderTopColor: palette.border }]}>
                  <View style={styles.switchLabelWrap}>
                    <Text style={[styles.switchTitle, { color: palette.text }]}>
                      Personal: Unlock All Chapters
                    </Text>
                    <Text style={[styles.cardMutedText, { color: palette.subtext }]}>
                      Saved only on this device for your personal testing
                    </Text>
                  </View>
                  <Switch
                    value={prefs.unlockAllChapters}
                    onValueChange={(val) => savePrefs({ ...prefs, unlockAllChapters: val })}
                  />
                </View>
              </View>

              <View style={styles.edgeBand}>
                <Text style={[styles.sectionTitle, { color: palette.text }]}>
                  Over-the-Air (OTA) Updates
                </Text>
                <Text style={[styles.cardMutedText, { color: palette.subtext }]}>
                  Enabled: {String(Updates.isEnabled)} · Runtime:{' '}
                  {Updates.runtimeVersion ?? '1.0.0'}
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
                      Build Info
                    </Text>
                  </Pressable>
                </View>
              </View>
            </>
          )}
        </ScrollView>
      )}

      {!hideAllOverlay && (
        <Animated.View
          style={[
            styles.floatingLiquidPill,
            isInStudy && styles.studyRightEdgeAnchor,
            isInStudy && deckExpandedInStudy && styles.studyDeckVertical,
            isFoldedIcon && styles.foldedFolderPill,
            {
              bottom: deckBottom,
              opacity: deckOpacity,
              transform: [{ scale: isInStudy ? deckScale : 1 }],
              backgroundColor: palette.glassBg,
              borderColor: palette.glassBorder,
            },
          ]}
        >
          {isFoldedIcon ? (
            <Pressable
              onPress={() => {
                wakeChrome();
                toggleStudyDeckExpanded(true);
              }}
              style={[styles.folderIconButton, { backgroundColor: palette.glassPill }]}
            >
              <View style={styles.miniFolderGrid}>
                <View style={[styles.miniDot, { backgroundColor: palette.accent }]} />
                <View style={[styles.miniDot, { backgroundColor: palette.text }]} />
                <View style={[styles.miniDot, { backgroundColor: palette.text }]} />
                <View style={[styles.miniDot, { backgroundColor: palette.accent }]} />
              </View>
              <Text style={[styles.folderIconLabel, { color: palette.text }]}>{prefs.level}</Text>
            </Pressable>
          ) : (
            <>
              {(
                [
                  { key: 'home', label: 'Home', studyGlyph: '⌂' },
                  { key: 'study', label: `${prefs.level}`, studyGlyph: null },
                  { key: 'settings', label: 'Settings', studyGlyph: '⚙' },
                ] as { key: ShellView; label: string; studyGlyph: string | null }[]
              ).map((tab) => {
                const focused = view === tab.key;
                const showStudyIcon = isInStudy && tab.studyGlyph !== null;
                const activeColor = focused ? palette.accent : palette.subtext;

                return (
                  <Pressable
                    key={tab.key}
                    onPress={() => {
                      wakeChrome();
                      if (tab.key === 'study') {
                        toggleStudyDeckExpanded(false);
                      }
                      setView(tab.key);
                    }}
                    style={[
                      styles.glassPillBtn,
                      isInStudy && styles.verticalPillBtn,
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
                        showStudyIcon && styles.studyIconGlyph,
                        { color: activeColor },
                        focused && styles.navLabelActive,
                      ]}
                    >
                      {showStudyIcon ? tab.studyGlyph : tab.label}
                    </Text>
                  </Pressable>
                );
              })}

              {isInStudy && (
                <Pressable
                  onPress={() => toggleStudyDeckExpanded(false)}
                  style={[styles.foldBackButton, { borderColor: palette.border }]}
                >
                  <Text style={[styles.foldBackText, { color: palette.subtext }]}>Fold</Text>
                </Pressable>
              )}
            </>
          )}
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fullScreenRoot: {
    flex: 1,
    width: '100%',
  },
  safariTopOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 25,
    borderBottomWidth: 1,
  },
  safariTopInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 56,
    paddingBottom: 10,
    gap: 8,
  },
  topRightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  minimalWakePill: {
    position: 'absolute',
    top: 58,
    alignSelf: 'center',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    zIndex: 30,
  },
  minimalWakeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  pillBadge: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
  },
  pillBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  headerButton: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 12,
    borderWidth: 1,
  },
  headerButtonText: {
    fontSize: 12,
    fontWeight: '700',
  },
  fullBleedStudy: {
    flex: 1,
    width: '100%',
  },
  fullBleedScroll: {
    flex: 1,
    width: '100%',
  },
  fullBleedContent: {
    paddingTop: 104,
    paddingBottom: 120,
  },
  edgeBand: {
    width: '100%',
    paddingHorizontal: 18,
    paddingVertical: 18,
    borderBottomWidth: 1,
    gap: 12,
  },
  heroTitle: {
    fontSize: 32,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  versionTag: {
    fontSize: 18,
    fontWeight: '700',
  },
  pageTitle: {
    fontSize: 26,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  pageSubtitle: {
    fontSize: 14,
    lineHeight: 21,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  cardMutedText: {
    fontSize: 13,
    lineHeight: 19,
  },
  levelRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  levelChip: {
    paddingHorizontal: 15,
    paddingVertical: 9,
    borderRadius: 12,
    borderWidth: 1,
  },
  levelChipText: {
    fontSize: 13,
    fontWeight: '800',
  },
  edgeNote: {
    borderRadius: 12,
    padding: 12,
    gap: 4,
  },
  levelSummaryStatus: {
    fontSize: 12,
    fontWeight: '800',
  },
  quizHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    flexWrap: 'wrap',
  },
  quizProgressBadge: {
    fontSize: 12,
    fontWeight: '800',
  },
  lessonSelectorRow: {
    gap: 8,
    paddingVertical: 2,
  },
  lessonTabChip: {
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  lessonTabText: {
    fontSize: 12,
    fontWeight: '800',
  },
  quizBox: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  quizWordText: {
    fontSize: 22,
    fontWeight: '800',
  },
  quizRomajiText: {
    fontSize: 12,
    fontWeight: '600',
  },
  quizOptionsWrap: {
    gap: 8,
    marginTop: 4,
  },
  quizOptionBtn: {
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
  },
  quizOptionText: {
    fontSize: 13,
    fontWeight: '700',
  },
  nextQuestionBtn: {
    marginTop: 4,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  fullWidthBtn: {
    width: '100%',
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 14,
    alignItems: 'center',
  },
  themeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  themeChip: {
    paddingHorizontal: 13,
    paddingVertical: 9,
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
    paddingVertical: 13,
    paddingHorizontal: 16,
    borderRadius: 14,
    alignItems: 'center',
  },
  primaryBtnText: {
    fontSize: 14,
    fontWeight: '800',
  },
  secondaryBtn: {
    paddingVertical: 13,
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
    borderTopWidth: 1,
    paddingTop: 12,
    marginTop: 4,
  },
  switchLabelWrap: {
    flex: 1,
    gap: 2,
  },
  switchTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  floatingLiquidPill: {
    position: 'absolute',
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 5,
    gap: 4,
    zIndex: 35,
    shadowColor: '#020617',
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.42,
    shadowRadius: 24,
    elevation: 12,
  },
  studyRightEdgeAnchor: {
    right: 12,
    alignSelf: 'auto',
  },
  studyDeckVertical: {
    flexDirection: 'column',
    borderRadius: 24,
    paddingHorizontal: 6,
    paddingVertical: 8,
    gap: 6,
  },
  foldedFolderPill: {
    paddingHorizontal: 5,
    paddingVertical: 5,
  },
  folderIconButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 999,
  },
  miniFolderGrid: {
    width: 14,
    height: 14,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 2,
    justifyContent: 'center',
    alignContent: 'center',
  },
  miniDot: {
    width: 4.5,
    height: 4.5,
    borderRadius: 1.5,
  },
  folderIconLabel: {
    fontSize: 11,
    fontWeight: '800',
  },
  glassPillBtn: {
    paddingHorizontal: 15,
    paddingVertical: 8,
    borderRadius: 999,
    alignItems: 'center',
  },
  verticalPillBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    minWidth: 44,
  },
  studyIconGlyph: {
    fontSize: 15,
    lineHeight: 18,
  },
  foldBackButton: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  foldBackText: {
    fontSize: 11,
    fontWeight: '700',
  },
  navLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  navLabelActive: {
    fontWeight: '800',
  },
});