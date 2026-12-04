import { DarkTheme, DefaultTheme, Theme } from '@react-navigation/native';

export const typeface = {
  display: 'SpaceGrotesk_700Bold',
  data: 'SpaceGrotesk_500Medium',
  body: 'Manrope_400Regular',
  bodyStrong: 'Manrope_600SemiBold',
  bodyBold: 'Manrope_700Bold'
};

export const appFonts = {
  [typeface.display]: require('@expo-google-fonts/space-grotesk/700Bold/SpaceGrotesk_700Bold.ttf'),
  [typeface.data]: require('@expo-google-fonts/space-grotesk/500Medium/SpaceGrotesk_500Medium.ttf'),
  [typeface.body]: require('@expo-google-fonts/manrope/400Regular/Manrope_400Regular.ttf'),
  [typeface.bodyStrong]: require('@expo-google-fonts/manrope/600SemiBold/Manrope_600SemiBold.ttf'),
  [typeface.bodyBold]: require('@expo-google-fonts/manrope/700Bold/Manrope_700Bold.ttf')
};

export type AppColors = {
  bg: string;
  surface: string;
  surface2: string;
  text: string;
  muted: string;
  border: string;
  inverted: string;
  accent: string;
  onAccent: string;
  warning: string;
};

export const lightColors: AppColors = {
  bg: '#F6F3EC',
  surface: '#FCFAF5',
  surface2: '#EDE7DB',
  text: '#23221F',
  muted: '#635B51',
  border: '#D7CFC0',
  inverted: '#F8F7EF',
  accent: '#265648',
  onAccent: '#FFFFFF',
  warning: '#982F23'
};

export const darkColors: AppColors = {
  bg: '#211F1C',
  surface: '#292623',
  surface2: '#37312B',
  text: '#F0F1E7',
  muted: '#C3B9AA',
  border: '#524940',
  inverted: '#1C231F',
  accent: '#A7D9C1',
  onAccent: '#152A21',
  warning: '#F0AA79'
};

export const instrument = {
  panel: '#20392F',
  well: '#172A23',
  bright: '#F2F3E6',
  muted: '#B6CDBB',
  edge: '#41594D'
};

export const navTheme = (dark: boolean): Theme => {
  const base = dark ? DarkTheme : DefaultTheme;
  const c = dark ? darkColors : lightColors;
  return {
    ...base,
    dark,
    colors: {
      ...base.colors,
      primary: c.accent,
      background: c.bg,
      card: c.surface,
      text: c.text,
      border: c.border,
      notification: c.accent
    }
  };
};

export const money = (value: number) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(value);

export const shortDate = (iso: string) =>
  new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(iso));
