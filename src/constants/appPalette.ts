export type JLPTLevel = 'N5' | 'N4' | 'N3' | 'N2' | 'N1';
export type ThemeMode = 'paper' | 'indigo' | 'dark';

export interface AppPalette {
  mode: ThemeMode;
  isDark: boolean;
  bg: string;
  blobA: string;
  blobB: string;
  card: string;
  cardMuted: string;
  text: string;
  subtext: string;
  border: string;
  accent: string;
  accentText: string;
  badgeBg: string;
  badgeText: string;
  glassBg: string;
  glassPill: string;
  glassBorder: string;
}

export function getAppPalette(theme: ThemeMode): AppPalette {
  if (theme === 'dark') {
    return {
      mode: 'dark',
      isDark: true,
      bg: '#08111E',
      blobA: 'rgba(56, 189, 248, 0.08)',
      blobB: 'rgba(99, 102, 241, 0.08)',
      card: '#101D30',
      cardMuted: '#162740',
      text: '#F8FAFC',
      subtext: '#94A3B8',
      border: 'rgba(148, 163, 184, 0.22)',
      accent: '#38BDF8',
      accentText: '#062438',
      badgeBg: 'rgba(20, 184, 166, 0.2)',
      badgeText: '#5EEAD4',
      glassBg: 'rgba(15, 26, 44, 0.90)',
      glassPill: 'rgba(56, 189, 248, 0.2)',
      glassBorder: 'rgba(186, 230, 253, 0.3)',
    };
  }
  if (theme === 'indigo') {
    return {
      mode: 'indigo',
      isDark: false,
      bg: '#EEF2FF',
      blobA: 'rgba(79, 70, 229, 0.10)',
      blobB: 'rgba(56, 189, 248, 0.10)',
      card: '#FFFFFF',
      cardMuted: '#E0E7FF',
      text: '#1E1B4B',
      subtext: '#4338CA',
      border: 'rgba(79, 70, 229, 0.2)',
      accent: '#4F46E5',
      accentText: '#FFFFFF',
      badgeBg: 'rgba(79, 70, 229, 0.14)',
      badgeText: '#3730A3',
      glassBg: 'rgba(255, 255, 255, 0.90)',
      glassPill: 'rgba(79, 70, 229, 0.15)',
      glassBorder: 'rgba(199, 210, 254, 0.9)',
    };
  }
  return {
    mode: 'paper',
    isDark: false,
    bg: '#F8FAFC',
    blobA: 'rgba(37, 99, 235, 0.08)',
    blobB: 'rgba(139, 92, 246, 0.08)',
    card: '#FFFFFF',
    cardMuted: '#F1F5F9',
    text: '#0F172A',
    subtext: '#64748B',
    border: 'rgba(15, 23, 42, 0.12)',
    accent: '#2563EB',
    accentText: '#FFFFFF',
    badgeBg: 'rgba(22, 163, 74, 0.14)',
    badgeText: '#166534',
    glassBg: 'rgba(255, 255, 255, 0.92)',
    glassPill: 'rgba(37, 99, 235, 0.14)',
    glassBorder: 'rgba(226, 232, 240, 0.95)',
  };
}