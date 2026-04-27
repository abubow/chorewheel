import React from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet, ActivityIndicator,
  ViewStyle, TextStyle, StyleProp, Pressable,
} from 'react-native';
import { theme } from '../theme';

export function Card({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function H1({ children, style }: { children: React.ReactNode; style?: StyleProp<TextStyle> }) {
  return <Text style={[styles.h1, style]}>{children}</Text>;
}
export function H2({ children, style }: { children: React.ReactNode; style?: StyleProp<TextStyle> }) {
  return <Text style={[styles.h2, style]}>{children}</Text>;
}
export function H3({ children, style }: { children: React.ReactNode; style?: StyleProp<TextStyle> }) {
  return <Text style={[styles.h3, style]}>{children}</Text>;
}
export function Body({ children, style, dim }: { children: React.ReactNode; style?: StyleProp<TextStyle>; dim?: boolean }) {
  return <Text style={[styles.body, dim && { color: theme.colors.textDim }, style]}>{children}</Text>;
}
export function Caption({ children, style }: { children: React.ReactNode; style?: StyleProp<TextStyle> }) {
  return <Text style={[styles.caption, style]}>{children}</Text>;
}

type BtnProps = {
  title: string;
  onPress?: () => void;
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  icon?: string;
};
export function Button({ title, onPress, variant = 'primary', loading, disabled, style, icon }: BtnProps) {
  const bg =
    variant === 'primary' ? theme.colors.accent
    : variant === 'danger' ? theme.colors.danger
    : variant === 'secondary' ? theme.colors.bgInput
    : 'transparent';
  const fg =
    variant === 'ghost' ? theme.colors.textDim
    : variant === 'secondary' ? theme.colors.text
    : '#fff';
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.btn,
        { backgroundColor: bg, opacity: disabled ? 0.5 : pressed ? 0.85 : 1 },
        variant === 'ghost' && { borderWidth: 1, borderColor: theme.colors.border },
        style,
      ]}
    >
      {loading
        ? <ActivityIndicator color={fg} />
        : <Text style={[styles.btnText, { color: fg }]}>{icon ? `${icon}  ` : ''}{title}</Text>}
    </Pressable>
  );
}

export function Avatar({
  name, rotationIdx, size = 40,
}: { name: string; rotationIdx: number; size?: number }) {
  const colors = ['#7C5CFF', '#34D399', '#F472B6', '#FBBF24'];
  const bg = colors[rotationIdx % colors.length];
  const initials = name.slice(0, 1).toUpperCase();
  return (
    <View style={{
      width: size, height: size, borderRadius: size / 2,
      backgroundColor: bg, alignItems: 'center', justifyContent: 'center',
    }}>
      <Text style={{ color: '#fff', fontWeight: '800', fontSize: size * 0.42 }}>{initials}</Text>
    </View>
  );
}

export function Pill({ label, color = theme.colors.chipBg, fg = theme.colors.text, style }:
  { label: string; color?: string; fg?: string; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{
      paddingHorizontal: 10, paddingVertical: 4,
      borderRadius: theme.radius.pill, backgroundColor: color,
    }, style]}>
      <Text style={{ color: fg, fontSize: 11, fontWeight: '700', letterSpacing: 0.3 }}>{label}</Text>
    </View>
  );
}

export function Divider({ style }: { style?: StyleProp<ViewStyle> }) {
  return <View style={[{ height: 1, backgroundColor: theme.colors.border, marginVertical: 12 }, style]} />;
}

export function Screen({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.screen, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.bg },
  card: {
    backgroundColor: theme.colors.bgCard,
    borderRadius: theme.radius.lg,
    padding: 16,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  h1: { ...theme.font.h1, color: theme.colors.text },
  h2: { ...theme.font.h2, color: theme.colors.text },
  h3: { ...theme.font.h3, color: theme.colors.text },
  body: { ...theme.font.body, color: theme.colors.text },
  caption: { ...theme.font.caption, color: theme.colors.textDim, letterSpacing: 0.4, textTransform: 'uppercase' },
  btn: {
    borderRadius: theme.radius.md,
    paddingVertical: 14,
    paddingHorizontal: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnText: { fontSize: 15, fontWeight: '700', letterSpacing: 0.2 },
});
