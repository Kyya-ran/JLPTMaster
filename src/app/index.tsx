import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Updates from 'expo-updates';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  JLPTLevel,
  LESSONS_BY_LEVEL,
  LessonItem,
  QuizQuestion,
} from '../data/jlptCurriculum';

type ActiveTab = 'home' | 'lessons' | 'tutor' | 'settings';
type ThemeMode = 'paper' | 'indigo' | 'dark';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  mode: 'gemini' | 'offline';
}

interface UserPrefs {
  level: JLPTLevel;
  theme: ThemeMode;
  showFurigana: boolean;
  shuffleQuiz: boolean;
  completedIds: Record<string, boolean>;
}

interface ShuffledQuestion {
  prompt: string;
  options: { label: string; isCorrect: boolean }[];
}

const PREFS_STORAGE_KEY = '@jlptmaster/prefs_v3';

const DEFAULT_PREFS: UserPrefs = {
  level: 'N5',
  theme: 'dark',
  showFurigana: true,
  shuffleQuiz: true,
  completedIds: {},
};

const LEVELS: JLPTLevel[] = ['N5', 'N4', 'N3', 'N2', 'N1'];

const GEMINI_MODELS = [
  'gemini-3.8-flash',
  'gemini-3-flash-preview',
  'gemini-2.5-flash',
];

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
      onlineBg: 'rgba(16, 185, 129, 0.2)',
      onlineText: '#6EE7B7',
      offlineBg: 'rgba(245, 158, 11, 0.2)',
      offlineText: '#FCD34D',
      glassBg: 'rgba(15, 26, 44, 0.86)',
      glassPill: 'rgba(56, 189, 248, 0.2)',
      glassBorder: 'rgba(186, 230, 253, 0.3)',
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
      onlineBg: 'rgba(16, 185, 129, 0.16)',
      onlineText: '#065F46',
      offlineBg: 'rgba(245, 158, 11, 0.18)',
      offlineText: '#92400E',
      glassBg: 'rgba(255, 255, 255, 0.86)',
      glassPill: 'rgba(79, 70, 229, 0.16)',
      glassBorder: 'rgba(199, 210, 254, 0.9)',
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
    onlineBg: 'rgba(22, 163, 74, 0.14)',
    onlineText: '#166534',
    offlineBg: 'rgba(234, 88, 12, 0.14)',
    offlineText: '#9A3412',
    glassBg: 'rgba(255, 255, 255, 0.88)',
    glassPill: 'rgba(37, 99, 235, 0.14)',
    glassBorder: 'rgba(226, 232, 240, 0.95)',
  };
}

function buildQuizDeck(questions: QuizQuestion[], shouldShuffle: boolean): ShuffledQuestion[] {
  const mapped = questions.map((q) => {
    const opts = q.options.map((label, idx) => ({
      label,
      isCorrect: idx === q.answerIndex,
    }));
    if (shouldShuffle) {
      for (let i = opts.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = opts[i];
        opts[i] = opts[j];
        opts[j] = tmp;
      }
    }
    return { prompt: q.prompt, options: opts };
  });

  if (shouldShuffle) {
    for (let i = mapped.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = mapped[i];
      mapped[i] = mapped[j];
      mapped[j] = tmp;
    }
  }
  return mapped;
}

