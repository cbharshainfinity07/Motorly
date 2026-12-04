import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../components/Typography';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PrimaryButton } from '../components/UI';
import { useSecurity } from '../security';
import { typeface } from '../theme';
import { useThemeMode } from '../themeContext';

const keypad = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  [null, '0', 'delete']
] as const;

export function LockScreen() {
  const { colors } = useThemeMode();
  const {
    loading,
    unlockWithPin,
    unlockWithBiometrics,
    biometricAvailable,
    storageUnavailable,
    pinRetryAt,
    retryStorage
  } = useSecurity();
  const digits = useRef('');
  const inFlight = useRef(false);
  const [length, setLength] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [clock, setClock] = useState(Date.now);
  const retryIn = Math.max(0, Math.ceil((pinRetryAt - clock) / 1000));
  const lockedOut = retryIn > 0;
  const status = lockedOut ? `Too many tries. Try again in ${retryIn} s.` : error;

  useEffect(() => {
    if (!pinRetryAt) return;
    setClock(Date.now());
    const timer = setInterval(() => {
      const now = Date.now();
      setClock(now);
      if (now >= pinRetryAt) clearInterval(timer);
    }, 1000);
    return () => clearInterval(timer);
  }, [pinRetryAt]);

  const enterDigit = async (digit: string) => {
    if (inFlight.current || Date.now() < pinRetryAt) return;
    digits.current += digit;
    setLength(digits.current.length);
    setError('');
    if (digits.current.length < 4) return;

    inFlight.current = true;
    setBusy(true);
    const pin = digits.current;
    digits.current = '';
    try {
      const result = await unlockWithPin(pin);
      if (result === 'incorrect') setError('Incorrect PIN. Try again.');
      if (result === 'unavailable') {
        setError(biometricAvailable ? 'Could not read your PIN. Try biometrics.' : 'Could not read your PIN. Try again.');
      }
    } finally {
      setLength(0);
      setBusy(false);
      inFlight.current = false;
    }
  };

  const eraseDigit = () => {
    if (inFlight.current) return;
    digits.current = digits.current.slice(0, -1);
    setLength(digits.current.length);
    setError('');
  };

  const useBiometrics = async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError('');
    try {
      const authenticated = await unlockWithBiometrics();
      if (!authenticated) setError('Biometric unlock didn’t finish. Enter your PIN.');
    } finally {
      setBusy(false);
      inFlight.current = false;
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]}>
      <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
        <View style={[styles.masthead, { borderColor: colors.border }]}>
          <Text style={[styles.brand, { color: colors.text }]}>Motorly</Text>
          <Ionicons accessible={false} name="lock-closed-outline" size={18} color={colors.muted} />
        </View>
        <View style={styles.body}>
          {storageUnavailable ? (
            <View style={styles.panel}>
              <Text accessibilityRole="header" style={[styles.heading, { color: colors.text }]}>Unlock unavailable</Text>
              <Text accessibilityLiveRegion="polite" style={[styles.unavailable, { color: colors.muted }]}>
                Motorly couldn’t open your device’s secure storage.
              </Text>
              <PrimaryButton
                label={loading ? 'Checking…' : 'Try again'}
                onPress={() => void retryStorage()}
                disabled={loading}
              />
            </View>
          ) : (
            <View style={styles.panel}>
              <Text accessibilityRole="header" style={[styles.heading, { color: colors.text }]}>Enter PIN</Text>
              <View
                accessible
                accessibilityLabel={`${length} of 4 digits entered`}
                style={styles.slots}
              >
                {[0, 1, 2, 3].map(index => (
                  <View key={index} style={[
                    styles.slot,
                    { borderBottomColor: length === index ? colors.accent : colors.border }
                  ]}>
                    {index < length ? <View style={[styles.dot, { backgroundColor: colors.text }]} /> : null}
                  </View>
                ))}
              </View>
              <View style={styles.status}>
                {status ? <Text accessibilityLiveRegion={lockedOut ? 'none' : 'polite'} style={[styles.error, { color: colors.warning }]}>{status}</Text> : null}
              </View>
              <View style={[styles.keypad, { borderColor: colors.border }]}>
                {keypad.map((row, rowIndex) => (
                  <View style={[styles.row, { borderColor: colors.border }]} key={rowIndex}>
                    {row.map((key, column) => {
                      if (key === null) return <View key="blank" style={[styles.key, styles.separator, { borderColor: colors.border }]} />;
                      const isDelete = key === 'delete';
                      const disabled = busy || lockedOut || (isDelete && length === 0);
                      return (
                        <Pressable
                          key={key}
                          accessibilityRole="button"
                          accessibilityLabel={isDelete ? 'Delete last digit' : key}
                          disabled={disabled}
                          onPress={isDelete ? eraseDigit : () => void enterDigit(key)}
                          style={({ pressed }) => [
                            styles.key,
                            column < 2 ? styles.separator : null,
                            { borderColor: colors.border, backgroundColor: pressed ? colors.surface2 : 'transparent', opacity: disabled ? 0.46 : 1 }
                          ]}
                        >
                          {isDelete ? <Ionicons name="backspace-outline" size={22} color={colors.text} />
                            : <Text style={[styles.keyText, { color: colors.text }]}>{key}</Text>}
                        </Pressable>
                      );
                    })}
                  </View>
                ))}
              </View>
              {biometricAvailable ? (
                <Pressable
                  accessibilityRole="button"
                  disabled={busy}
                  onPress={() => void useBiometrics()}
                  style={({ pressed }) => [
                    styles.biometricButton,
                    { backgroundColor: pressed ? colors.surface2 : 'transparent', opacity: busy ? 0.46 : 1 }
                  ]}
                >
                  <Text style={[styles.biometricText, { color: colors.accent }]}>Use device biometrics</Text>
                </Pressable>
              ) : null}
            </View>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  page: { flexGrow: 1, width: '100%', maxWidth: 480, alignSelf: 'center', paddingHorizontal: 24 },
  masthead: { minHeight: 62, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brand: { fontFamily: typeface.display, fontSize: 26, letterSpacing: -0.7 },
  body: { flex: 1, justifyContent: 'center', paddingVertical: 28 },
  panel: { width: '100%', maxWidth: 320, alignSelf: 'center' },
  heading: { fontFamily: typeface.display, fontSize: 41, letterSpacing: -1.35, marginBottom: 13 },
  slots: { flexDirection: 'row', gap: 7, alignSelf: 'flex-start' },
  slot: { width: 33, height: 34, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 2 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  status: { minHeight: 42, justifyContent: 'center', paddingVertical: 6 },
  error: { fontSize: 13, lineHeight: 18, fontWeight: '600' },
  keypad: { borderWidth: StyleSheet.hairlineWidth, borderBottomWidth: 0 },
  row: { flexDirection: 'row', borderBottomWidth: StyleSheet.hairlineWidth },
  key: { flex: 1, minHeight: 56, alignItems: 'center', justifyContent: 'center' },
  separator: { borderRightWidth: StyleSheet.hairlineWidth },
  keyText: { fontFamily: typeface.data, fontSize: 21, fontVariant: ['tabular-nums'] },
  biometricButton: { minHeight: 48, justifyContent: 'center', alignItems: 'flex-start', marginTop: 9 },
  biometricText: { fontSize: 14, fontWeight: '600' },
  unavailable: { fontSize: 15, lineHeight: 22, marginBottom: 22 }
});
