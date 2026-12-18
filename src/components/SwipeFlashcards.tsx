import { BlurView } from 'expo-blur';
import * as Haptics from 'expo-haptics';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Dimensions, Image, Modal, PanResponder, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

export interface ReviewCard {
  id: string;
  front: string;
  reading?: string;
  back: string;
  bn?: string;
  image?: string;
  example?: string;
}

interface Props {
  visible: boolean;
  cards: ReviewCard[];
  onClose: () => void;
  onSpeak: (text: string) => void;
  onActivity?: (count: number) => void;
}

const { width: SCREEN_W } = Dimensions.get('window');
const CARD_W = SCREEN_W - 48;
const CARD_H = 380;
const SWIPE_THRESHOLD = 110;

/** Tinder-style review: swipe right = I know it, left = show again, tap = flip. */
export default function SwipeFlashcards({ visible, cards, onClose, onSpeak, onActivity }: Props) {
  const [deck, setDeck] = useState<ReviewCard[]>(cards);
  const [pos, setPos] = useState(0);
  const [known, setKnown] = useState(0);
  const [missed, setMissed] = useState<ReviewCard[]>([]);
  const [flipped, setFlipped] = useState(false);

  const [pan] = useState(() => new Animated.ValueXY());
  const [flip] = useState(() => new Animated.Value(0));

  const reset = useCallback(
    (nextDeck: ReviewCard[]) => {
      pan.setValue({ x: 0, y: 0 });
      flip.setValue(0);
      setDeck(nextDeck);
      setPos(0);
      setKnown(0);
      setMissed([]);
      setFlipped(false);
    },
    [pan, flip]
  );

  // Reset only when the modal opens, not whenever the parent re-renders with a new array identity.
  const cardsRef = useRef(cards);
  useEffect(() => {
    cardsRef.current = cards;
  }, [cards]);
  useEffect(() => {
    if (visible) reset(cardsRef.current);
  }, [visible, reset]);

  const current = deck[pos];
  const finished = visible && pos >= deck.length;

  // Always point at the latest closure so the PanResponder (created once) never goes stale.
  const commitRef = useRef<(dir: 1 | -1) => void>(() => {});
  const toggleFlipRef = useRef<() => void>(() => {});

  const commit = (dir: 1 | -1) => {
    const card = deck[pos];
    if (!card) return;
    Haptics.impactAsync(dir === 1 ? Haptics.ImpactFeedbackStyle.Light : Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    Animated.timing(pan, { toValue: { x: dir * SCREEN_W * 1.3, y: 40 }, duration: 220, useNativeDriver: true }).start(() => {
      if (dir === 1) setKnown((k) => k + 1);
      else setMissed((m) => [...m, card]);
      onActivity?.(1);
      pan.setValue({ x: 0, y: 0 });
      flip.setValue(0);
      setFlipped(false);
      setPos((p) => p + 1);
    });
  };

  const toggleFlip = () => {
    const next = !flipped;
    setFlipped(next);
    Haptics.selectionAsync().catch(() => {});
    Animated.spring(flip, { toValue: next ? 1 : 0, damping: 14, stiffness: 140, useNativeDriver: true }).start();
    if (next && current) onSpeak(current.reading || current.front);
  };

  useEffect(() => {
    commitRef.current = commit;
    toggleFlipRef.current = toggleFlip;
  });

  // The handlers only read the refs inside gesture callbacks (never during render).
  /* eslint-disable react-hooks/refs */
  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 6,
        onPanResponderMove: Animated.event([null, { dx: pan.x, dy: pan.y }], { useNativeDriver: false }),
        onPanResponderRelease: (_, g) => {
          if (g.dx > SWIPE_THRESHOLD) commitRef.current(1);
          else if (g.dx < -SWIPE_THRESHOLD) commitRef.current(-1);
          else if (Math.abs(g.dx) < 6 && Math.abs(g.dy) < 6) toggleFlipRef.current();
          else Animated.spring(pan, { toValue: { x: 0, y: 0 }, useNativeDriver: false, friction: 6 }).start();
        },
      }),
    [pan]
  );
  /* eslint-enable react-hooks/refs */

  const rotateZ = pan.x.interpolate({ inputRange: [-SCREEN_W, 0, SCREEN_W], outputRange: ['-14deg', '0deg', '14deg'] });
  const knowOpacity = pan.x.interpolate({ inputRange: [0, SWIPE_THRESHOLD], outputRange: [0, 1], extrapolate: 'clamp' });
  const againOpacity = pan.x.interpolate({ inputRange: [-SWIPE_THRESHOLD, 0], outputRange: [1, 0], extrapolate: 'clamp' });
  const nextScale = pan.x.interpolate({ inputRange: [-SCREEN_W, 0, SCREEN_W], outputRange: [1, 0.94, 1], extrapolate: 'clamp' });
  const frontRot = flip.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '180deg'] });
  const backRot = flip.interpolate({ inputRange: [0, 1], outputRange: ['180deg', '360deg'] });

  const upcoming = deck[pos + 1];

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={s.root}>
        <View style={s.orbA} />
        <View style={s.orbB} />
        <SafeAreaView style={{ flex: 1 }}>
          <View style={s.top}>
            <TouchableOpacity onPress={onClose} style={s.closeBtn}>
              <Text style={s.closeText}>✕</Text>
            </TouchableOpacity>
            <Text style={s.counter}>{finished ? 'Done' : `${pos + 1} / ${deck.length}`}</Text>
            <View style={{ width: 40 }} />
          </View>

          <View style={s.progressTrack}>
            <View style={[s.progressFill, { width: `${deck.length ? (pos / deck.length) * 100 : 0}%` }]} />
          </View>

          {!finished && current ? (
            <View style={s.stage}>
              {upcoming && (
                <Animated.View style={[s.card, s.cardBehind, { transform: [{ scale: nextScale }] }]}>
                  <BlurView intensity={40} tint="dark" style={StyleSheet.absoluteFill} />
                </Animated.View>
              )}

              <Animated.View
                {...responder.panHandlers}
                style={[s.card, { transform: [{ translateX: pan.x }, { translateY: pan.y }, { rotate: rotateZ }] }]}
              >
                <Animated.View style={[s.face, { transform: [{ perspective: 900 }, { rotateY: frontRot }] }]}>
                  <BlurView intensity={50} tint="dark" style={StyleSheet.absoluteFill} />
                  {!!current.image && <Image source={{ uri: current.image }} style={s.art} resizeMode="contain" />}
                  <Text style={s.front}>{current.front}</Text>
                  <Text style={s.hint}>Tap to flip</Text>
                </Animated.View>

                <Animated.View style={[s.face, { transform: [{ perspective: 900 }, { rotateY: backRot }] }]}>
                  <BlurView intensity={50} tint="dark" style={StyleSheet.absoluteFill} />
                  <Text style={s.meaning}>{current.back}</Text>
                  {!!current.bn && <Text style={s.bn}>{current.bn}</Text>}
                  {!!current.example && <Text style={s.example}>{current.example}</Text>}
                </Animated.View>

                <Animated.View pointerEvents="none" style={[s.stamp, s.stampKnow, { opacity: knowOpacity }]}>
                  <Text style={[s.stampText, { color: '#34D399' }]}>KNOW</Text>
                </Animated.View>
                <Animated.View pointerEvents="none" style={[s.stamp, s.stampAgain, { opacity: againOpacity }]}>
                  <Text style={[s.stampText, { color: '#FB7185' }]}>AGAIN</Text>
                </Animated.View>
              </Animated.View>
            </View>
          ) : (
            <View style={s.stage}>
              <Text style={s.doneEmoji}>🎉</Text>
              <Text style={s.doneTitle}>
                {known} / {deck.length} known
              </Text>
              <Text style={s.doneSub}>
                {missed.length ? `${missed.length} cards need another look.` : 'Perfect round — nothing missed!'}
              </Text>
              {missed.length > 0 && (
                <TouchableOpacity style={s.primary} onPress={() => reset(missed)}>
                  <Text style={s.primaryText}>Review missed cards</Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity style={s.ghost} onPress={onClose}>
                <Text style={s.ghostText}>Close</Text>
              </TouchableOpacity>
            </View>
          )}

          {!finished && (
            <View style={s.actions}>
              <TouchableOpacity style={[s.actionBtn, { borderColor: '#FB7185' }]} onPress={() => commitRef.current(-1)}>
                <Text style={[s.actionText, { color: '#FB7185' }]}>← Again</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[s.actionBtn, { borderColor: '#34D399' }]} onPress={() => commitRef.current(1)}>
                <Text style={[s.actionText, { color: '#34D399' }]}>Know →</Text>
              </TouchableOpacity>
            </View>
          )}
        </SafeAreaView>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#07101C' },
  orbA: { position: 'absolute', top: -80, left: -80, width: 300, height: 300, borderRadius: 150, backgroundColor: 'rgba(56,189,248,0.22)' },
  orbB: { position: 'absolute', bottom: -60, right: -90, width: 320, height: 320, borderRadius: 160, backgroundColor: 'rgba(139,92,246,0.22)' },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 8 },
  closeBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center' },
  closeText: { color: '#F8FAFC', fontSize: 16, fontWeight: '700' },
  counter: { color: '#F8FAFC', fontWeight: '700', fontSize: 15 },
  progressTrack: { height: 4, marginHorizontal: 24, marginTop: 12, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.12)', overflow: 'hidden' },
  progressFill: { height: 4, borderRadius: 2, backgroundColor: '#38BDF8' },
  stage: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  card: { width: CARD_W, height: CARD_H },
  cardBehind: { position: 'absolute', borderRadius: 32, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(255,255,255,0.15)', backgroundColor: 'rgba(255,255,255,0.06)' },
  face: { ...StyleSheet.absoluteFill, borderRadius: 32, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(255,255,255,0.28)', backgroundColor: 'rgba(255,255,255,0.08)', alignItems: 'center', justifyContent: 'center', padding: 24, backfaceVisibility: 'hidden' },
  art: { width: 96, height: 96, marginBottom: 12 },
  front: { color: '#F8FAFC', fontSize: 44, fontWeight: '800', textAlign: 'center' },
  hint: { position: 'absolute', bottom: 18, color: 'rgba(248,250,252,0.5)', fontSize: 12 },
  meaning: { color: '#F8FAFC', fontSize: 28, fontWeight: '800', textAlign: 'center' },
  bn: { color: '#5EEAD4', fontSize: 20, marginTop: 8, textAlign: 'center' },
  example: { color: 'rgba(248,250,252,0.7)', fontSize: 15, marginTop: 18, textAlign: 'center', lineHeight: 22 },
  stamp: { position: 'absolute', top: 28, borderWidth: 3, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 4 },
  stampKnow: { left: 24, borderColor: '#34D399', transform: [{ rotate: '-12deg' }] },
  stampAgain: { right: 24, borderColor: '#FB7185', transform: [{ rotate: '12deg' }] },
  stampText: { fontSize: 22, fontWeight: '900', letterSpacing: 2 },
  actions: { flexDirection: 'row', justifyContent: 'center', gap: 16, paddingBottom: 24, paddingHorizontal: 24 },
  actionBtn: { flex: 1, paddingVertical: 14, borderRadius: 24, borderWidth: 1.5, alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.06)' },
  actionText: { fontWeight: '800', fontSize: 16 },
  doneEmoji: { fontSize: 56 },
  doneTitle: { color: '#F8FAFC', fontSize: 30, fontWeight: '800', marginTop: 8 },
  doneSub: { color: 'rgba(248,250,252,0.7)', marginTop: 6, marginBottom: 24 },
  primary: { backgroundColor: '#38BDF8', paddingVertical: 14, paddingHorizontal: 28, borderRadius: 24, marginBottom: 12 },
  primaryText: { color: '#062438', fontWeight: '800', fontSize: 16 },
  ghost: { paddingVertical: 12, paddingHorizontal: 24 },
  ghostText: { color: '#F8FAFC', fontWeight: '700' },
});