function buildOfflineTutorAnswer(query: string, level: JLPTLevel): string {
  const q = query.trim().toLowerCase();
  const allLessons = Object.values(LESSONS_BY_LEVEL).flat();

  for (const lesson of allLessons) {
    for (const v of lesson.vocab) {
      if (
        q.includes(v.jp.toLowerCase()) ||
        q.includes(v.reading.toLowerCase()) ||
        q.includes(v.romaji.toLowerCase()) ||
        q === v.en.toLowerCase()
      ) {
        return `[Offline Sensei · ${lesson.title}]\n\n• Word: ${v.jp} (${v.reading} / ${v.romaji})\n• Meaning: ${v.en}\n\nTip: Practice putting ${v.jp} into a polite 〜です or 〜ます sentence!`;
      }
    }
    for (const g of lesson.grammar) {
      if (q.includes(g.pattern.toLowerCase()) || q.includes(g.meaning.toLowerCase())) {
        return `[Offline Sensei · Grammar]\n\n• Pattern: ${g.pattern}\n• Meaning: ${g.meaning}\n• How it works: ${g.explanation}\n• Example: ${g.exampleJp} (${g.exampleReading}) — "${g.exampleEn}"`;
      }
    }
  }

  const currentPack = LESSONS_BY_LEVEL[level][0];
  const sampleWords = currentPack.vocab
    .slice(0, 4)
    .map((w) => `${w.jp} (${w.reading}) = ${w.en}`)
    .join('\n• ');

  return `[Offline Local Sensei · ${level}]\nYou appear to be offline (or Gemini API key is not reachable right now), so I searched your built-in curriculum!\n\nTry asking me any Japanese word or grammar point from your lessons, or review these ${level} essentials:\n• ${sampleWords}`;
}

async function askGeminiSensei(
  prompt: string,
  level: JLPTLevel,
  showFurigana: boolean
): Promise<{ text: string; mode: 'gemini' | 'offline' }> {
  const apiKey = process.env.EXPO_PUBLIC_GEMINI_API_KEY;
  if (!apiKey) {
    return {
      text: buildOfflineTutorAnswer(prompt, level),
      mode: 'offline',
    };
  }

  const systemInstruction = `You are Sensei, a concise, encouraging JLPT ${level} Japanese tutor inside the JLPTMaster mobile app. Explain grammar, vocabulary, kanji nuances, and example sentences clearly for a ${level} learner. ${
    showFurigana
      ? 'Always include hiragana readings in parentheses after kanji.'
      : 'Use natural kanji appropriate for the level.'
  }`;

  for (const model of GEMINI_MODELS) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemInstruction }] },
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            generationConfig: { temperature: 0.5, maxOutputTokens: 600 },
          }),
        }
      );

      if (!res.ok) continue;
      const data = await res.json();
      const reply = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (typeof reply === 'string' && reply.trim().length > 0) {
        return { text: reply.trim(), mode: 'gemini' };
      }
    } catch {
      // Try next fallback model or offline pack
    }
  }

  return {
    text: buildOfflineTutorAnswer(prompt, level),
    mode: 'offline',
  };
}

