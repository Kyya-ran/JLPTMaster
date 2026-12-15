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

import RestoredCurriculumApp, {
  setCurriculumPalette,
} from '../components/RestoredCurriculumApp';
import { getAppPalette, JLPTLevel, ThemeMode } from '../constants/appPalette';

type ShellView = 'home' | 'study' | 'settings';

interface HubPrefs {
  level: JLPTLevel;
  theme: ThemeMode;
  defaultStartOnHome: boolean;
}

const HUB_PREFS_KEY = '@jlptmaster/hub_prefs_v2';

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
  const [checkingOta, setCheckingOta] = useState(false);
  const [otaStatus, setOtaStatus] = useState<string>(
    `Runtime: ${Updates.runtimeVersion ?? '1.0.0'} · Channel: ${Updates.channel ?? 'production'}`
  );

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

  const palette = useMemo(() => {
    const p = getAppPalette(prefs.theme);
    setCurriculumPalette(p);
    return p;
  }, [prefs.theme]);

  const activeLevelObj = LEVELS.find((l) => l.id === prefs.level) ?? LEVELS[0];

  const handleCheckOta = async () => {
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
        const msg = `Up to date (runtime: ${Updates.runtimeVersion ?? '1.0.0'}, channel: ${
          Updates.channel ?? 'production'
        })`;
        setOtaStatus(msg);
        Alert.alert('Already Up to Date', msg);
        return;
      }
      setOtaStatus('Downloading update...');
      await Updates.fetchUpdateAsync();
      Alert.alert('Update Downloaded', 'Restarting JLPTMaster to apply update...');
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
    Alert.alert(
      'Build & OTA Diagnostics',
      [
        `isEnabled: ${String(Updates.isEnabled)}`,
        `runtimeVersion: ${Updates.runtimeVersion ?? '1.0.0'}`,
        `channel: ${Updates.channel ?? 'production'}`,
        `updateId: ${Updates.updateId ?? 'embedded'}`,
      ].join('\n')
    );
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: palette.bg }]}>
      <View style={[styles.container, { backgroundColor: palette.bg }]}>
        {/* Unified Top Header Across Home, Lessons & Settings */}
        <View style={[styles.topBar, { backgroundColor: palette.bg }]}>
          <View style={[styles.pillBadge, { backgroundColor: palette.badgeBg }]}>
            <Text style={[styles.pillBadgeText, { color: palette.badgeText }]}>
              JLPT {prefs.level} · {prefs.theme.toUpperCase()} THEME
            </Text>
          </View>

          <Pressable
            onPress={() => setView(view === 'settings' ? 'home' : 'settings')}
            style={[
              styles.headerButton,
              {
                backgroundColor: view === 'settings' ? palette.accent : palette.card,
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
              {view === 'settings' ? 'Done' : 'Settings & OTA'}
            </Text>
          </Pressable>
        </View>

        {/* Main Body: Either Study Suite (themed!) or Home / Settings */}
        {view === 'study' ? (
          <View style={[styles.studyBodyWrap, { backgroundColor: palette.bg }]}>
            <RestoredCurriculumApp key={`${prefs.theme}-${prefs.level}`} />
          </View>
        ) : (
          <ScrollView
            style={styles.scrollView}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
          >
            {view === 'home' ? (
              <>
                <Text style={[styles.pageTitle, { color: palette.text }]}>JLPTMaster Home</Text>
                <Text style={[styles.pageSubtitle, { color: palette.subtext }]}>
                  Select your JLPT track, customize themes, and launch your full Kana, Vocab,
                  Pronunciation, Translate, Quiz & AI suite.
                </Text>

                {/* Level Picker Card */}
                <View
                  style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border }]}
                >
                  <Text style={[styles.sectionTitle, { color: palette.text }]}>
                    Choose JLPT Level
                  </Text>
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

                  <View
                    style={[
                      styles.levelSummaryBox,
                      { backgroundColor: palette.cardMuted, borderColor: palette.border },
                    ]}
                  >
                    <Text style={[styles.levelSummaryStatus, { color: palette.accent }]}>
                      {prefs.level} · {activeLevelObj.status}
                    </Text>
                    <Text style={[styles.cardMutedText, { color: palette.subtext }]}>
                      {activeLevelObj.desc}
                    </Text>
                  </View>
                </View>

                {/* Launch Full Curriculum Engine Card */}
                <View
                  style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border }]}
                >
                  <Text style={[styles.sectionTitle, { color: palette.text }]}>
                    Full Study Suite (Unified Theme)
                  </Text>
                  <Text style={[styles.cardMutedText, { color: palette.subtext }]}>
                    Opens your complete Lessons, Kana tables, Audio Pronunciation, Floating
                    Translate Button, Kanji, Grammar, Shuffled Quizzes, and AI Sensei styled in your
                    active theme.
                  </Text>

                  <Pressable
                    onPress={() => setView('study')}
                    style={[styles.primaryBtn, { backgroundColor: palette.accent }]}
                  >
                    <Text style={[styles.primaryBtnText, { color: palette.accentText }]}>
                      Enter {prefs.level} Lessons →
                    </Text>
                  </Pressable>
                </View>

                {/* Quick Theme Switcher right on Home */}
                <View
                  style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border }]}
                >
                  <Text style={[styles.sectionTitle, { color: palette.text }]}>Quick Appearance</Text>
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
                <Text style={[styles.pageTitle, { color: palette.text }]}>
                  Appearance & OTA Settings
                </Text>
                <Text style={[styles.pageSubtitle, { color: palette.subtext }]}>
                  Personalize your JLPTMaster theme across Home and Lessons, and manage OTA updates.
                </Text>

                {/* Appearance Theme */}
                <View
                  style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border }]}
                >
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

                  <View
                    style={[
                      styles.switchRow,
                      styles.switchRowDivider,
                      { borderTopColor: palette.border },
                    ]}
                  >
                    <View style={styles.switchLabelWrap}>
                      <Text style={[styles.switchTitle, { color: palette.text }]}>
                        Start App on Home Hub
                      </Text>
                      <Text style={[styles.cardMutedText, { color: palette.subtext }]}>
                        Turn off to jump straight into lessons on app launch
                      </Text>
                    </View>
                    <Switch
                      value={prefs.defaultStartOnHome}
                      onValueChange={(val) => savePrefs({ ...prefs, defaultStartOnHome: val })}
                    />
                  </View>
                </View>

                {/* Single Unified OTA Panel */}
                <View
                  style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border }]}
                >
                  <Text style={[styles.sectionTitle, { color: palette.text }]}>
                    Over-the-Air (OTA) Updates
                  </Text>
                  <Text style={[styles.cardMutedText, { color: palette.subtext }]}>
                    Enabled: {String(Updates.isEnabled)} · Runtime:{' '}
                    {Updates.runtimeVersion ?? '1.0.0'}
                  </Text>
                  <Text style={[styles.statusFootnote, { color: palette.subtext }]}>
                    {otaStatus}
                  </Text>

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

        {/* Persistent Floating Glass Deck Across ALL Pages (Home, Lessons & Settings) */}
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
              { key: 'home', label: 'Home Hub' },
              { key: 'study', label: `${prefs.level} Lessons` },
              { key: 'settings', label: 'Settings & OTA' },
            ] as { key: ShellView; label: string }[]
          ).map((tab) => {
            const focused = view === tab.key;
            return (
              <Pressable
                key={tab.key}
                onPress={() => setView(tab.key)}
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
  studyBodyWrap: {
    flex: 1,
    paddingBottom: 82,
  },
  scrollView: { flex: 1 },
  scrollContent: {
    padding: 16,
    paddingBottom: 112,
    gap: 14,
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
  card: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 15,
    gap: 10,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  cardMutedText: {
    fontSize: 13,
    lineHeight: 18,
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
  levelSummaryBox: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 11,
    gap: 4,
  },
  levelSummaryStatus: {
    fontSize: 12,
    fontWeight: '800',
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
    fontSize: 12,
    fontWeight: '600',
  },
  navLabelActive: {
    fontWeight: '800',
  },
});