import { StyleSheet } from 'react-native';

export const colors = {
  primary: '#327E68', background: '#F8FCFA', good: '#2C9079',
  caution: '#E5AE39', high: '#DE6871', ink: '#203E36', muted: '#647B73',
  line: '#DFEBE5', mint: '#E5F3EC', white: '#FFFFFF', amber: '#FFF4D6',
};

export const ui = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  title: { color: colors.ink, fontSize: 23, fontWeight: '700', letterSpacing: -0.8 },
  sectionTitle: { color: colors.ink, fontSize: 18, fontWeight: '700', letterSpacing: -0.5 },
  body: { color: colors.ink, fontSize: 15, lineHeight: 23 },
  muted: { color: colors.muted, fontSize: 14, lineHeight: 22 },
  small: { color: colors.muted, fontSize: 12, lineHeight: 19 },
  card: { backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, borderRadius: 20, padding: 20, gap: 14 },
});
