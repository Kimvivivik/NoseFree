import { type ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, ui } from '../theme';

export function Button({ label, onPress, secondary = false, disabled = false }: { label: string; onPress: () => void; secondary?: boolean; disabled?: boolean }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
    style={({ pressed }) => [s.button, secondary && s.secondaryButton, (pressed || disabled) && { opacity: 0.5 }]}>
    <Text style={[s.buttonText, secondary && { color: colors.primary }]}>{label}</Text>
  </Pressable>;
}

export function Page({ title, subtitle, children, footer, liveRecords = false, liveHome = false, liveReport = false }: { title: string; subtitle: string; children: ReactNode; footer?: ReactNode; liveRecords?: boolean; liveHome?: boolean; liveReport?: boolean }) {
  return <SafeAreaView style={s.safe} edges={['top', 'left', 'right']}>
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.scroll}>
      <View style={s.container}>
        <View style={ui.between}>
          <View style={ui.row}><View style={s.brandMark}><Text style={s.brandIcon}>✦</Text></View><Text style={s.brand}>NoseFree</Text></View>
          <Text style={s.mockBadge}>{liveHome ? '오늘 기록 · 서버 조회' : liveRecords ? '일일 기록 · 서버 연결' : liveReport ? '개인 리포트' : 'NoseFree'}</Text>
        </View>
        <View style={{ gap: 5, marginTop: 10 }}><Text style={ui.title}>{title}</Text><Text style={ui.muted}>{subtitle}</Text></View>
        {children}
        <View style={s.notice}><Text style={ui.small}>자가관리 참고용 · 의료 진단이 아닙니다.</Text><Text style={ui.small}>{liveHome ? '증상·생활정보는 본인 저장 기록이며 환경은 직접 선택한 지역의 모델 정보입니다. 점수는 동일 날짜의 환경 근거와 저장한 증상을 사용합니다.' : liveRecords ? '환경정보를 저장하지 않아도 일일 기록을 저장할 수 있습니다.' : '개인 기록은 로그인한 본인 계정에서 조회합니다.'}</Text></View>
      </View>
    </ScrollView>
    {footer ? <View style={s.footer}><View style={s.footerInner}>{footer}</View></View> : null}
    </KeyboardAvoidingView>
  </SafeAreaView>;
}

export function Card({ title, children }: { title?: string; children: ReactNode }) {
  return <View style={ui.card}>{title ? <Text style={ui.sectionTitle}>{title}</Text> : null}{children}</View>;
}

export function ScoreCard({ compact = false, result }: { compact?: boolean; result?: { score: number; condition: 'GOOD' | 'CAUTION' | 'HIGH' } }) {
  if (!result) return <Card title="오늘의 Nose Score"><Text style={ui.sectionTitle}>미계산</Text><Text style={ui.muted}>저장된 기록과 같은 날의 유효한 PM2.5 근거가 필요합니다.</Text></Card>;
  return <View style={[ui.card, s.scoreCard]}>
    <Text style={s.scoreTitle}>{compact ? '오늘의 상태 요약' : '오늘의 Nose Score'}</Text>
    <View style={s.scoreNumberRow}><Text style={s.scoreNumber}>{result.score}</Text><Text style={s.scoreUnit}>/ 100</Text></View>
    <Text style={[s.scoreStatus, { color: ({ GOOD: colors.good, CAUTION: colors.caution, HIGH: colors.high })[result.condition] }]}>{({ GOOD: '양호', CAUTION: '주의', HIGH: '높음' })[result.condition]} · 자가관리 참고용</Text>
    <View style={ui.row}>
      {([{ label: '양호', range: '0–34', color: colors.good }, { label: '주의', range: '35–69', color: colors.caution }, { label: '높음', range: '70–100', color: colors.high }]).map((state, i) =>
        <View key={state.label} style={[s.range, i === ['GOOD', 'CAUTION', 'HIGH'].indexOf(result.condition) && { backgroundColor: colors.background, borderColor: state.color }]}>
          <Text style={{ color: state.color, fontWeight: '700', fontSize: 14 }}>{state.label}</Text>
          <Text style={ui.small}>{state.range}</Text>
        </View>)}
    </View>
    {compact ? <Text style={ui.muted}>오늘의 기록을 살펴보고 관리 가이드를 확인해 보세요.</Text> : null}
  </View>;
}

export function PreviewModal({ title, visible, onClose, children }: { title: string; visible: boolean; onClose: () => void; children: ReactNode }) {
  return <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
    <View style={s.overlay}><View accessibilityViewIsModal style={s.modal}>
      <ScrollView contentContainerStyle={{ gap: 18 }}><Text accessibilityRole="header" style={ui.title}>{title}</Text>{children}<Button label="닫기" onPress={onClose} /></ScrollView>
    </View></View>
  </Modal>;
}

export const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  scroll: { flexGrow: 1, paddingHorizontal: 20, paddingTop: 20, paddingBottom: 24 },
  container: { width: '100%', maxWidth: 540, alignSelf: 'center', gap: 24 },
  brandMark: { width: 32, height: 32, backgroundColor: colors.mint, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  brandIcon: { color: colors.primary, fontSize: 24 }, brand: { color: colors.primary, fontSize: 22, fontWeight: '700', letterSpacing: -0.8 },
  mockBadge: { color: colors.primary, backgroundColor: colors.mint, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 20, fontSize: 11, fontWeight: '600' },
  button: { minHeight: 50, borderRadius: 14, padding: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary },
  secondaryButton: { backgroundColor: colors.mint }, buttonText: { color: colors.white, fontSize: 16, fontWeight: '700' },
  footer: { backgroundColor: colors.background, borderTopWidth: 1, borderTopColor: colors.line, paddingHorizontal: 20, paddingVertical: 12 },
  footerInner: { maxWidth: 540, width: '100%', alignSelf: 'center' },
  notice: { gap: 3, paddingTop: 4 }, scoreCard: { backgroundColor: '#EFF8F3', borderColor: '#D7EADF', alignItems: 'stretch' },
  scoreTitle: { color: colors.primary, fontSize: 17, fontWeight: '600', textAlign: 'center' },
  scoreNumberRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'baseline', gap: 6 },
  scoreNumber: { color: colors.primary, fontSize: 68, lineHeight: 78, fontWeight: '700', letterSpacing: -3 },
  scoreUnit: { color: colors.muted, fontSize: 18 }, scoreStatus: { color: colors.primary, textAlign: 'center', fontSize: 15 },
  range: { flex: 1, alignItems: 'center', paddingVertical: 10, backgroundColor: colors.white, borderRadius: 10, borderWidth: 1, borderColor: colors.line },
  source: { color: colors.primary, fontSize: 12, fontWeight: '600' },
  metrics: { flexDirection: 'row', gap: 8 }, metric: { flex: 1, backgroundColor: colors.background, padding: 10, borderRadius: 12, gap: 3 },
  metricValue: { color: colors.ink, fontSize: 25, fontWeight: '700' }, divider: { height: 1, backgroundColor: colors.line },
  guideButton: { minWidth: 64, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: colors.mint },
  guideButtonText: { color: colors.primary, fontSize: 14, fontWeight: '700' },
  overlay: { flex: 1, backgroundColor: 'rgba(20, 43, 34, 0.4)', justifyContent: 'center', padding: 24 },
  modal: { width: '100%', maxWidth: 500, maxHeight: '85%', alignSelf: 'center', backgroundColor: colors.white, borderRadius: 24, padding: 24 },
});
