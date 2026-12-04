import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleSheet, TextInputProps, View } from 'react-native';
import { Text, TextInput } from './Typography';
import { typeface } from '../theme';
import { useThemeMode } from '../themeContext';

export function ScreenTitle({ title, action }: { eyebrow?: string; title: string; action?: React.ReactNode }) {
  const { colors } = useThemeMode();
  return (
    <View style={styles.titleRow}>
      <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>{title}</Text>
      {action}
    </View>
  );
}

export function IconButton({ icon, onPress, filled = false, label }: {
  icon: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
  filled?: boolean;
  label?: string;
}) {
  const { colors } = useThemeMode();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label ?? icon.replace(/-outline$/, '').replace(/-/g, ' ')}
      onPress={onPress}
      style={({ pressed }) => [
        styles.iconButton,
        { backgroundColor: filled ? colors.accent : pressed ? colors.surface2 : 'transparent' }
      ]}
    >
      <Ionicons name={icon} size={21} color={filled ? colors.onAccent : colors.text} />
    </Pressable>
  );
}

export function PrimaryButton({ label, onPress, icon, disabled }: {
  label: string;
  onPress: () => void;
  icon?: keyof typeof Ionicons.glyphMap;
  disabled?: boolean;
}) {
  const { colors } = useThemeMode();
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.primary,
        { backgroundColor: disabled ? colors.surface2 : colors.accent, opacity: pressed ? 0.82 : 1 }
      ]}
    >
      {icon && <Ionicons name={icon} size={19} color={disabled ? colors.muted : colors.onAccent} />}
      <Text style={[styles.primaryText, { color: disabled ? colors.muted : colors.onAccent }]}>{label}</Text>
    </Pressable>
  );
}

export function Field({ label, style, ...props }: TextInputProps & { label: string }) {
  const { colors } = useThemeMode();
  return (
    <View style={styles.field}>
      <Text style={[styles.fieldLabel, { color: colors.muted }]}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={colors.muted}
        {...props}
        style={[styles.input, { color: colors.text, borderColor: colors.border }, style]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 22, paddingTop: 17, paddingBottom: 20 },
  title: { flex: 1, fontFamily: typeface.display, fontSize: 42, lineHeight: 48, letterSpacing: -1.3 },
  iconButton: { width: 44, height: 44, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
  primary: { minHeight: 50, borderRadius: 6, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 9 },
  primaryText: { fontSize: 15, fontWeight: '700' },
  field: { gap: 4 },
  fieldLabel: { fontSize: 13, fontWeight: '600' },
  input: { minHeight: 48, borderBottomWidth: 1, paddingHorizontal: 0, fontSize: 16 }
});
