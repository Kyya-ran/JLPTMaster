import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Updates from 'expo-updates';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Animated,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';

import RestoredCurriculumApp from '../components/RestoredCurriculumApp';
import { APP_META } from '../constants/appMeta';
import { getAppPalette, JLPTLevel, ThemeMode } from '../constants/appPalette';

type ShellView = 'home' | 'study' | 'settings';

interface HubPrefs {
  level: JLPTLevel;
  theme: ThemeMode;
  defaultStartOnHome: boolean;
}

const HUB_PREFS_KEY = '@jlptmaster/hub_prefs_v2';
const IDLE_HIDE_MS = 5000;

const DEFAULT_PREFS: HubPrefs = {
  level: 'N5',
  theme: 'dark',
  defaultStartOnHome: true,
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
  const [readingOnly, setReadingOnly] = useState<boolean>(false);
  const [checkingOta, setCheckingOta] = useState(false);
  const [otaStatus, setOtaStatus] = useState<string>(
    `${APP_META.japaneseName} ${APP_META.versionLabel} · Runtime: ${
      Updates.runtimeVersion ?? '1.0.0'
    } · Channel: ${Updates.channel ?? 'production'}`
  );

  const lastScrollY = useRef(0);
  const isShrunkRef = useRef(false);
  const idleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const chromeSpring = useRef(new Animated.Value(1)).current; // 1 = expanded, 0 = shrunk

  const setChromeExpanded = useCallback(
    (expanded: boolean) => {
      const nextShrunk = !expanded;
      if (isShrunkRef.current === nextShrunk) return;
      isShrunkRef.current = nextShrunk;
      Animated.spring(chromeSpring, {
        toValue: expanded ? 1 : 0,
        damping: 20,
        stiffness: 150,
        mass: 0.9,
        useNativeDriver: false,
      }).start();
    },
    [chromeSpring]
  );

  const wakeChrome = useCallback(() => {
    setReadingOnly(false);
    setChromeExpanded(true);
    if (idleTimer.current) {
      clearTimeout(idleTimer.current);
    }
    idleTimer.current = setTimeout(() => {
      setChromeExpanded(false);
      setReadingOnly(true);
    }, IDLE_HIDE_MS);
  }, [setChromeExpanded]);

  useEffect(() => {
    wakeChrome();
    return () => {
      if (idleTimer.current) clearTimeout(idleTimer.current);
    };
  }, [wakeChrome, view]);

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

    if (y > 28 && diff > 3) {
      setChromeExpanded(false);
    } else if (diff < -5 || y <= 10) {
      setChromeExpanded(true);
    }

    if (idleTimer.current) clearTimeout(idleTimer.current);
    idleTimer.current = setTimeout(() => {
      setChromeExpanded(false);
      setReadingOnly(true);
    }, IDLE_HIDE_MS);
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
        `isEnabled: ${String(Updates.isEnabled)}`,
        `runtimeVersion: ${Updates.runtimeVersion ?? '1.0.0'}`,
        `channel: ${Updates.channel ?? 'production'}`,
        `updateId: ${Updates.updateId ?? 'embedded'}`,
      ].join('\n')
    );
  };

  const topBarHeight = chromeSpring.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 102],
  });

  const topBarOpacity = chromeSpring.interpolate({
    inputRange: [0, 0.4, 1],
    outputRange: [0, 0.15, 1],
  });

  const deckScale = chromeSpring.interpolate({
    inputRange: [0, 1],
    outputRange: [0.82, 1],
  });

  const deckBottom = chromeSpring.interpolate({
    inputRange: [0, 1],
    outputRange: [26, 38],
  });

  const deckOpacity = chromeSpring.interpolate({
    inputRange: [0, 1],
    outputRange: [0.76, 0.96],
  });

  const hideAllOverlay = view === 'study' && readingOnly;

  return (
    <View
      onTouchStart={wakeChrome}
      style={[styles.fullScreenRoot, { backgroundColor: palette.bg }]}
    >
      <StatusBar
        translucent
        backgroundColor="transparent"
        barStyle={prefs.theme === 'dark' ? 'light-content' : 'dark-content'}
      />

      {/* Smooth Collapsing Top Bar Below Dynamic Island */}
      {!hideAllOverlay && (
        <Animated.View
          style={[
            styles.safariTopBar,
            {
              height: topBarHeight,
              opacity: topBarOpacity,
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
              {view === 'study' && (
                <Pressable
                  onPress={() => {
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

      {/* Minimal Floating Pill When Idle in Study Mode */}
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

      {/* Main Content */}
      {view === 'study' ? (
        <View
          style={[
            styles.fullBleedStudy,
            {
              backgroundColor: palette.bg,
              paddingTop: hideAllOverlay ? 88 : 0,
              paddingBottom: hideAllOverlay ? 16 : 86,
            },
          ]}
        >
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
                  Full-bleed workspace for {APP_META.japaneseName} ({APP_META.versionLabel}). Bars
                  glide smoothly on scroll and fade out when idle so your study content stays
                  clear.
                </Text>
              </View>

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

      {/* Detached Floating Liquid Glass Pill (Spring-Animated, Not Footer-Anchored) */}
      {!hideAllOverlay && (
        <Animated.View
          style={[
            styles.floatingLiquidPill,
            {
              bottom: deckBottom,
              opacity: deckOpacity,
              transform: [{ scale: deckScale }],
              backgroundColor: palette.glassBg,
              borderColor: palette.glassBorder,
            },
          ]}
        >
          {(
            [
              { key: 'home', label: 'Home' },
              { key: 'study', label: `${prefs.level}` },
              { key: 'settings', label: 'Settings' },
            ] as { key: ShellView; label: string }[]
          ).map((tab) => {
            const focused = view === tab.key;
            return (
              <Pressable
                key={tab.key}
                onPress={() => {
                  wakeChrome();
                  setView(tab.key);
                }}
                style={[
                  styles.glassPillBtn,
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
  safariTopBar: {
    width: '100%',
    overflow: 'hidden',
    borderBottomWidth: 1,
    justifyContent: 'flex-end',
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
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 5,
    gap: 4,
    shadowColor: '#020617',
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.42,
    shadowRadius: 24,
    elevation: 12,
  },
  glassPillBtn: {
    paddingHorizontal: 15,
    paddingVertical: 8,
    borderRadius: 999,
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