import AsyncStorage from '@react-native-async-storage/async-storage';
import { BlurView } from 'expo-blur';
import * as Haptics from 'expo-haptics';
import * as Speech from 'expo-speech';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ActivityIndicator,
  Animated,
  Dimensions,
  Image,
  KeyboardAvoidingView,
  Modal,
  PanResponder,
  Platform,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  type HostInstance,
} from 'react-native';
import { Path, Svg } from 'react-native-svg';

import extraData from '../../data/kana_and_quiz.json';
import lesson01 from '../../data/n5_lesson_01.json';
import lesson02 from '../../data/n5_lesson_02.json';
import lesson03 from '../../data/n5_lesson_03.json';
import lesson04 from '../../data/n5_lesson_04.json';
import lesson05 from '../../data/n5_lesson_05.json';

type TabType = 'kana' | 'vocab' | 'grammar' | 'kanji' | 'practice';
type ChatMsg = { role: 'tutor' | 'user'; jp: string; note?: string };
type QuizItem = {
  id: string;
  question: string;
  options: string[];
  answerIndex: number;
  explanation: string;
};
type HitZone = {
  jp: string;
  bn?: string;
  en?: string;
  x: number;
  y: number;
  w: number;
  h: number;
};

type HoverableJPProps = {
  zoneId: string;
  jp: string;
  bn?: string;
  en?: string;
  children: React.ReactNode;
  style?: React.ComponentProps<typeof View>['style'];
};

type HoverableContextValue = {
  viewRefs: React.MutableRefObject<Map<string, HostInstance>>;
  metaRefs: React.MutableRefObject<
    Map<string, { jp: string; bn?: string; en?: string }>
  >;
  isDraggingLens: boolean;
};

const HoverableContext = createContext<HoverableContextValue | null>(null);

const HoverableJP = ({
  zoneId,
  jp,
  bn,
  en,
  children,
  style,
}: HoverableJPProps) => {
  const hoverContext = useContext(HoverableContext);
  if (!hoverContext) {
    throw new Error('HoverableJP must be rendered inside HoverableContext.');
  }
  const { viewRefs, metaRefs, isDraggingLens } = hoverContext;
  return (
    <View
      ref={(instance) => {
        if (instance) {
          viewRefs.current.set(zoneId, instance);
          metaRefs.current.set(zoneId, { jp, bn, en });
        } else {
          viewRefs.current.delete(zoneId);
          metaRefs.current.delete(zoneId);
        }
      }}
      collapsable={false}
      style={[style, isDraggingLens && styles.hoverHighlightRing]}
    >
      {children}
    </View>
  );
};

const GEMINI_API_KEY = process.env.EXPO_PUBLIC_GEMINI_API_KEY || '';
const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');
const DECK_HORIZONTAL_MARGIN = 16;
const DECK_PADDING = 5;
const DECK_WIDTH = SCREEN_WIDTH - DECK_HORIZONTAL_MARGIN * 2;
const TAB_SLOT_WIDTH = (DECK_WIDTH - DECK_PADDING * 2) / 5;
const QUESTIONS_PER_TRY = 8;
const DRAW_PAD_SIZE = Math.min(SCREEN_WIDTH - 64, 290);

const LESSONS_MAP: Record<number, any> = {
  1: lesson01,
  2: lesson02,
  3: lesson03,
  4: lesson04,
  5: lesson05,
};

const TABS: { key: TabType; icon: string; label: string }[] = [
  { key: 'kana', icon: 'Òüé', label: 'Kana' },
  { key: 'vocab', icon: '­ƒÄ┤', label: 'Vocab' },
  { key: 'grammar', icon: '­ƒôÉ', label: 'Grammar' },
  { key: 'kanji', icon: 'µ╝ó', label: 'Kanji' },
  { key: 'practice', icon: 'Ô£¿', label: 'AI & Quiz' },
];

const N5_ROADMAP = [
  { num: 1, title: 'Introductions, Countries & Identity', sub: '38 Words ÔÇó 6 Grammar ÔÇó 10 Kanji' },
  { num: 2, title: 'Objects, Stationery & Ownership', sub: '34 Words ÔÇó 4 Grammar ÔÇó 12 Kanji' },
  { num: 3, title: 'Places, Buildings & Prices', sub: '20 Words ÔÇó 4 Grammar ÔÇó 6 Kanji' },
  { num: 4, title: 'Time, Hours & Daily Verbs', sub: '17 Words ÔÇó 4 Grammar ÔÇó 6 Kanji' },
  { num: 5, title: 'Going, Coming & Transport', sub: '16 Words ÔÇó 4 Grammar ÔÇó 5 Kanji' },
  ...Array.from({ length: 20 }, (_, i) => ({
    num: i + 6,
    title: `N5 Master Lesson ${i + 6}`,
    sub: 'Unlocks sequentially after passing prior quiz',
  })),
];

function buildShuffledQuiz(pool: QuizItem[], count = QUESTIONS_PER_TRY): QuizItem[] {
  const copy = [...pool];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, Math.min(count, copy.length)).map((q) => {
    const correctText = q.options[q.answerIndex];
    const opts = [...q.options];
    for (let i = opts.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [opts[i], opts[j]] = [opts[j], opts[i]];
    }
    return {
      ...q,
      options: opts,
      answerIndex: opts.indexOf(correctText),
    };
  });
}

const ALL_VOCAB = Object.values(LESSONS_MAP).flatMap((l: any) => l.vocabulary || []);
const ALL_KANJI = Object.values(LESSONS_MAP).flatMap((l: any) => l.kanji || []);

function lookupOfflineBangla(jpText: string): {
  exactBn?: string;
  exactEn?: string;
  matches: { word: string; bn: string; en: string }[];
} {
  const clean = jpText.trim();
  const matches: { word: string; bn: string; en: string }[] = [];
  let exactBn: string | undefined;
  let exactEn: string | undefined;

  for (const v of ALL_VOCAB) {
    const baseWord = v.word.replace('´¢×', '');
    if (clean === v.word || clean === baseWord) {
      exactBn = v.bn;
      exactEn = v.meaning;
    }
    if (clean === v.example?.jp) {
      exactBn = v.example.bn;
      exactEn = v.example.en;
    }
    if (baseWord.length >= 1 && clean.includes(baseWord)) {
      matches.push({ word: v.word, bn: v.bn, en: v.meaning });
    }
  }

  for (const k of ALL_KANJI) {
    if (clean === k.char) {
      exactBn = k.bn;
      exactEn = k.meaning;
    }
    if (clean.includes(k.char)) {
      matches.push({ word: k.char, bn: k.bn, en: k.meaning });
    }
  }

  const seen = new Set<string>();
  const unique = matches.filter((m) => {
    if (seen.has(m.word)) return false;
    seen.add(m.word);
    return true;
  });

  return { exactBn, exactEn, matches: unique };
}

