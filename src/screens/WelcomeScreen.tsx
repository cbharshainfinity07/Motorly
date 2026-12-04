import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Image, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../components/Typography';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PrimaryButton } from '../components/UI';
import { typeface } from '../theme';
import { useThemeMode } from '../themeContext';

const features = [
  { icon: 'build-outline', label: 'Keep service history and reminders together' },
  { icon: 'repeat-outline', label: 'Follow up on odd sounds with Drive Recheck' },
  { icon: 'lock-closed-outline', label: 'Keep records on your phone and export anytime' }
] as const;

export function WelcomeScreen({ busy, error, onStart }: { busy: boolean; error: boolean; onStart: () => void }) {
  const { colors } = useThemeMode();
  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.page}>
          <View style={styles.hero}>
            <Image accessibilityIgnoresInvertColors accessible={false} source={require('../../assets/motorly-mark.png')} style={styles.mark} />
            <Text style={[styles.wordmark, { color: colors.text }]}>Motorly</Text>
          </View>
          <View style={styles.copy}>
            <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>Your car’s service history starts here.</Text>
            <View>
              {features.map(({ icon, label }) => (
                <View key={icon} style={[styles.feature, { borderColor: colors.border }]}>
                  <Ionicons name={icon} size={20} color={colors.accent} />
                  <Text style={[styles.label, { color: colors.text }]}>{label}</Text>
                </View>
              ))}
            </View>
          </View>
          <View style={styles.actions}>
            {error && <Text accessibilityRole="alert" style={{ color: colors.warning }}>Couldn’t save your setup. Try again.</Text>}
            <PrimaryButton label={busy ? 'Opening garage…' : 'Open my garage'} icon="arrow-forward-outline" onPress={onStart} disabled={busy} />
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { flexGrow: 1, padding: 22 },
  page: { flex: 1, width: '100%', maxWidth: 480, alignSelf: 'center', gap: 36 },
  hero: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  mark: { width: 45, height: 45, borderRadius: 8, backgroundColor: '#23221F' },
  wordmark: { fontFamily: typeface.display, fontSize: 30, letterSpacing: -0.9 },
  copy: { gap: 27 },
  title: { fontFamily: typeface.display, fontSize: 46, letterSpacing: -2.7, lineHeight: 48 },
  feature: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 49, paddingVertical: 8, borderTopWidth: 1 },
  label: { fontSize: 15, lineHeight: 21, flex: 1 },
  actions: { marginTop: 'auto', gap: 8 }
});
