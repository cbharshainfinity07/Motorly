import React from 'react';
import { StyleSheet, Text as NativeText, TextInput as NativeTextInput } from 'react-native';
import type { TextInputProps, TextProps, TextStyle } from 'react-native';
import { typeface } from '../theme';

function fontStyle(style: TextStyle | null | undefined): TextStyle {
  const weight = Number(style?.fontWeight);
  const family = style?.fontFamily ?? (
    weight >= 700 || style?.fontWeight === 'bold' ? typeface.bodyBold :
    weight >= 500 ? typeface.bodyStrong : typeface.body
  );
  return { fontFamily: family, fontWeight: 'normal' };
}

export function Text({ style, ...props }: TextProps) {
  return <NativeText {...props} style={[style, fontStyle(StyleSheet.flatten(style))]} />;
}

export function TextInput({ style, ...props }: TextInputProps) {
  return <NativeTextInput {...props} style={[style, fontStyle(StyleSheet.flatten(style))]} />;
}