export default function JLPTMasterApp() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('home');
  const [prefs, setPrefs] = useState<UserPrefs>(DEFAULT_PREFS);
  const [isOnline, setIsOnline] = useState<boolean>(true);

  const [selectedLesson, setSelectedLesson] = useState<LessonItem | null>(null);
  const [lessonSection, setLessonSection] = useState<'vocab' | 'grammar' | 'kanji' | 'quiz'>('vocab');
  const [vocabSearch, setVocabSearch] = useState('');
  const [quizDeck, setQuizDeck] = useState<ShuffledQuestion[]>([]);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, number>>({});

  const [tutorInput, setTutorInput] = useState('');
  const [tutorBusy, setTutorBusy] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      mode: 'gemini',
      text: 'こんにちは！ I am your JLPTMaster AI Sensei. Ask me about any vocabulary word, particle (は vs が, に vs で), kanji reading, or practice sentence! If you go offline, I automatically switch to your local curriculum dictionary.',
    },
  ]);

  const [checkingOta, setCheckingOta] = useState(false);
  const [otaStatus, setOtaStatus] = useState<string>('Manual OTA control active (no forced offline mode)');

  const checkConnectivity = useCallback(async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    try {
      const resp = await fetch('https://clients3.google.com/generate_204', {
        method: 'HEAD',
        signal: controller.signal,
      });
      setIsOnline(resp.ok || resp.status === 204);
    } catch {
      setIsOnline(false);
    } finally {
      clearTimeout(timer);
    }
  }, []);

  useEffect(() => {
    checkConnectivity();
    const interval = setInterval(checkConnectivity, 20000);
    return () => clearInterval(interval);
  }, [checkConnectivity]);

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
      if (index === 0 || item.unlockedByDefault) return { ...item, unlocked: true };
      const prevKey = `${prefs.level}-${base[index - 1].id}`;
      const unlockedByPrev = Boolean(prefs.completedIds[prevKey]);
      return { ...item, unlocked: unlockedByPrev };
    });
  }, [prefs.level, prefs.completedIds]);

  const totalVocabCount = useMemo(
    () => lessons.reduce((acc, item) => acc + item.vocab.length, 0),
    [lessons]
  );

  const openLesson = (lesson: LessonItem & { unlocked?: boolean }) => {
    if (!lesson.unlocked) {
      Alert.alert(
        'Lesson Locked',
        'Score 75% or higher on the previous lesson quiz to unlock this lesson.'
      );
      return;
    }
    setSelectedLesson(lesson);
    setLessonSection('vocab');
    setVocabSearch('');
    setQuizDeck(buildQuizDeck(lesson.quiz, prefs.shuffleQuiz));
    setSelectedAnswers({});
  };

  const filteredVocab = useMemo(() => {
    if (!selectedLesson) return [];
    const q = vocabSearch.trim().toLowerCase();
    if (!q) return selectedLesson.vocab;
    return selectedLesson.vocab.filter(
      (v) =>
        v.jp.toLowerCase().includes(q) ||
        v.reading.toLowerCase().includes(q) ||
        v.romaji.toLowerCase().includes(q) ||
        v.en.toLowerCase().includes(q)
    );
  }, [selectedLesson, vocabSearch]);

  const handleSubmitQuiz = (lesson: LessonItem) => {
    if (quizDeck.length === 0) {
      const nextCompleted = {
        ...prefs.completedIds,
        [`${prefs.level}-${lesson.id}`]: true,
      };
      savePrefs({ ...prefs, completedIds: nextCompleted });
      Alert.alert('Completed', 'Lesson marked complete!');
      return;
    }

    let correct = 0;
    quizDeck.forEach((q, idx) => {
      const picked = selectedAnswers[idx];
      if (picked !== undefined && q.options[picked]?.isCorrect) {
        correct += 1;
      }
    });

    const pct = Math.round((correct / quizDeck.length) * 100);
    if (pct >= 75) {
      const nextCompleted = {
        ...prefs.completedIds,
        [`${prefs.level}-${lesson.id}`]: true,
      };
      savePrefs({ ...prefs, completedIds: nextCompleted });
      Alert.alert(
        `Passed! (${pct}%)`,
        `You got ${correct}/${quizDeck.length} right. The next lesson is now unlocked!`
      );
    } else {
      Alert.alert(
        `Keep Practicing (${pct}%)`,
        `You got ${correct}/${quizDeck.length}. Reach 75%+ to unlock the next lesson. Reshuffling choices for another try!`
      );
      setQuizDeck(buildQuizDeck(lesson.quiz, prefs.shuffleQuiz));
      setSelectedAnswers({});
    }
  };

  const handleSendTutor = async (presetPrompt?: string) => {
    const textToSend = (presetPrompt ?? tutorInput).trim();
    if (!textToSend || tutorBusy) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: textToSend,
      mode: isOnline ? 'gemini' : 'offline',
    };
    setMessages((prev) => [...prev, userMsg]);
    if (!presetPrompt) setTutorInput('');
    setTutorBusy(true);

    try {
      await checkConnectivity();
      const reply = await askGeminiSensei(textToSend, prefs.level, prefs.showFurigana);
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: reply.text,
          mode: reply.mode,
        },
      ]);
    } finally {
      setTutorBusy(false);
    }
  };

  const handleCheckOta = async () => {
    if (__DEV__) {
      const msg = 'Dev mode active (__DEV__). OTA updates apply in standalone .ipa builds.';
      setOtaStatus(msg);
      Alert.alert('Dev Mode', msg);
      return;
    }
    if (!Updates.isEnabled) {
      const msg = 'expo-updates is disabled in this binary. Sideload an enabled .ipa build.';
      setOtaStatus(msg);
      Alert.alert('OTA Disabled', msg);
      return;
    }

    try {
      setCheckingOta(true);
      setOtaStatus('Checking Expo production channel for new bundle...');
      const check = await Updates.checkForUpdateAsync();
      if (!check.isAvailable) {
        const msg = `Up to date (runtime ${Updates.runtimeVersion ?? '1.0.0'} · channel ${
          Updates.channel ?? 'production'
        })`;
        setOtaStatus(msg);
        Alert.alert('Up to Date', msg);
        return;
      }

      setOtaStatus('Downloading new OTA bundle...');
      await Updates.fetchUpdateAsync();
      Alert.alert('Update Ready', 'Reloading JLPTMaster with the latest curriculum and UI...');
      await Updates.reloadAsync();
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setOtaStatus(`OTA check error: ${message}`);
      Alert.alert('OTA Error', message);
    } finally {
      setCheckingOta(false);
    }
  };

  const hasApiKey = Boolean(process.env.EXPO_PUBLIC_GEMINI_API_KEY);

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: palette.bg }]}>
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {/* Top Header with LIVE Network & AI Status */}
        <View style={styles.topBar}>
          <Pressable
            onPress={checkConnectivity}
            style={[
              styles.pillBadge,
              { backgroundColor: isOnline ? palette.onlineBg : palette.offlineBg },
            ]}
          >
            <Text
              style={[
                styles.pillBadgeText,
                { color: isOnline ? palette.onlineText : palette.offlineText },
              ]}
            >
              {isOnline
                ? `JLPT ${prefs.level} · ONLINE${hasApiKey ? ' · AI LIVE' : ''}`
                : `JLPT ${prefs.level} · OFFLINE PACK`}
            </Text>
          </Pressable>

          <Pressable
            onPress={() => {
              setSelectedLesson(null);
              setActiveTab(activeTab === 'tutor' ? 'home' : 'tutor');
            }}
            style={[
              styles.headerButton,
              {
                backgroundColor: activeTab === 'tutor' ? palette.accent : palette.card,
                borderColor: palette.border,
              },
            ]}
          >
            <Text
              style={[
                styles.headerButtonText,
                { color: activeTab === 'tutor' ? palette.accentText : palette.text },
              ]}
            >
              {activeTab === 'tutor' ? 'Close Tutor' : '✨ AI Sensei'}
            </Text>
          </Pressable>
        </View>

        {/* Main Content Area */}
        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {selectedLesson ? (
            <>
              <View style={styles.lessonTopRow}>
                <Pressable
                  onPress={() => setSelectedLesson(null)}
                  style={[
                    styles.backBtn,
                    { backgroundColor: palette.card, borderColor: palette.border },
                  ]}
                >
                  <Text style={[styles.backBtnText, { color: palette.text }]}>
                    ← {prefs.level} Curriculum
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => {
                    const topic = selectedLesson.title;
                    setSelectedLesson(null);
                    setActiveTab('tutor');
                    handleSendTutor(
                      `Give me a quick study summary and 2 practice quiz questions for ${topic} (${prefs.level}).`
                    );
                  }}
                  style={[styles.askTutorChip, { backgroundColor: palette.glassPill, borderColor: palette.accent }]}
                >
                  <Text style={[styles.askTutorChipText, { color: palette.accent }]}>
                    Ask AI Sensei
                  </Text>
                </Pressable>
              </View>

              <Text style={[styles.pageTitle, { color: palette.text }]}>{selectedLesson.title}</Text>
              <Text style={[styles.pageSubtitle, { color: palette.subtext }]}>
                {selectedLesson.vocab.length} Words · {selectedLesson.grammar.length} Grammar ·{' '}
                {selectedLesson.kanji.length} Kanji · {selectedLesson.quiz.length} Quiz Items
              </Text>

              {/* Section Tabs */}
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

              {lessonSection === 'vocab' && (
                <>
                  <TextInput
                    value={vocabSearch}
                    onChangeText={setVocabSearch}
                    placeholder={`Search all ${selectedLesson.vocab.length} words (JP, kana, English)...`}
                    placeholderTextColor={palette.subtext}
                    style={[
                      styles.searchInput,
                      {
                        backgroundColor: palette.card,
                        borderColor: palette.border,
                        color: palette.text,
                      },
                    ]}
                  />
                  {filteredVocab.map((word, idx) => (
                    <View
                      key={`${word.jp}-${idx}`}
                      style={[
                        styles.vocabCard,
                        { backgroundColor: palette.card, borderColor: palette.border },
                      ]}
                    >
                      <View style={styles.vocabHeader}>
                        <Text style={[styles.jpLarge, { color: palette.text }]}>{word.jp}</Text>
                        <Text style={[styles.indexBadge, { color: palette.subtext }]}>
                          #{idx + 1}
                        </Text>
                      </View>
                      {prefs.showFurigana && (
                        <Text style={[styles.readingText, { color: palette.accent }]}>
                          {word.reading} · {word.romaji}
                        </Text>
                      )}
                      <Text style={[styles.meaningText, { color: palette.text }]}>{word.en}</Text>
                    </View>
                  ))}
                </>
              )}

              {lessonSection === 'grammar' &&
                selectedLesson.grammar.map((g, idx) => (
                  <View
                    key={`${g.pattern}-${idx}`}
                    style={[
                      styles.card,
                      { backgroundColor: palette.card, borderColor: palette.border },
                    ]}
                  >
                    <Text style={[styles.sectionTitle, { color: palette.accent }]}>
                      {idx + 1}. {g.pattern}
                    </Text>
                    <Text style={[styles.meaningText, { color: palette.text }]}>{g.meaning}</Text>
                    <Text style={[styles.cardMutedText, { color: palette.subtext }]}>
                      {g.explanation}
                    </Text>
                    <View
                      style={[
                        styles.exampleBox,
                        { backgroundColor: palette.cardMuted, borderColor: palette.border },
                      ]}
                    >
                      <Text style={[styles.jpMedium, { color: palette.text }]}>{g.exampleJp}</Text>
                      {prefs.showFurigana && (
                        <Text style={[styles.readingText, { color: palette.accent }]}>
                          {g.exampleReading}
                        </Text>
                      )}
                      <Text style={[styles.cardMutedText, { color: palette.subtext }]}>
                        {g.exampleEn}
                      </Text>
                    </View>
                  </View>
                ))}

              {lessonSection === 'kanji' &&
                selectedLesson.kanji.map((k, idx) => (
                  <View
                    key={`${k.char}-${idx}`}
                    style={[
                      styles.kanjiCard,
                      { backgroundColor: palette.card, borderColor: palette.border },
                    ]}
                  >
                    <View style={[styles.kanjiTile, { backgroundColor: palette.cardMuted }]}>
                      <Text style={[styles.kanjiChar, { color: palette.text }]}>{k.char}</Text>
                    </View>
                    <View style={{ flex: 1, gap: 3 }}>
                      <Text style={[styles.sectionTitle, { color: palette.text }]}>
                        {k.meaning}
                      </Text>
                      {prefs.showFurigana && (
                        <Text style={[styles.readingText, { color: palette.accent }]}>
                          音: {k.onyomi} · 訓: {k.kunyomi}
                        </Text>
                      )}
                      <Text style={[styles.cardMutedText, { color: palette.subtext }]}>
                        Words: {k.examples}
                      </Text>
                    </View>
                  </View>
                ))}

              {lessonSection === 'quiz' && (
                <View style={{ gap: 12 }}>
                  {quizDeck.map((q, qIdx) => (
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
                              {opt.label}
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
                      Submit Quiz (75%+ Unlocks Next Lesson)
                    </Text>
                  </Pressable>
                </View>
              )}
            </>
          ) : activeTab === 'home' ? (
            <>
              <Text style={[styles.pageTitle, { color: palette.text }]}>JLPTMaster</Text>
              <Text style={[styles.pageSubtitle, { color: palette.subtext }]}>
                {prefs.level} Track · {lessons.length} Lessons · {totalVocabCount} Bundled Words + AI Sensei
              </Text>

              {/* Level Selector */}
              <View
                style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border }]}
              >
                <Text style={[styles.sectionTitle, { color: palette.text }]}>Select JLPT Track</Text>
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

              {/* Quick Hub Actions */}
              <View
                style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border }]}
              >
                <Text style={[styles.sectionTitle, { color: palette.text }]}>Study & AI Hub</Text>
                <View style={styles.actionRow}>
                  <Pressable
                    onPress={() => setActiveTab('lessons')}
                    style={[styles.primaryBtn, { backgroundColor: palette.accent }]}
                  >
                    <Text style={[styles.primaryBtnText, { color: palette.accentText }]}>
                      Study {prefs.level} ({totalVocabCount} Words)
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={() => setActiveTab('tutor')}
                    style={[
                      styles.secondaryBtn,
                      { backgroundColor: palette.cardMuted, borderColor: palette.border },
                    ]}
                  >
                    <Text style={[styles.secondaryBtnText, { color: palette.text }]}>
                      Open AI Sensei
                    </Text>
                  </Pressable>
                </View>
              </View>

              <Text style={[styles.sectionHeading, { color: palette.text }]}>
                Continue {prefs.level} Lessons
              </Text>
              {lessons.map((lesson) => (
                <Pressable
                  key={lesson.id}
                  onPress={() => openLesson(lesson)}
                  style={[
                    styles.lessonCard,
                    {
                      backgroundColor: palette.card,
                      borderColor: palette.border,
                      opacity: lesson.unlocked ? 1 : 0.72,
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
                    <Text style={[styles.lessonMeta, { color: palette.accent }]}>
                      {lesson.vocab.length} Words · {lesson.grammar.length} Grammar ·{' '}
                      {lesson.kanji.length} Kanji
                    </Text>
                  </View>
                </Pressable>
              ))}
            </>
          ) : activeTab === 'lessons' ? (
            <>
              <Text style={[styles.pageTitle, { color: palette.text }]}>
                {prefs.level} Full Curriculum
              </Text>
              <Text style={[styles.pageSubtitle, { color: palette.subtext }]}>
                All {totalVocabCount} vocabulary items, grammar notes, kanji cards, and unlock quizzes.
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
                      opacity: lesson.unlocked ? 1 : 0.72,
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
                    <Text style={[styles.lessonMeta, { color: palette.accent }]}>
                      {lesson.vocab.length} Words · {lesson.grammar.length} Grammar ·{' '}
                      {lesson.kanji.length} Kanji
                    </Text>
                  </View>
                </Pressable>
              ))}
            </>
          ) : activeTab === 'tutor' ? (
            <>
              <Text style={[styles.pageTitle, { color: palette.text }]}>AI Sensei Tutor</Text>
              <Text style={[styles.pageSubtitle, { color: palette.subtext }]}>
                {isOnline && hasApiKey
                  ? `Connected to Gemini AI for ${prefs.level} tutoring`
                  : `Offline Local Dictionary Tutor active (${prefs.level} bundle)`}
              </Text>

              {/* Prompt Starters */}
              <View style={styles.levelRow}>
                {[
                  `Explain は vs が for ${prefs.level}`,
                  `Quiz me on 3 ${prefs.level} words`,
                  `Difference between に and で`,
                ].map((chip) => (
                  <Pressable
                    key={chip}
                    onPress={() => handleSendTutor(chip)}
                    style={[
                      styles.themeChip,
                      { backgroundColor: palette.cardMuted, borderColor: palette.border },
                    ]}
                  >
                    <Text style={[styles.themeChipText, { color: palette.text }]}>{chip}</Text>
                  </Pressable>
                ))}
              </View>

              {/* Chat Thread */}
              {messages.map((m) => {
                const isUser = m.role === 'user';
                return (
                  <View
                    key={m.id}
                    style={[
                      styles.chatBubble,
                      {
                        alignSelf: isUser ? 'flex-end' : 'flex-start',
                        backgroundColor: isUser ? palette.accent : palette.card,
                        borderColor: isUser ? palette.accent : palette.border,
                      },
                    ]}
                  >
                    {!isUser && (
                      <Text style={[styles.chatMeta, { color: palette.accent }]}>
                        {m.mode === 'gemini' ? '✨ Gemini Sensei' : '📚 Offline Local Sensei'}
                      </Text>
                    )}
                    <Text
                      style={[
                        styles.chatText,
                        { color: isUser ? palette.accentText : palette.text },
                      ]}
                    >
                      {m.text}
                    </Text>
                  </View>
                );
              })}

              {tutorBusy && (
                <View style={styles.loadingRow}>
                  <ActivityIndicator color={palette.accent} />
                  <Text style={[styles.cardMutedText, { color: palette.subtext }]}>
                    Sensei is thinking...
                  </Text>
                </View>
              )}

              {/* Input Row */}
              <View
                style={[
                  styles.tutorComposer,
                  { backgroundColor: palette.card, borderColor: palette.border },
                ]}
              >
                <TextInput
                  value={tutorInput}
                  onChangeText={setTutorInput}
                  placeholder="Ask about kanji, grammar, or type Japanese..."
                  placeholderTextColor={palette.subtext}
                  multiline
                  style={[styles.tutorInput, { color: palette.text }]}
                />
                <Pressable
                  onPress={() => handleSendTutor()}
                  disabled={tutorBusy}
                  style={[styles.sendBtn, { backgroundColor: palette.accent }]}
                >
                  <Text style={[styles.sendBtnText, { color: palette.accentText }]}>Send</Text>
                </Pressable>
              </View>
            </>
          ) : (
            <>
              <Text style={[styles.pageTitle, { color: palette.text }]}>Settings & OTA</Text>
              <Text style={[styles.pageSubtitle, { color: palette.subtext }]}>
                Appearance, furigana, quiz shuffling, network check, and manual OTA updates.
              </Text>

              {/* Theme */}
              <View
                style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border }]}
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

              {/* Study Switches */}
              <View
                style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border }]}
              >
                <Text style={[styles.sectionTitle, { color: palette.text }]}>Study Preferences</Text>

                <View style={styles.switchRow}>
                  <View style={styles.switchLabelWrap}>
                    <Text style={[styles.switchTitle, { color: palette.text }]}>Show Furigana</Text>
                    <Text style={[styles.cardMutedText, { color: palette.subtext }]}>
                      Show hiragana readings & romaji on vocab and kanji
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
                      Randomize question and option order on every attempt
                    </Text>
                  </View>
                  <Switch
                    value={prefs.shuffleQuiz}
                    onValueChange={(val) => savePrefs({ ...prefs, shuffleQuiz: val })}
                  />
                </View>
              </View>

              {/* Network + OTA */}
              <View
                style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border }]}
              >
                <Text style={[styles.sectionTitle, { color: palette.text }]}>
                  Network & Over-the-Air Updates
                </Text>
                <Text style={[styles.cardMutedText, { color: palette.subtext }]}>
                  Network: {isOnline ? 'Online' : 'Offline'} · Gemini Key:{' '}
                  {hasApiKey ? 'Configured' : 'Not Bundled'}
                </Text>
                <Text style={[styles.cardMutedText, { color: palette.subtext }]}>
                  Runtime: {Updates.runtimeVersion ?? '1.0.0'} · OTA Enabled:{' '}
                  {String(Updates.isEnabled)} · Channel: {Updates.channel ?? 'production'}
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
                    onPress={checkConnectivity}
                    style={[
                      styles.secondaryBtn,
                      { backgroundColor: palette.cardMuted, borderColor: palette.border },
                    ]}
                  >
                    <Text style={[styles.secondaryBtnText, { color: palette.text }]}>
                      Recheck Online
                    </Text>
                  </Pressable>
                </View>
              </View>
            </>
          )}
        </ScrollView>

        {/* 4-Tab Floating Liquid / Tinted Glass Deck */}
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
              { key: 'lessons', label: 'Lessons' },
              { key: 'tutor', label: 'AI Sensei' },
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
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  container: { flex: 1 },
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
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 12,
    borderWidth: 1,
  },
  headerButtonText: {
    fontSize: 12,
    fontWeight: '700',
  },
  scrollView: { flex: 1 },
  scrollContent: {
    padding: 16,
    paddingBottom: 116,
    gap: 12,
  },
  lessonTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  backBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
  },
  backBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  askTutorChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
  },
  askTutorChipText: {
    fontSize: 12,
    fontWeight: '800',
  },
  pageTitle: {
    fontSize: 27,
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
  vocabCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    gap: 4,
  },
  vocabHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  indexBadge: {
    fontSize: 12,
    fontWeight: '700',
  },
  searchInput: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 14,
  },
  kanjiCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
    gap: 12,
  },
  kanjiTile: {
    width: 60,
    height: 60,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  exampleBox: {
    marginTop: 4,
    padding: 10,
    borderRadius: 12,
    borderWidth: 1,
    gap: 3,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  meaningText: {
    fontSize: 15,
    fontWeight: '600',
  },
  cardMutedText: {
    fontSize: 13,
    lineHeight: 18,
  },
  jpLarge: {
    fontSize: 23,
    fontWeight: '800',
  },
  jpMedium: {
    fontSize: 16,
    fontWeight: '700',
  },
  kanjiChar: {
    fontSize: 30,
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
    paddingHorizontal: 13,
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
    fontWeight: '800',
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
    fontSize: 12,
    fontWeight: '700',
    marginTop: 2,
  },
  chatBubble: {
    maxWidth: '90%',
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
    gap: 4,
  },
  chatMeta: {
    fontSize: 11,
    fontWeight: '800',
  },
  chatText: {
    fontSize: 14,
    lineHeight: 20,
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 4,
  },
  tutorComposer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    borderRadius: 16,
    borderWidth: 1,
    padding: 8,
    gap: 8,
    marginTop: 4,
  },
  tutorInput: {
    flex: 1,
    minHeight: 42,
    maxHeight: 110,
    paddingHorizontal: 8,
    paddingVertical: 8,
    fontSize: 14,
  },
  sendBtn: {
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 12,
  },
  sendBtnText: {
    fontSize: 13,
    fontWeight: '800',
  },
  floatingGlassDeck: {
    position: 'absolute',
    left: 14,
    right: 14,
    bottom: 14,
    flexDirection: 'row',
    borderRadius: 26,
    borderWidth: 1,
    padding: 5,
    gap: 4,
    shadowColor: '#020617',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.3,
    shadowRadius: 18,
    elevation: 8,
  },
  glassNavPill: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 20,
    alignItems: 'center',
  },
  navLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  navLabelActive: {
    fontWeight: '800',
  },
});