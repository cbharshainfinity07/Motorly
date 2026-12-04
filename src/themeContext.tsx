import * as SecureStore from 'expo-secure-store';
import React, { createContext, PropsWithChildren, useContext, useEffect, useMemo, useState } from 'react';
import { useColorScheme } from 'react-native';
import { AppColors, darkColors, lightColors } from './theme';

export type ThemePreference = 'system' | 'light' | 'dark';
type ThemeValue = { preference: ThemePreference; dark: boolean; colors: AppColors; setPreference: (value: ThemePreference) => void };
const Context = createContext<ThemeValue | null>(null);

export function ThemeModeProvider({ children }: PropsWithChildren) {
  const system = useColorScheme();
  const [preference, setPreferenceState] = useState<ThemePreference>('system');
  useEffect(() => { SecureStore.getItemAsync('themePreference').then(value => value && setPreferenceState(value as ThemePreference)); }, []);
  const setPreference = (value: ThemePreference) => { setPreferenceState(value); void SecureStore.setItemAsync('themePreference', value); };
  const dark = preference === 'dark' || (preference === 'system' && system === 'dark');
  const value = useMemo(() => ({ preference, dark, colors: dark ? darkColors : lightColors, setPreference }), [preference, dark]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useThemeMode() {
  const value = useContext(Context);
  if (!value) throw new Error('useThemeMode must be inside ThemeModeProvider');
  return value;
}