// Interactive Finger-Drawing Kanji Pad Modal
function KanjiDrawingModal({
  kanjiItem,
  onClose,
  onSpeak,
}: {
  kanjiItem: any;
  onClose: () => void;
  onSpeak: (t: string) => void;
}) {
  const [strokes, setStrokes] = useState<string[]>([]);
  const [currentPath, setCurrentPath] = useState<string>('');
  const [showGuide, setShowGuide] = useState<boolean>(true);
  const currentPathRef = useRef<string>('');

  /* eslint-disable react-hooks/refs */
  const drawPanResponder = useMemo(
    () =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (evt) => {
        const { locationX, locationY } = evt.nativeEvent;
        const startD = `M ${locationX.toFixed(0)} ${locationY.toFixed(0)}`;
        currentPathRef.current = startD;
        setCurrentPath(startD);
      },
      onPanResponderMove: (evt) => {
        const { locationX, locationY } = evt.nativeEvent;
        const nextD = `${currentPathRef.current} L ${locationX.toFixed(0)} ${locationY.toFixed(0)}`;
        currentPathRef.current = nextD;
        setCurrentPath(nextD);
      },
      onPanResponderRelease: () => {
        if (currentPathRef.current) {
          Haptics.selectionAsync();
          setStrokes((prev) => [...prev, currentPathRef.current]);
          currentPathRef.current = '';
          setCurrentPath('');
        }
      },
    }),
    []
  );
  /* eslint-enable react-hooks/refs */

  if (!kanjiItem) return null;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.modalBackdrop}>
        <View style={styles.drawModalCard}>
          <View style={styles.banglaCardHeader}>
            <Text style={styles.badge}>
              KANJI PAD ÔÇó {strokes.length} / {kanjiItem.strokes} STROKES
            </Text>
            <TouchableOpacity onPress={onClose}>
              <Text style={styles.closeBtnText}>Ô£ò</Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.drawTitle}>
            {kanjiItem.char} ÔÇö {kanjiItem.meaning} ({kanjiItem.bn})
          </Text>
          <Text style={styles.helperHint}>
            Draw each stroke with your finger inside the grid below
          </Text>

          <View
            style={[styles.drawCanvasBox, { width: DRAW_PAD_SIZE, height: DRAW_PAD_SIZE }]}
            {...drawPanResponder.panHandlers}
          >
            {/* Crosshair guide lines */}
            <View style={styles.crosshairH} pointerEvents="none" />
            <View style={styles.crosshairV} pointerEvents="none" />

            {/* Faint background tracing guide */}
            {showGuide && (
              <Text style={styles.ghostKanjiGuide} pointerEvents="none">
                {kanjiItem.char}
              </Text>
            )}

            <Svg width={DRAW_PAD_SIZE} height={DRAW_PAD_SIZE} style={StyleSheet.absoluteFill}>
              {strokes.map((d, idx) => (
                <Path
                  key={idx}
                  d={d}
                  stroke="#0F172A"
                  strokeWidth={7}
                  fill="none"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              ))}
              {!!currentPath && (
                <Path
                  d={currentPath}
                  stroke="#1A73E8"
                  strokeWidth={7}
                  fill="none"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}
            </Svg>
          </View>

          <View style={styles.drawActionRow}>
            <TouchableOpacity
              style={styles.drawSmallBtn}
              onPress={() => setStrokes((prev) => prev.slice(0, -1))}
            >
              <Text style={styles.drawSmallBtnText}>Ôå® Undo</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.drawSmallBtn}
              onPress={() => {
                setStrokes([]);
                setCurrentPath('');
              }}
            >
              <Text style={styles.drawSmallBtnText}>­ƒùæ Clear</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.drawSmallBtn}
              onPress={() => setShowGuide((g) => !g)}
            >
              <Text style={styles.drawSmallBtnText}>
                {showGuide ? '­ƒæü Hide Guide' : '­ƒæü Guide'}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.drawSmallBtn, styles.primaryBtn]}
              onPress={() => onSpeak(kanjiItem.kunyomi[0] || kanjiItem.onyomi[0])}
            >
              <Text style={styles.primaryText}>­ƒöè Voice</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

