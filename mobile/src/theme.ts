// Dark, modern palette. Slightly cool slate with a saturated indigo accent
// and a warm coral for "danger / penalty". Designed to feel premium on OLED.

export const theme = {
  colors: {
    bg: '#0B0F14',
    bgElevated: '#121821',
    bgCard: '#161D27',
    bgInput: '#1B2330',
    border: '#222C3B',
    borderStrong: '#2E3A4E',
    text: '#ECF1F8',
    textDim: '#9AA7BB',
    textFaint: '#5C6A80',
    accent: '#7C5CFF',          // primary indigo
    accentSoft: '#3A2E8C',
    success: '#34D399',
    successSoft: '#0E3D2E',
    warning: '#FBBF24',
    danger: '#F87171',
    dangerSoft: '#3A1418',
    info: '#60A5FA',
    chipBg: '#1F2733',
  },
  radius: {
    sm: 8,
    md: 12,
    lg: 16,
    xl: 22,
    pill: 999,
  },
  spacing: (n: number) => n * 4,
  font: {
    h1: { fontSize: 28, fontWeight: '800' as const, letterSpacing: -0.5 },
    h2: { fontSize: 22, fontWeight: '700' as const, letterSpacing: -0.3 },
    h3: { fontSize: 17, fontWeight: '700' as const },
    body: { fontSize: 15, fontWeight: '500' as const },
    caption: { fontSize: 12, fontWeight: '600' as const },
    mono: { fontSize: 14, fontWeight: '600' as const },
  },
  shadow: {
    card: {
      shadowColor: '#000',
      shadowOpacity: 0.35,
      shadowRadius: 12,
      shadowOffset: { width: 0, height: 6 },
      elevation: 6,
    },
  },
};

export type Theme = typeof theme;

// Stable color per user (4 fixed roommates)
const USER_COLORS = ['#7C5CFF', '#34D399', '#F472B6', '#FBBF24'];
export function colorForUser(rotationIdx: number) {
  return USER_COLORS[rotationIdx % USER_COLORS.length];
}

const TASK_ICONS: Record<string, string> = {
  Kitchen: '🍳',
  Bathroom: '🛁',
  Toilet: '🚽',
  Floors: '🧹',
};
export function iconForTask(task: string) {
  return TASK_ICONS[task] || '🧽';
}
