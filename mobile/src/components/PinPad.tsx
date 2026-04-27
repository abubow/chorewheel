import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { theme } from '../theme';

const KEYS = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  ['', '0', '⌫'],
];

export function PinPad({
  pin, onChange, onSubmit, error,
}: {
  pin: string;
  onChange: (next: string) => void;
  onSubmit?: (completedPin: string) => void;
  error?: string | null;
}) {
  const handle = (k: string) => {
    if (k === '⌫') {
      onChange(pin.slice(0, -1));
      return;
    }
    if (k === '') return;
    if (pin.length >= 4) return;
    const next = pin + k;
    onChange(next);
    if (next.length === 4 && onSubmit) {
      // Pass `next` directly — never rely on the pin closure which is stale at this point
      onSubmit(next);
    }
  };
  return (
    <View>
      <View style={styles.dots}>
        {[0, 1, 2, 3].map((i) => (
          <View
            key={i}
            style={[
              styles.dot,
              { backgroundColor: i < pin.length ? theme.colors.accent : theme.colors.bgInput },
              error && i < pin.length && { backgroundColor: theme.colors.danger },
            ]}
          />
        ))}
      </View>
      {error ? <Text style={styles.err}>{error}</Text> : null}
      <View style={styles.pad}>
        {KEYS.flat().map((k, i) => (
          <TouchableOpacity
            key={i}
            disabled={k === ''}
            onPress={() => handle(k)}
            style={[styles.key, k === '' && { opacity: 0 }]}
            activeOpacity={0.6}
          >
            <Text style={styles.keyText}>{k}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  dots: { flexDirection: 'row', gap: 14, justifyContent: 'center', marginVertical: 24 },
  dot: { width: 14, height: 14, borderRadius: 7 },
  err: { color: theme.colors.danger, textAlign: 'center', marginBottom: 8 },
  pad: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 12 },
  key: {
    width: '30%',
    aspectRatio: 1.6,
    backgroundColor: theme.colors.bgCard,
    borderRadius: theme.radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  keyText: { color: theme.colors.text, fontSize: 26, fontWeight: '600' },
});