export default function JLPTMasterApp() {
  const [unlockedMax, setUnlockedMax] = useState<number>(1);
  const [selectedLesson, setSelectedLesson] = useState<number | null>(null);
  const [activeTab, setActiveTab] = useState<TabType>('vocab');

  const [pillTranslateX] = useState(() => new Animated.Value(1 * TAB_SLOT_WIDTH));

  // Kana & Vocab State
  const [kanaScript, setKanaScript] = useState<'hiragana' | 'katakana'>('hiragana');
  const [index, setIndex] = useState(0);
  const [showFutureKanji, setShowFutureKanji] = useState(false);

  // Finger-Drawing Kanji Modal State
  const [drawingKanji, setDrawingKanji] = useState<any>(null);

  // Shuffled Quiz & AI Tutor State
  const [practiceMode, setPracticeMode] = useState<'quiz' | 'ai'>('quiz');
  const [shuffledQuiz, setShuffledQuiz] = useState<QuizItem[]>([]);
  const [qIndex, setQIndex] = useState(0);
  const [selectedOpt, setSelectedOpt] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [quizDone, setQuizDone] = useState(false);
  const [justUnlockedNext, setJustUnlockedNext] = useState(false);

  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [userInput, setUserInput] = useState('');
  const [loadingAI, setLoadingAI] = useState(false);

  // Floating Bangla Lens ("Óªà") State
  const hitZonesRef = useRef(new Map<string, HitZone>());
  const viewRefs = useRef(new Map<string, HostInstance>());
  const metaRefs = useRef(new Map<string, { jp: string; bn?: string; en?: string }>());
  const [isDraggingLens, setIsDraggingLens] = useState(false);
  const hoverContextValue = useMemo(
    () => ({ viewRefs, metaRefs, isDraggingLens }),
    [viewRefs, metaRefs, isDraggingLens]
  );
  const [bnModalOpen, setBnModalOpen] = useState(false);
  const [bnTargetJp, setBnTargetJp] = useState('');
  const [bnPrimaryText, setBnPrimaryText] = useState('');
  const [bnSecondaryEn, setBnSecondaryEn] = useState('');
  const [bnWordChips, setBnWordChips] = useState<{ word: string; bn: string; en: string }[]>([]);
  const [customLookupInput, setCustomLookupInput] = useState('');
  const [loadingBnAI, setLoadingBnAI] = useState(false);

  const lensPos = useRef({ x: SCREEN_WIDTH - 72, y: SCREEN_HEIGHT * 0.44 });
  const [lensPan] = useState(
    () => new Animated.ValueXY({ x: SCREEN_WIDTH - 72, y: SCREEN_HEIGHT * 0.44 })
  );

  useEffect(() => {
    AsyncStorage.getItem('JLPT_N5_UNLOCKED').then((val) => {
      if (val) setUnlockedMax(Number(val));
    });
  }, []);

  useEffect(() => {
    viewRefs.current.clear();
    metaRefs.current.clear();
    hitZonesRef.current.clear();
  }, [activeTab, selectedLesson, index, qIndex, practiceMode]);

  const currentLessonData: any = selectedLesson ? LESSONS_MAP[selectedLesson] || lesson01 : lesson01;
  const vocabList = currentLessonData.vocabulary;
  const item = vocabList[index] || vocabList[0];

  const speakJapanese = (text: string) => {
    Speech.stop();
    Speech.speak(text, { language: 'ja-JP', rate: 0.85 });
  };

  const openBanglaTranslation = useCallback(async (
    jp: string,
    presetBn?: string,
    presetEn?: string
  ) => {
    const clean = jp.trim();
    if (!clean) return;

    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setBnTargetJp(clean);
    setBnModalOpen(true);

    const offline = lookupOfflineBangla(clean);
    setBnWordChips(offline.matches);

    const resolvedBn = presetBn || offline.exactBn;
    const resolvedEn = presetEn || offline.exactEn || '';
    setBnSecondaryEn(resolvedEn);

    if (resolvedBn) {
      setBnPrimaryText(resolvedBn);
      return;
    }

    if (GEMINI_API_KEY && GEMINI_API_KEY !== 'PASTE_YOUR_KEY_HERE') {
      setLoadingBnAI(true);
      setBnPrimaryText('Óª¼Óª¥ÓªéÓª▓Óª¥ ÓªàÓª¿ÓºüÓª¼Óª¥Óªª ÓªòÓª░Óª¥ Óª╣ÓªÜÓºìÓªøÓºç...');
      try {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-4-hydrogen:generateContent?key=${GEMINI_API_KEY}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [
                {
                  role: 'user',
                  parts: [
                    {
                      text: `Translate this beginner Japanese word or sentence into natural Bangla (Óª¼Óª¥ÓªéÓª▓Óª¥) and brief English. Return strictly JSON: {"bn": "Óª¼Óª¥ÓªéÓª▓Óª¥ ÓªàÓª░ÓºìÓªÑ", "en": "English meaning"}\nJapanese: ${clean}`,
                    },
                  ],
                },
              ],
              generationConfig: { responseMimeType: 'application/json' },
            }),
          }
        );
        const data = await res.json();
        const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (raw) {
          const parsed = JSON.parse(raw);
          setBnPrimaryText(parsed.bn || 'ÓªàÓª¿ÓºüÓª¼Óª¥Óªª Óª¬Óª¥ÓªôÓª»Óª╝Óª¥ ÓªùÓºçÓªøÓºç');
          if (parsed.en) setBnSecondaryEn(parsed.en);
        }
      } catch {
        setBnPrimaryText(
          offline.matches.length > 0
            ? offline.matches.map((m) => `${m.word} = ${m.bn}`).join(' ÔÇó ')
            : 'Óª¿Óª┐ÓªÜÓºçÓª░ ÓªÂÓª¼ÓºìÓªªÓªñÓª¥Óª▓Óª┐ÓªòÓª¥ ÓªªÓºçÓªûÓºüÓª¿'
        );
      } finally {
        setLoadingBnAI(false);
      }
    } else {
      setBnPrimaryText(
        offline.matches.length > 0
          ? offline.matches.map((m) => `${m.word} = ${m.bn}`).join('  |  ')
          : 'ÓªÂÓª¼ÓºìÓªªÓªƒÓª┐ Óª¿Óª┐ÓªÜÓºç Óª▓Óª┐ÓªûÓºüÓª¿ ÓªàÓªÑÓª¼Óª¥ API Key Óª»ÓºüÓªòÓºìÓªñ ÓªòÓª░ÓºüÓª¿'
      );
    }
  }, []);

  const detectHoveredJapaneseAt = useCallback((dropX: number, dropY: number) => {
    const entries = Array.from(viewRefs.current.entries());
    if (entries.length === 0) return;

    let checked = 0;
    let bestHit: { jp: string; bn?: string; en?: string; area: number } | null = null;

    entries.forEach(([id, ref]) => {
      const meta = metaRefs.current.get(id);
      if (!ref || !meta) {
        checked++;
        return;
      }
      ref.measureInWindow((wx, wy, ww, wh) => {
        checked++;
        if (
          ww > 0 &&
          wh > 0 &&
          dropX >= wx - 14 &&
          dropX <= wx + ww + 14 &&
          dropY >= wy - 14 &&
          dropY <= wy + wh + 14
        ) {
          const area = ww * wh;
          if (!bestHit || area < bestHit.area) {
            bestHit = { ...meta, area };
          }
        }

        if (checked === entries.length && bestHit) {
          openBanglaTranslation(bestHit.jp, bestHit.bn, bestHit.en);
        }
      });
    });
  }, [openBanglaTranslation]);

  /* eslint-disable react-hooks/refs */
  const lensPanResponder = useMemo(
    () =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderGrant: () => {
        setIsDraggingLens(true);
        Haptics.selectionAsync();
        lensPan.setOffset({ x: lensPos.current.x, y: lensPos.current.y });
        lensPan.setValue({ x: 0, y: 0 });
      },
      onPanResponderMove: Animated.event([null, { dx: lensPan.x, dy: lensPan.y }], {
        useNativeDriver: false,
      }),
      onPanResponderRelease: (_, gesture) => {
        lensPan.flattenOffset();
        setIsDraggingLens(false);

        const finalX = lensPos.current.x + gesture.dx;
        const finalY = lensPos.current.y + gesture.dy;
        const movedDistance = Math.hypot(gesture.dx, gesture.dy);
        const centerX = finalX + 28;
        const centerY = finalY + 28;

        if (movedDistance < 8) {
          const activeMeta = Array.from(metaRefs.current.values())[0];
          if (activeMeta) {
            openBanglaTranslation(activeMeta.jp, activeMeta.bn, activeMeta.en);
          } else {
            setBnTargetJp('ÒéÅÒüƒÒüù');
            setBnPrimaryText('ÓªåÓª«Óª┐');
            setBnSecondaryEn('I, myself');
            setBnModalOpen(true);
          }
        } else {
          detectHoveredJapaneseAt(centerX, centerY);
        }

        const snapX = centerX < SCREEN_WIDTH / 2 ? 14 : SCREEN_WIDTH - 70;
        const clampedY = Math.max(90, Math.min(SCREEN_HEIGHT - 170, finalY));
        lensPos.current = { x: snapX, y: clampedY };

        Animated.spring(lensPan, {
          toValue: { x: snapX, y: clampedY },
          damping: 18,
          stiffness: 180,
          useNativeDriver: false,
        }).start();
      },
    }),
    [lensPan, detectHoveredJapaneseAt, openBanglaTranslation]
  );
  /* eslint-enable react-hooks/refs */

  const generateNewQuizAttempt = (lessonNum: number | null) => {
    const pack = lessonNum ? LESSONS_MAP[lessonNum] || lesson01 : lesson01;
    const rawPool: QuizItem[] = pack.quiz || extraData.quiz;
    setShuffledQuiz(buildShuffledQuiz(rawPool, QUESTIONS_PER_TRY));
    setQIndex(0);
    setSelectedOpt(null);
    setScore(0);
    setQuizDone(false);
    setJustUnlockedNext(false);
  };

  const openLesson = (lessonNum: number) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setSelectedLesson(lessonNum);
    setIndex(0);
    setShowFutureKanji(false);
    generateNewQuizAttempt(lessonNum);
    switchTab('vocab', 1);

    const greetings: Record<number, { jp: string; note: string }> = {
      1: {
        jp: 'Òü»ÒüÿÒéüÒü¥ÒüùÒüª´╝ü ÒéÅÒüƒÒüùÒü» ÒüòÒü¿ÒüåÒüºÒüÖÒÇé ÒüøÒéôÒüøÒüäÒüºÒüÖÒÇé ÒüèÒü¬Òü¥ÒüêÒü»´╝ƒ',
        note: 'Nice to meet you! I am Sato. I am a teacher. What is your name?',
      },
      2: {
        jp: 'ÒüôÒéôÒü½ÒüíÒü»´╝ü ÒüôÒéîÒü» Òü¬ÒéôÒüºÒüÖÒüï´╝ƒ ÒüéÒü¬ÒüƒÒü« ÒüïÒü░ÒéôÒüºÒüÖÒüï´╝ƒ',
        note: 'Hello! What is this? Is it your bag?',
      },
      3: {
        jp: 'ÒüÖÒü┐Òü¥ÒüøÒéô´╝ü ÒüèÒüªÒüéÒéëÒüäÒü» Òü®ÒüíÒéëÒüºÒüÖÒüï´╝ƒ',
        note: 'Excuse me! Where is the restroom?',
      },
      4: {
        jp: 'ÒüäÒü¥ Òü¬ÒéôÒüÿÒüºÒüÖÒüï´╝ƒ Òü¬ÒéôÒüÿÒü½ ÒüèÒüìÒü¥ÒüÖÒüï´╝ƒ',
        note: 'What time is it now? What time do you wake up?',
      },
      5: {
        jp: 'ÒüäÒüñ ÒüîÒüúÒüôÒüåÒü© ÒüäÒüìÒü¥ÒüÖÒüï´╝ƒ ÒüºÒéôÒüùÒéâÒüº ÒüäÒüìÒü¥ÒüÖÒüï´╝ƒ',
        note: 'When do you go to school? Do you go by train?',
      },
    };
    const g = greetings[lessonNum] || greetings[1];
    setMessages([{ role: 'tutor', jp: g.jp, note: g.note }]);
  };

  const switchTab = (tab: TabType, tabIdx: number) => {
    Haptics.selectionAsync();
    setActiveTab(tab);
    Animated.spring(pillTranslateX, {
      toValue: tabIdx * TAB_SLOT_WIDTH,
      damping: 17,
      stiffness: 190,
      mass: 0.8,
      useNativeDriver: true,
    }).start();
  };

  const currentQ = shuffledQuiz[qIndex];
  const handleSelectOption = (optIdx: number) => {
    if (selectedOpt !== null || !currentQ) return;
    setSelectedOpt(optIdx);
    if (optIdx === currentQ.answerIndex) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setScore((s) => s + 1);
    } else {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    }
  };

  const handleNextQuestion = async () => {
    if (qIndex + 1 < shuffledQuiz.length) {
      setQIndex((q) => q + 1);
      setSelectedOpt(null);
    } else {
      setQuizDone(true);
      const passed = score / shuffledQuiz.length >= 0.75;
      if (passed && selectedLesson && selectedLesson >= unlockedMax && selectedLesson < 5) {
        const nextLevel = selectedLesson + 1;
        setUnlockedMax(nextLevel);
        setJustUnlockedNext(true);
        await AsyncStorage.setItem('JLPT_N5_UNLOCKED', String(nextLevel));
      }
    }
  };

  const sendToAITutor = async () => {
    const trimmed = userInput.trim();
    if (!trimmed || loadingAI) return;

    const updatedMsgs: ChatMsg[] = [...messages, { role: 'user', jp: trimmed }];
    setMessages(updatedMsgs);
    setUserInput('');

    if (!GEMINI_API_KEY || GEMINI_API_KEY === 'PASTE_YOUR_KEY_HERE') {
      setMessages([
        ...updatedMsgs,
        {
          role: 'tutor',
          jp: 'APIÒé¡Òâ╝ÒéÆ ÒüäÒéîÒüªÒüÅÒüáÒüòÒüäÒÇé',
          note: 'Add your free Gemini API key in .env and restart npx expo start!',
        },
      ]);
      return;
    }

    setLoadingAI(true);
    try {
      const maxL = selectedLesson || 1;
      const cumulativeVocab = Array.from({ length: maxL }, (_, idx) => LESSONS_MAP[idx + 1]?.vocabulary || []).flat();
      const allowedWords = cumulativeVocab.map((v: any) => `${v.word} (${v.meaning})`).join(', ');

      const systemPrompt = `You are Sato-sensei, a friendly Japanese tutor teaching Lesson ${maxL}.
STRICT ZERO-LEAKAGE RULES:
1. Write ALL Japanese strictly in Hiragana and Katakana ONLY. Zero Kanji.
2. Focus on Lessons 1-${maxL} vocabulary: ${allowedWords}.
3. Keep Japanese reply to 1-2 short sentences + ask an easy follow-up question.
4. Reply strictly in JSON: {"jp": "pure kana reply", "note": "English + Óª¼Óª¥ÓªéÓª▓Óª¥ (Bangla) translation & tip"}`;

      const chatTranscript = updatedMsgs
        .map((m) => `${m.role === 'tutor' ? 'Tutor' : 'Student'}: ${m.jp}`)
        .join('\n');

      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-4-hydrogen:generateContent?key=${GEMINI_API_KEY}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents: [{ role: 'user', parts: [{ text: chatTranscript }] }],
            generationConfig: { responseMimeType: 'application/json' },
          }),
        }
      );

      const data = await response.json();
      const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (rawText) {
        const parsed = JSON.parse(rawText);
        setMessages([...updatedMsgs, { role: 'tutor', jp: parsed.jp, note: parsed.note }]);
        speakJapanese(parsed.jp);
      }
    } catch (err: any) {
      setMessages([
        ...updatedMsgs,
        {
          role: 'tutor',
          jp: 'ÒüÖÒü┐Òü¥ÒüøÒéôÒÇüÒééÒüåÒüäÒüíÒü® ÒüèÒü¡ÒüîÒüäÒüùÒü¥ÒüÖÒÇé',
          note: `Connection check: ${err?.message || 'Verify Wi-Fi'}`,
        },
      ]);
    } finally {
      setLoadingAI(false);
    }
  };

  // ==========================================================================
  // SCREEN A: HOME ROADMAP (LESSONS 1 - 25, LESSONS 1 - 5 READY NOW)
  // ==========================================================================
  if (selectedLesson === null) {
    return (
      <SafeAreaView style={styles.screenRoot}>
        <View style={styles.ambientOrbBlue} />
        <View style={styles.ambientOrbViolet} />

        <View style={styles.roadmapHeader}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Image
              source={require('../../assets/jlpt-logo.png')}
              style={{ width: 40, height: 40, borderRadius: 10 }}
              resizeMode="contain"
            />
            <Text style={styles.appBrandBadge}>JLPT N5 ÔÇö N1 MASTER ÔÇó LESSONS 1ÔÇô5 READY</Text>
          </View>
          <Text style={styles.roadmapTitle}>N5 Lesson Curriculum</Text>
          <Text style={styles.roadmapSub}>
            Pass each shuffled quiz (75%+) to unlock the next lesson
          </Text>
        </View>

        <ScrollView contentContainerStyle={styles.roadmapList} showsVerticalScrollIndicator={false}>
          {N5_ROADMAP.map((les) => {
            const isAvailable = les.num <= 5;
            const isUnlocked = les.num <= unlockedMax && isAvailable;

            return (
              <TouchableOpacity
                key={les.num}
                activeOpacity={isUnlocked ? 0.8 : 1}
                style={[styles.lessonRowCard, !isUnlocked && styles.lessonRowLocked]}
                onPress={() => {
                  if (isUnlocked) openLesson(les.num);
                }}
              >
                <View style={[styles.lessonNumCircle, isUnlocked && styles.lessonNumUnlocked]}>
                  <Text style={[styles.lessonNumText, isUnlocked && { color: '#FFFFFF' }]}>
                    {isUnlocked ? les.num : '­ƒöÆ'}
                  </Text>
                </View>

                <View style={{ flex: 1 }}>
                  <Text style={styles.lessonCardTitle}>
                    Lesson {les.num}: {les.title}
                  </Text>
                  <Text style={styles.lessonCardSub}>
                    {isAvailable && !isUnlocked
                      ? `Pass Lesson ${les.num - 1} Shuffled Quiz (75%+) to unlock`
                      : !isAvailable
                      ? 'Coming in next content pack'
                      : les.sub}
                  </Text>
                </View>

                {isUnlocked && <Text style={styles.chevronArrow}>ÔÇ║</Text>}
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </SafeAreaView>
    );
  }

  // ==========================================================================
  // SCREEN B: STUDY VIEW + KANJI PAD + BANGLA LENS + LIQUID GLASS DECK
  // ==========================================================================
  return (
    <HoverableContext.Provider value={hoverContextValue}>
      <SafeAreaView style={styles.screenRoot}>
      <View style={styles.ambientOrbBlue} />
      <View style={styles.ambientOrbViolet} />
      <View style={styles.ambientOrbMint} />

      <View style={styles.lessonTopBar}>
        <TouchableOpacity
          style={styles.backPillBtn}
          onPress={() => {
            Speech.stop();
            setSelectedLesson(null);
          }}
        >
          <Text style={styles.backPillText}>ÔÇ╣ Lessons</Text>
        </TouchableOpacity>

        <View style={{ alignItems: 'center', flex: 1 }}>
          <Text style={styles.badge}>{currentLessonData.lessonId}</Text>
          <Text style={styles.title} numberOfLines={1}>
            {currentLessonData.title}
          </Text>
        </View>

        <View style={{ width: 68 }} />
      </View>

      {isDraggingLens && (
        <View style={styles.dragInstructionBanner}>
          <Text style={styles.dragInstructionText}>
            ­ƒÄ» Drop Óªà Lens onto any highlighted Japanese box for Óª¼Óª¥ÓªéÓª▓Óª¥!
          </Text>
        </View>
      )}

      {/* TAB 0: KANA */}
      {activeTab === 'kana' && (
        <View style={styles.contentPadding}>
          <View style={styles.subToggleRow}>
            {(['hiragana', 'katakana'] as const).map((script) => (
              <TouchableOpacity
                key={script}
                style={[styles.subToggleBtn, kanaScript === script && styles.subToggleActive]}
                onPress={() => setKanaScript(script)}
              >
                <Text
                  style={[
                    styles.subToggleText,
                    kanaScript === script && styles.subToggleTextActive,
                  ]}
                >
                  {script === 'hiragana' ? 'Òüé Hiragana' : 'Òéó Katakana'}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
          <ScrollView
            contentContainerStyle={[styles.kanaGrid, { paddingBottom: 120 }]}
            showsVerticalScrollIndicator={false}
          >
            {extraData[kanaScript].map((k) => (
              <TouchableOpacity
                key={k.char}
                style={styles.kanaTile}
                onPress={() => speakJapanese(k.char)}
              >
                <Text style={styles.kanaChar}>{k.char}</Text>
                <Text style={styles.kanaRomaji}>{k.romaji}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>
      )}

      {/* TAB 1: VOCABULARY */}
      {activeTab === 'vocab' && (
        <ScrollView
          style={styles.contentPadding}
          contentContainerStyle={{ paddingBottom: 125 }}
          showsVerticalScrollIndicator={false}
        >
          <Text style={styles.counter}>
            Word {index + 1} of {vocabList.length} ÔÇó Drag Óªà over Japanese for Óª¼Óª¥ÓªéÓª▓Óª¥
          </Text>

          <View style={styles.card}>
            <View style={styles.miniArtCircle}>
              <Image
                source={{ uri: item.image }}
                style={styles.miniArtImage}
                resizeMode="contain"
              />
            </View>
            <Text style={styles.visualCueText}>{item.visualCue}</Text>

            <HoverableJP
              zoneId="vocab_main_word"
              jp={item.word}
              bn={item.bn}
              en={item.meaning}
              style={styles.hoverPad}
            >
              <Text style={styles.pureKanaWord}>{item.word}</Text>
            </HoverableJP>

            {showFutureKanji && (
              <Text style={styles.futureKanjiBadge}>
                Kanji Preview: {item.futureKanjiRef}
              </Text>
            )}
            <Text style={styles.meaning}>{item.meaning}</Text>

            <TouchableOpacity
              style={styles.audioBtn}
              onPress={() => speakJapanese(item.word)}
            >
              <Text style={styles.audioBtnText}>­ƒöè Pronounce</Text>
            </TouchableOpacity>

            <View style={styles.divider} />

            <Text style={styles.exampleLabel}>EXAMPLE</Text>
            <HoverableJP
              zoneId="vocab_example_sentence"
              jp={item.example.jp}
              bn={item.example.bn}
              en={item.example.en}
              style={styles.hoverPad}
            >
              <Text style={styles.exampleJp}>{item.example.jp}</Text>
            </HoverableJP>
            <Text style={styles.exampleEn}>{item.example.en}</Text>

            <TouchableOpacity
              style={styles.sentenceAudioBtn}
              onPress={() => speakJapanese(item.example.jp)}
            >
              <Text style={styles.sentenceAudioText}>­ƒöè Play Sentence</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.bottomControls}>
            <TouchableOpacity
              style={styles.toggleBtn}
              onPress={() => setShowFutureKanji(!showFutureKanji)}
            >
              <Text style={styles.toggleText}>
                {showFutureKanji ? 'Hide Kanji Preview' : 'Peek Kanji Preview'}
              </Text>
            </TouchableOpacity>

            <View style={styles.navRow}>
              <TouchableOpacity
                style={styles.navBtn}
                onPress={() =>
                  setIndex((prev) => (prev - 1 + vocabList.length) % vocabList.length)
                }
              >
                <Text style={styles.navText}>ÔåÉ Previous</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.navBtn, styles.primaryBtn]}
                onPress={() => setIndex((prev) => (prev + 1) % vocabList.length)}
              >
                <Text style={[styles.navText, styles.primaryText]}>Next ÔåÆ</Text>
              </TouchableOpacity>
            </View>
          </View>
        </ScrollView>
      )}

      {/* TAB 2: GRAMMAR */}
      {activeTab === 'grammar' && (
        <ScrollView
          style={styles.contentPadding}
          contentContainerStyle={{ paddingBottom: 120 }}
          showsVerticalScrollIndicator={false}
        >
          {currentLessonData.grammar.map((g: any) => (
            <View key={g.id} style={styles.listCard}>
              <HoverableJP zoneId={`gram_pat_${g.id}`} jp={g.pattern} bn={g.bn} en={g.meaning}>
                <Text style={styles.grammarPattern}>{g.pattern}</Text>
              </HoverableJP>
              <Text style={styles.grammarMeaning}>{g.meaning}</Text>
              <Text style={styles.grammarExplain}>{g.explanation}</Text>
              <View style={styles.exampleBox}>
                <HoverableJP zoneId={`gram_ex_${g.id}`} jp={g.exampleJp} bn={g.bn} en={g.exampleEn}>
                  <Text style={styles.exampleJpSmall}>{g.exampleJp}</Text>
                </HoverableJP>
                <Text style={styles.exampleEnSmall}>{g.exampleEn}</Text>
                <TouchableOpacity onPress={() => speakJapanese(g.exampleJp)}>
                  <Text style={styles.inlineAudio}>­ƒöè Play Example</Text>
                </TouchableOpacity>
              </View>
            </View>
          ))}
        </ScrollView>
      )}

      {/* TAB 3: KANJI + FINGER-DRAWING STROKE PAD */}
      {activeTab === 'kanji' && (
        <ScrollView
          style={styles.contentPadding}
          contentContainerStyle={{ paddingBottom: 120 }}
          showsVerticalScrollIndicator={false}
        >
          {currentLessonData.kanji.map((k: any) => (
            <View key={k.char} style={styles.kanjiRowCard}>
              <HoverableJP zoneId={`kanji_${k.char}`} jp={k.char} bn={k.bn} en={k.meaning}>
                <TouchableOpacity
                  style={styles.kanjiCharBox}
                  onPress={() => speakJapanese(k.kunyomi[0] || k.onyomi[0])}
                >
                  <Text style={styles.kanjiBigChar}>{k.char}</Text>
                  <Text style={styles.strokeCount}>{k.strokes} strokes</Text>
                </TouchableOpacity>
              </HoverableJP>
              <View style={styles.kanjiDetails}>
                <View style={styles.kanjiTitleRow}>
                  <Image
                    source={{ uri: k.image }}
                    style={styles.kanjiMiniIcon}
                    resizeMode="contain"
                  />
                  <Text style={styles.kanjiMeaningTitle}>
                    {k.meaning} ({k.bn})
                  </Text>
                </View>
                <Text style={styles.originText}>{k.visualOrigin}</Text>
                <Text style={styles.readingText}>
                  Kun: {k.kunyomi.join(', ')} ÔÇó On: {k.onyomi.join(', ')}
                </Text>
                <TouchableOpacity
                  style={styles.drawTriggerChip}
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    setDrawingKanji(k);
                  }}
                >
                  <Text style={styles.drawTriggerText}>Ô£ì´©Å Draw Stroke Pad</Text>
                </TouchableOpacity>
              </View>
            </View>
          ))}
        </ScrollView>
      )}

      {/* TAB 4: SHUFFLED QUIZ + AI SENSEI */}
      {activeTab === 'practice' && (
        <KeyboardAvoidingView
          style={[styles.contentPadding, { paddingBottom: 102 }]}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={styles.subToggleRow}>
            <TouchableOpacity
              style={[styles.subToggleBtn, practiceMode === 'quiz' && styles.subToggleActive]}
              onPress={() => setPracticeMode('quiz')}
            >
              <Text
                style={[
                  styles.subToggleText,
                  practiceMode === 'quiz' && styles.subToggleTextActive,
                ]}
              >
                ­ƒöÇ Shuffled Quiz
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.subToggleBtn, practiceMode === 'ai' && styles.subToggleActive]}
              onPress={() => setPracticeMode('ai')}
            >
              <Text
                style={[
                  styles.subToggleText,
                  practiceMode === 'ai' && styles.subToggleTextActive,
                ]}
              >
                ­ƒÄÖ´©Å AI Sensei
              </Text>
            </TouchableOpacity>
          </View>

          {practiceMode === 'quiz' ? (
            <ScrollView showsVerticalScrollIndicator={false}>
              {quizDone ? (
                <View style={styles.card}>
                  <Text style={styles.pureKanaWord}>
                    {score} / {shuffledQuiz.length}
                  </Text>
                  <Text style={styles.meaning}>
                    {score / shuffledQuiz.length >= 0.75
                      ? '­ƒÄë Awesome! Passed with 75%+'
                      : 'Keep practicing! Every retry deals fresh shuffled questions.'}
                  </Text>

                  {justUnlockedNext && selectedLesson && selectedLesson < 5 && (
                    <TouchableOpacity
                      style={[styles.primaryBtn, styles.unlockBannerBtn]}
                      onPress={() => openLesson(selectedLesson + 1)}
                    >
                      <Text style={styles.primaryText}>
                        ­ƒÜÇ Open Unlocked Lesson {selectedLesson + 1} ÔåÆ
                      </Text>
                    </TouchableOpacity>
                  )}

                  <TouchableOpacity
                    style={[styles.audioBtn, { marginTop: 14 }]}
                    onPress={() => generateNewQuizAttempt(selectedLesson)}
                  >
                    <Text style={styles.audioBtnText}>­ƒöÇ New Shuffled Quiz</Text>
                  </TouchableOpacity>
                </View>
              ) : (
                currentQ && (
                  <View style={styles.listCard}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                      <Text style={styles.counter}>
                        Question {qIndex + 1} of {shuffledQuiz.length} (Randomized)
                      </Text>
                      <TouchableOpacity onPress={() => generateNewQuizAttempt(selectedLesson)}>
                        <Text style={{ fontSize: 12, color: '#1A73E8', fontWeight: '700' }}>
                          ­ƒöÇ Reshuffle
                        </Text>
                      </TouchableOpacity>
                    </View>

                    <Text style={styles.quizQuestion}>{currentQ.question}</Text>

                    {currentQ.options.map((opt: string, idx: number) => {
                      const isPicked = selectedOpt === idx;
                      const isAnswer = idx === currentQ.answerIndex;
                      let optStyle: any = styles.quizOption;
                      if (selectedOpt !== null) {
                        if (isAnswer) optStyle = [styles.quizOption, styles.quizCorrect];
                        else if (isPicked) optStyle = [styles.quizOption, styles.quizWrong];
                      }
                      return (
                        <HoverableJP key={opt} zoneId={`quiz_opt_${idx}`} jp={opt}>
                          <TouchableOpacity
                            style={optStyle}
                            onPress={() => {
                              handleSelectOption(idx);
                              speakJapanese(opt);
                            }}
                          >
                            <Text style={styles.quizOptText}>{opt}</Text>
                          </TouchableOpacity>
                        </HoverableJP>
                      );
                    })}

                    {selectedOpt !== null && (
                      <View style={styles.exampleBox}>
                        <Text style={styles.grammarExplain}>{currentQ.explanation}</Text>
                        <TouchableOpacity
                          style={[styles.primaryBtn, styles.nextQBtn]}
                          onPress={handleNextQuestion}
                        >
                          <Text style={styles.primaryText}>Next Question ÔåÆ</Text>
                        </TouchableOpacity>
                      </View>
                    )}
                  </View>
                )
              )}
            </ScrollView>
          ) : (
            <View style={{ flex: 1, justifyContent: 'space-between' }}>
              <ScrollView showsVerticalScrollIndicator={false}>
                {messages.map((m, i) => (
                  <HoverableJP key={i} zoneId={`chat_msg_${i}`} jp={m.jp}>
                    <View
                      style={[
                        styles.chatBubble,
                        m.role === 'user' ? styles.userBubble : styles.tutorBubble,
                      ]}
                    >
                      <Text
                        style={
                          m.role === 'user' ? styles.userChatText : styles.tutorChatText
                        }
                      >
                        {m.jp}
                      </Text>
                      {m.note && <Text style={styles.tutorNoteText}>{m.note}</Text>}
                      {m.role === 'tutor' && (
                        <TouchableOpacity onPress={() => speakJapanese(m.jp)}>
                          <Text style={styles.inlineAudio}>­ƒöè Replay Voice</Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  </HoverableJP>
                ))}
                {loadingAI && (
                  <ActivityIndicator size="small" color="#1A73E8" style={{ marginVertical: 10 }} />
                )}
              </ScrollView>

              <View style={styles.chatInputRow}>
                <TextInput
                  style={styles.chatInput}
                  placeholder="Speak (­ƒÄñ) or type in Japanese..."
                  value={userInput}
                  onChangeText={setUserInput}
                  onSubmitEditing={sendToAITutor}
                />
                <TouchableOpacity style={styles.sendBtn} onPress={sendToAITutor}>
                  <Text style={styles.primaryText}>Send</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}
        </KeyboardAvoidingView>
      )}

      {/* Finger-Drawing Kanji Pad Modal */}
      <KanjiDrawingModal
        kanjiItem={drawingKanji}
        onClose={() => setDrawingKanji(null)}
        onSpeak={speakJapanese}
      />

      {/* Draggable Floating Bangla Lens ("Óªà") */}
      <Animated.View
        {...lensPanResponder.panHandlers}
        style={[
          styles.floatingBanglaLens,
          isDraggingLens && styles.floatingBanglaLensActive,
          { transform: lensPan.getTranslateTransform() },
        ]}
      >
        <Text style={styles.banglaLensSymbol}>Óªà</Text>
        <Text style={styles.banglaLensMiniLabel}>Óª¼Óª¥ÓªéÓª▓Óª¥</Text>
      </Animated.View>

      {/* Bangla Translation Popup Modal */}
      <Modal
        visible={bnModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setBnModalOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.banglaGlassCard}>
            <View style={styles.banglaCardHeader}>
              <Text style={styles.banglaBadge}>Óªà ÔÇó JAPANESE ÔåÆ Óª¼Óª¥ÓªéÓª▓Óª¥ LENS</Text>
              <TouchableOpacity onPress={() => setBnModalOpen(false)}>
                <Text style={styles.closeBtnText}>Ô£ò</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.jpTargetRow}>
              <Text style={styles.modalJpText}>{bnTargetJp}</Text>
              <TouchableOpacity
                style={styles.miniSpeakerBtn}
                onPress={() => speakJapanese(bnTargetJp)}
              >
                <Text style={{ fontSize: 16 }}>­ƒöè</Text>
              </TouchableOpacity>
            </View>

            {loadingBnAI ? (
              <ActivityIndicator size="small" color="#059669" style={{ marginVertical: 12 }} />
            ) : (
              <Text style={styles.modalBanglaMain}>{bnPrimaryText}</Text>
            )}

            {!!bnSecondaryEn && (
              <Text style={styles.modalEnglishSub}>English: {bnSecondaryEn}</Text>
            )}

            {bnWordChips.length > 0 && (
              <View style={styles.wordChipSection}>
                <Text style={styles.chipSectionLabel}>WORD BREAKDOWN (ÓªÂÓª¼ÓºìÓªªÓª¥Óª░ÓºìÓªÑ):</Text>
                <View style={styles.chipWrap}>
                  {bnWordChips.map((c) => (
                    <TouchableOpacity
                      key={c.word}
                      style={styles.wordChip}
                      onPress={() => speakJapanese(c.word.replace('´¢×', ''))}
                    >
                      <Text style={styles.wordChipJp}>{c.word}</Text>
                      <Text style={styles.wordChipBn}>{c.bn}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            )}

            <View style={styles.customLookupRow}>
              <TextInput
                style={styles.customLookupInput}
                placeholder="Type/paste any Japanese word for Óª¼Óª¥ÓªéÓª▓Óª¥..."
                value={customLookupInput}
                onChangeText={setCustomLookupInput}
                onSubmitEditing={() => {
                  if (customLookupInput.trim()) {
                    openBanglaTranslation(customLookupInput);
                    setCustomLookupInput('');
                  }
                }}
              />
              <TouchableOpacity
                style={styles.customLookupBtn}
                onPress={() => {
                  if (customLookupInput.trim()) {
                    openBanglaTranslation(customLookupInput);
                    setCustomLookupInput('');
                  }
                }}
              >
                <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 12 }}>
                  ÓªàÓª¿ÓºüÓª¼Óª¥Óªª
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Floating iOS Liquid Glass Bottom Deck */}
      <View style={styles.glassDeckOuterShadow} pointerEvents="box-none">
        <BlurView intensity={75} tint="systemChromeMaterialLight" style={styles.glassDeckBlur}>
          <View style={styles.glassSpecularRim} pointerEvents="none" />
          <Animated.View
            pointerEvents="none"
            style={[styles.fluidGlassLens, { transform: [{ translateX: pillTranslateX }] }]}
          />

          {TABS.map((t, idx) => {
            const focused = activeTab === t.key;
            return (
              <TouchableOpacity
                key={t.key}
                activeOpacity={0.75}
                style={styles.glassTabSlot}
                onPress={() => switchTab(t.key, idx)}
              >
                <Text style={[styles.glassTabIcon, focused && styles.glassTabIconActive]}>
                  {t.icon}
                </Text>
                <Text
                  style={[styles.glassTabLabel, focused && styles.glassTabLabelActive]}
                  numberOfLines={1}
                >
                  {t.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </BlurView>
      </View>
      </SafeAreaView>
    </HoverableContext.Provider>
  );
}

const styles = StyleSheet.create({
  screenRoot: { flex: 1, backgroundColor: '#F3F6FC' },
  contentPadding: { flex: 1, paddingHorizontal: 16 },
  ambientOrbBlue: { position: 'absolute', width: 260, height: 260, borderRadius: 130, backgroundColor: 'rgba(59, 130, 246, 0.14)', top: -40, right: -60 },
  ambientOrbViolet: { position: 'absolute', width: 240, height: 240, borderRadius: 120, backgroundColor: 'rgba(139, 92, 246, 0.13)', bottom: 20, left: -50 },
  ambientOrbMint: { position: 'absolute', width: 200, height: 200, borderRadius: 100, backgroundColor: 'rgba(16, 185, 129, 0.11)', bottom: 40, right: -30 },

  roadmapHeader: { paddingHorizontal: 20, paddingTop: 14, paddingBottom: 12 },
  appBrandBadge: { alignSelf: 'flex-start', backgroundColor: 'rgba(5, 150, 105, 0.12)', color: '#059669', fontSize: 11, fontWeight: '800', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10, overflow: 'hidden' },
  roadmapTitle: { fontSize: 26, fontWeight: '800', color: '#0F172A', marginTop: 8 },
  roadmapSub: { fontSize: 13, color: '#64748B', marginTop: 3 },
  roadmapList: { paddingHorizontal: 18, paddingBottom: 36 },
  lessonRowCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.88)', borderRadius: 20, padding: 16, marginBottom: 12, borderWidth: 1, borderColor: '#FFFFFF', shadowColor: '#0F172A', shadowOpacity: 0.05, shadowRadius: 10 },
  lessonRowLocked: { opacity: 0.58 },
  lessonNumCircle: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#E2E8F0', alignItems: 'center', justifyContent: 'center', marginRight: 14 },
  lessonNumUnlocked: { backgroundColor: '#1A73E8' },
  lessonNumText: { fontSize: 16, fontWeight: '800', color: '#475569' },
  lessonCardTitle: { fontSize: 15, fontWeight: '700', color: '#0F172A' },
  lessonCardSub: { fontSize: 12, color: '#64748B', marginTop: 3 },
  chevronArrow: { fontSize: 24, color: '#94A3B8', fontWeight: '600', marginLeft: 8 },

  lessonTopBar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: 6, paddingBottom: 8 },
  backPillBtn: { backgroundColor: 'rgba(255,255,255,0.85)', paddingHorizontal: 12, paddingVertical: 7, borderRadius: 18, borderWidth: 1, borderColor: '#FFFFFF' },
  backPillText: { fontSize: 13, fontWeight: '700', color: '#1A73E8' },
  badge: { fontSize: 10, fontWeight: '800', color: '#1A73E8', letterSpacing: 0.5 },
  title: { fontSize: 15, fontWeight: '700', color: '#0F172A', marginTop: 1 },

  dragInstructionBanner: { backgroundColor: '#ECFDF5', marginHorizontal: 16, marginBottom: 6, paddingVertical: 6, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1, borderColor: '#10B981', alignItems: 'center' },
  dragInstructionText: { fontSize: 12, fontWeight: '700', color: '#047857' },
  hoverPad: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 10 },
  hoverHighlightRing: { borderWidth: 1.5, borderStyle: 'dashed', borderColor: '#10B981', backgroundColor: 'rgba(16, 185, 129, 0.08)', borderRadius: 12 },

  floatingBanglaLens: { position: 'absolute', top: 0, left: 0, width: 56, height: 56, borderRadius: 28, backgroundColor: 'rgba(5, 150, 105, 0.92)', borderWidth: 2, borderColor: '#A7F3D0', alignItems: 'center', justifyContent: 'center', shadowColor: '#059669', shadowOpacity: 0.35, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 16, zIndex: 999 },
  floatingBanglaLensActive: { transform: [{ scale: 1.15 }], backgroundColor: 'rgba(4, 120, 87, 0.85)', borderColor: '#FFFFFF' },
  banglaLensSymbol: { fontSize: 20, fontWeight: '900', color: '#FFFFFF', lineHeight: 22 },
  banglaLensMiniLabel: { fontSize: 9, fontWeight: '700', color: '#D1FAE5' },

  modalBackdrop: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.45)', justifyContent: 'center', alignItems: 'center', paddingHorizontal: 20 },
  banglaGlassCard: { width: '100%', backgroundColor: '#FFFFFF', borderRadius: 26, padding: 20, shadowColor: '#0F172A', shadowOpacity: 0.2, shadowRadius: 24 },
  banglaCardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  banglaBadge: { backgroundColor: '#ECFDF5', color: '#059669', fontSize: 11, fontWeight: '800', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10, overflow: 'hidden' },
  closeBtnText: { fontSize: 18, fontWeight: '800', color: '#64748B', paddingHorizontal: 6 },
  jpTargetRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#F8FAFC', padding: 12, borderRadius: 14 },
  modalJpText: { fontSize: 22, fontWeight: '800', color: '#0F172A', flex: 1 },
  miniSpeakerBtn: { backgroundColor: '#E8F0FE', padding: 8, borderRadius: 20, marginLeft: 8 },
  modalBanglaMain: { fontSize: 22, fontWeight: '800', color: '#059669', marginTop: 14, lineHeight: 30 },
  modalEnglishSub: { fontSize: 13, color: '#64748B', marginTop: 4 },
  wordChipSection: { marginTop: 14, borderTopWidth: 1, borderTopColor: '#E2E8F0', paddingTop: 10 },
  chipSectionLabel: { fontSize: 10, fontWeight: '800', color: '#94A3B8', marginBottom: 6 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  wordChip: { backgroundColor: '#F0FDF4', borderWidth: 1, borderColor: '#BBF7D0', borderRadius: 12, paddingHorizontal: 10, paddingVertical: 6 },
  wordChipJp: { fontSize: 13, fontWeight: '800', color: '#0F172A' },
  wordChipBn: { fontSize: 12, fontWeight: '600', color: '#059669' },
  customLookupRow: { flexDirection: 'row', gap: 8, marginTop: 16 },
  customLookupInput: { flex: 1, backgroundColor: '#F1F5F9', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 9, fontSize: 13 },
  customLookupBtn: { backgroundColor: '#059669', borderRadius: 12, paddingHorizontal: 14, justifyContent: 'center' },

  // Finger-Drawing Kanji Pad Modal Styles
  drawModalCard: { width: '100%', backgroundColor: '#FFFFFF', borderRadius: 26, padding: 18, alignItems: 'center', shadowColor: '#0F172A', shadowOpacity: 0.22, shadowRadius: 24 },
  drawTitle: { fontSize: 17, fontWeight: '800', color: '#0F172A', marginBottom: 4, textAlign: 'center' },
  drawCanvasBox: { backgroundColor: '#F8FAFC', borderRadius: 20, borderWidth: 2, borderColor: '#CBD5E1', marginVertical: 10, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  ghostKanjiGuide: { fontSize: DRAW_PAD_SIZE * 0.62, fontWeight: '800', color: 'rgba(148, 163, 184, 0.22)' },
  crosshairH: { position: 'absolute', left: 0, right: 0, top: '50%', height: 1, borderStyle: 'dashed', borderWidth: 0.5, borderColor: '#CBD5E1' },
  crosshairV: { position: 'absolute', top: 0, bottom: 0, left: '50%', width: 1, borderStyle: 'dashed', borderWidth: 0.5, borderColor: '#CBD5E1' },
  drawActionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center', marginTop: 6 },
  drawSmallBtn: { backgroundColor: '#F1F5F9', paddingHorizontal: 12, paddingVertical: 9, borderRadius: 12, borderWidth: 1, borderColor: '#E2E8F0' },
  drawSmallBtnText: { fontSize: 12, fontWeight: '700', color: '#334155' },

  drawTriggerChip: { alignSelf: 'flex-start', marginTop: 8, backgroundColor: '#EFF6FF', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10, borderWidth: 1, borderColor: '#BFDBFE' },
  drawTriggerText: { fontSize: 12, fontWeight: '700', color: '#1D4ED8' },

  glassDeckOuterShadow: { position: 'absolute', bottom: Platform.OS === 'ios' ? 22 : 14, left: DECK_HORIZONTAL_MARGIN, right: DECK_HORIZONTAL_MARGIN, borderRadius: 36, shadowColor: '#0F172A', shadowOpacity: 0.14, shadowRadius: 24, shadowOffset: { width: 0, height: 10 }, elevation: 12 },
  glassDeckBlur: { flexDirection: 'row', alignItems: 'center', height: 68, borderRadius: 36, padding: DECK_PADDING, overflow: 'hidden', backgroundColor: 'rgba(255, 255, 255, 0.32)', borderWidth: 1, borderColor: 'rgba(255, 255, 255, 0.78)' },
  glassSpecularRim: { position: 'absolute', top: 0, left: 16, right: 16, height: 1.5, backgroundColor: 'rgba(255, 255, 255, 0.92)' },
  fluidGlassLens: { position: 'absolute', left: DECK_PADDING, width: TAB_SLOT_WIDTH, height: 56, borderRadius: 28, backgroundColor: 'rgba(255, 255, 255, 0.82)', borderWidth: 1, borderColor: 'rgba(255, 255, 255, 0.98)', shadowColor: '#1A73E8', shadowOpacity: 0.16, shadowRadius: 10 },
  glassTabSlot: { width: TAB_SLOT_WIDTH, height: '100%', alignItems: 'center', justifyContent: 'center' },
  glassTabIcon: { fontSize: 18, opacity: 0.62 },
  glassTabIconActive: { opacity: 1, transform: [{ scale: 1.08 }] },
  glassTabLabel: { fontSize: 10, fontWeight: '600', color: '#475569', marginTop: 2 },
  glassTabLabelActive: { color: '#1A73E8', fontWeight: '800' },

  subToggleRow: { flexDirection: 'row', gap: 10, marginBottom: 8 },
  subToggleBtn: { flex: 1, paddingVertical: 8, borderRadius: 12, backgroundColor: 'rgba(226,232,240,0.75)', alignItems: 'center' },
  subToggleActive: { backgroundColor: '#1A73E8' },
  subToggleText: { fontSize: 13, fontWeight: '700', color: '#334155' },
  subToggleTextActive: { color: '#FFFFFF' },
  helperHint: { fontSize: 12, color: '#64748B', textAlign: 'center', marginBottom: 6 },
  kanaGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  kanaTile: { width: '18.5%', backgroundColor: 'rgba(255,255,255,0.9)', borderRadius: 14, paddingVertical: 10, alignItems: 'center', marginBottom: 8, borderWidth: 1, borderColor: '#FFFFFF' },
  kanaChar: { fontSize: 22, fontWeight: '700', color: '#0F172A' },
  kanaRomaji: { fontSize: 11, color: '#64748B', marginTop: 2 },
  counter: { fontSize: 12, color: '#64748B', fontWeight: '600', textAlign: 'center', marginBottom: 8 },
  card: { backgroundColor: 'rgba(255,255,255,0.92)', borderRadius: 24, paddingVertical: 18, paddingHorizontal: 18, alignItems: 'center', borderWidth: 1, borderColor: '#FFFFFF', shadowColor: '#0F172A', shadowOpacity: 0.06, shadowRadius: 14 },
  miniArtCircle: { width: 80, height: 80, borderRadius: 40, backgroundColor: '#EFF6FF', alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  miniArtImage: { width: 48, height: 48 },
  visualCueText: { fontSize: 12, color: '#64748B', marginBottom: 4, textAlign: 'center' },
  pureKanaWord: { fontSize: 30, fontWeight: '800', color: '#0F172A', textAlign: 'center' },
  futureKanjiBadge: { fontSize: 12, color: '#475569', backgroundColor: '#F1F5F9', paddingHorizontal: 10, paddingVertical: 3, borderRadius: 8, marginTop: 4 },
  meaning: { fontSize: 17, fontWeight: '700', color: '#1A73E8', marginTop: 4, textAlign: 'center' },
  audioBtn: { marginTop: 10, backgroundColor: '#E8F0FE', paddingVertical: 8, paddingHorizontal: 18, borderRadius: 20 },
  audioBtnText: { color: '#1A73E8', fontWeight: '700', fontSize: 13 },
  divider: { height: 1, width: '100%', backgroundColor: '#E2E8F0', marginVertical: 12 },
  exampleLabel: { fontSize: 10, fontWeight: '700', color: '#94A3B8', letterSpacing: 1 },
  exampleJp: { fontSize: 16, fontWeight: '700', color: '#0F172A', marginTop: 4, textAlign: 'center' },
  exampleEn: { fontSize: 13, color: '#475569', marginTop: 3, textAlign: 'center' },
  sentenceAudioBtn: { marginTop: 8, paddingVertical: 6, paddingHorizontal: 14, borderRadius: 16, backgroundColor: '#F1F5F9' },
  sentenceAudioText: { fontSize: 12, fontWeight: '600', color: '#334155' },
  bottomControls: { marginTop: 12, gap: 10 },
  toggleBtn: { alignSelf: 'center', paddingVertical: 7, paddingHorizontal: 16, borderRadius: 20, backgroundColor: 'rgba(226,232,240,0.8)' },
  toggleText: { fontSize: 12, fontWeight: '600', color: '#334155' },
  navRow: { flexDirection: 'row', gap: 12 },
  navBtn: { flex: 1, paddingVertical: 13, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.9)', alignItems: 'center', borderWidth: 1, borderColor: '#CBD5E1' },
  primaryBtn: { backgroundColor: '#1A73E8', borderColor: '#1A73E8' },
  navText: { fontSize: 15, fontWeight: '700', color: '#334155' },
  primaryText: { color: '#FFFFFF', fontWeight: '700' },
  listCard: { backgroundColor: 'rgba(255,255,255,0.92)', borderRadius: 20, padding: 16, marginBottom: 12, borderWidth: 1, borderColor: '#FFFFFF' },
  grammarPattern: { fontSize: 18, fontWeight: '800', color: '#1A73E8' },
  grammarMeaning: { fontSize: 15, fontWeight: '700', color: '#0F172A', marginTop: 4 },
  grammarExplain: { fontSize: 13, color: '#475569', marginTop: 6, lineHeight: 19 },
  exampleBox: { backgroundColor: '#F8FAFC', borderRadius: 12, padding: 12, marginTop: 10 },
  exampleJpSmall: { fontSize: 15, fontWeight: '700', color: '#0F172A' },
  exampleEnSmall: { fontSize: 13, color: '#64748B', marginTop: 2 },
  inlineAudio: { fontSize: 12, fontWeight: '700', color: '#1A73E8', marginTop: 6 },
  kanjiRowCard: { flexDirection: 'row', backgroundColor: 'rgba(255,255,255,0.92)', borderRadius: 18, padding: 14, marginBottom: 10, alignItems: 'center', borderWidth: 1, borderColor: '#FFFFFF' },
  kanjiCharBox: { width: 64, height: 64, backgroundColor: '#EFF6FF', borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginRight: 14 },
  kanjiBigChar: { fontSize: 30, fontWeight: '800', color: '#1A73E8' },
  strokeCount: { fontSize: 10, color: '#475569', marginTop: 2 },
  kanjiDetails: { flex: 1 },
  kanjiTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  kanjiMiniIcon: { width: 20, height: 20 },
  kanjiMeaningTitle: { fontSize: 14, fontWeight: '700', color: '#0F172A', flexShrink: 1 },
  originText: { fontSize: 12, color: '#059669', marginTop: 2, marginBottom: 2 },
  readingText: { fontSize: 12, color: '#475569' },
  quizQuestion: { fontSize: 16, fontWeight: '700', color: '#0F172A', marginVertical: 12 },
  quizOption: { padding: 13, borderRadius: 14, borderWidth: 1, borderColor: '#CBD5E1', marginBottom: 8, backgroundColor: '#FFFFFF' },
  quizCorrect: { backgroundColor: '#ECFDF5', borderColor: '#059669' },
  quizWrong: { backgroundColor: '#FEF2F2', borderColor: '#DC2626' },
  quizOptText: { fontSize: 15, fontWeight: '600', color: '#0F172A' },
  nextQBtn: { paddingVertical: 12, borderRadius: 12, marginTop: 12, alignItems: 'center' },
  unlockBannerBtn: { paddingVertical: 13, paddingHorizontal: 20, borderRadius: 16, marginTop: 16 },
  chatBubble: { padding: 14, borderRadius: 18, marginBottom: 10, maxWidth: '88%' },
  tutorBubble: { backgroundColor: 'rgba(255,255,255,0.95)', alignSelf: 'flex-start', borderWidth: 1, borderColor: '#E2E8F0' },
  userBubble: { backgroundColor: '#1A73E8', alignSelf: 'flex-end' },
  tutorChatText: { fontSize: 16, fontWeight: '700', color: '#0F172A' },
  userChatText: { fontSize: 15, fontWeight: '600', color: '#FFFFFF' },
  tutorNoteText: { fontSize: 12, color: '#475569', marginTop: 6, lineHeight: 17 },
  chatInputRow: { flexDirection: 'row', gap: 8, paddingVertical: 8 },
  chatInput: { flex: 1, backgroundColor: 'rgba(255,255,255,0.95)', borderRadius: 16, paddingHorizontal: 14, paddingVertical: 11, borderWidth: 1, borderColor: '#CBD5E1', fontSize: 14 },
  sendBtn: { backgroundColor: '#1A73E8', borderRadius: 16, paddingHorizontal: 18, justifyContent: 'center' },
});
