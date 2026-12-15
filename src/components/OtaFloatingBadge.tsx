import * as Updates from 'expo-updates';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';

export function OtaFloatingBadge() {
  const [checking, setChecking] = useState(false);

  const checkOta = async () => {
    if (__DEV__) {
      Alert.alert('Dev Mode', 'OTA checks only run in installed .ipa builds.');
      return;
    }
    if (!Updates.isEnabled) {
      Alert.alert('OTA Disabled', 'Rebuild .ipa once if expo-updates is not active.');
      return;
    }
    try {
      setChecking(true);
      const res = await Updates.checkForUpdateAsync();
      if (!res.isAvailable) {
        Alert.alert(
          'Up to Date',
          `Runtime: ${Updates.runtimeVersion ?? '1.0.0'}\nChannel: ${Updates.channel ?? 'production'}`
        );
        return;
      }
      await Updates.fetchUpdateAsync();
      Alert.alert('Update Downloaded', 'Restarting JLPTMaster with latest update...');
      await Updates.reloadAsync();
    } catch (e) {
      Alert.alert('OTA Error', e instanceof Error ? e.message : String(e));
    } finally {
      setChecking(false);
    }
  };

  return (
    <View pointerEvents="box-none" style={styles.wrap}>
      <Pressable onPress={checkOta} disabled={checking} style={styles.pill}>
        <Text style={styles.txt}>{checking ? '⟳ OTA...' : '⟳ OTA'}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    top: 52,
    right: 14,
    zIndex: 9999,
  },
  pill: {
    backgroundColor: 'rgba(15, 23, 42, 0.78)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.35)',
  },
  txt: {
    color: '#F8FAFC',
    fontSize: 11,
    fontWeight: '700',
  },
});