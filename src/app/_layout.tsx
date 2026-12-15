import { DarkTheme, DefaultTheme, ThemeProvider } from '@react-navigation/native';
import { useColorScheme, View } from 'react-native';

import AppTabs from '@/components/app-tabs';
import { OtaFloatingBadge } from '../components/OtaFloatingBadge';

export default function TabLayout() {
  const colorScheme = useColorScheme();

  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <View style={{ flex: 1 }}>
        <AppTabs />
        <OtaFloatingBadge />
      </View>
    </ThemeProvider>
  );
}