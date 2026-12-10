/**
 * Design tokens for Pulse Performance.
 * Dark, athletic theme — do not use colour alone to convey meaning.
 */
export const Colors = {
  background: '#090E16',
  card: '#111925',
  accent: '#42E8B4',   // mint
  hrCoral: '#FF5468',  // HR / alert
  textPrimary: '#FFFFFF',
  textSecondary: '#94A3B8',
  border: '#1E2D3D',
} as const;

export const FontSize = {
  xs: 11,
  sm: 13,
  md: 15,
  lg: 18,
  xl: 24,
  xxl: 48,
} as const;

export const Radius = {
  sm: 6,
  md: 12,
  lg: 20,
} as const;
