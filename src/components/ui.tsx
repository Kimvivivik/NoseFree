import { useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, ui } from '../theme';
import { demo, guides } from '../data/mock';

export function Button({ label, onPress, secondary = false, disabled = false }: { label: string; onPress: () => void; secondary?: boolean; disabled?: boolean }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
    style={({ pressed }) => [s.button, secondary && s.secondaryButton, (pressed || disabled) && { opacity: 0.5 }]}>
    <Text style={[s.buttonText, secondary && { color: colors.primary }]}>{label}</Text>
  </Pressable>;
}

export function Page({ title, subtitle, children, footer, liveRecords = false, liveHome = false }: { title: string; subtitle: string; children: ReactNode; footer?: ReactNode; liveRecords?: boolean; liveHome?: boolean }) {
  return <SafeAreaView style={s.safe} edges={['top', 'left', 'right']}>
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.scroll}>
      <View style={s.container}>
        <View style={ui.between}>
          <View style={ui.row}><View style={s.brandMark}><Text style={s.brandIcon}>✦</Text></View><Text style={s.brand}>NoseFree</Text></View>
          <Text style={s.mockBadge}>{liveHome ? '오늘 기록 · 서버 조회' : liveRecords ? '일일 기록 · 서버 연결' : '분석 · MOCK 미리보기'}</Text>
        </View>
        <View style={{ gap: 5, marginTop: 10 }}><Text style={ui.title}>{title}</Text><Text style={ui.muted}>{subtitle}</Text></View>
        {children}
        <View style={s.notice}><Text style={ui.small}>자가관리 참고용 · 의료 진단이 아닙니다.</Text><Text style={ui.small}>{liveHome ? '증상·생활정보는 본인 저장 기록이며 환경은 직접 선택한 지역의 모델 정보입니다. 점수는 필수 데이터와 확정된 규칙이 있을 때만 계산합니다. 가이드·알림은 아직 연결되지 않았습니다.' : liveRecords ? '기록은 Edge Function을 통해 저장합니다. 환경·분석은 별도 시연 데이터입니다.' : '이 화면의 점수·환경·추천·리포트는 시연 데이터입니다. 실제 저장 기록과 연결되지 않았습니다.'}</Text></View>
      </View>
    </ScrollView>
    {footer ? <View style={s.footer}><View style={s.footerInner}>{footer}</View></View> : null}
    </KeyboardAvoidingView>
  </SafeAreaView>;
}

export function Card({ title, children }: { title?: string; children: ReactNode }) {
  return <View style={ui.card}>{title ? <Text style={ui.sectionTitle}>{title}</Text> : null}{children}</View>;
}

export function ScoreCard({ compact = false, uncalculated = false, result }: { compact?: boolean; uncalculated?: boolean; result?: { score: number; condition: 'GOOD' | 'CAUTION' | 'HIGH' } }) {
  if (uncalculated) return <Card title="오늘의 Nose Score"><Text style={ui.sectionTitle}>미계산</Text><Text style={ui.muted}>로그인한 사용자의 오늘 기록과 선택 지역의 유효한 PM2.5가 준비되면 표시합니다.</Text></Card>;
  return <View style={[ui.card, s.scoreCard]}>
    <Text style={s.scoreTitle}>{compact ? '오늘의 상태 요약' : '오늘의 Nose Score'}</Text>
    <View style={s.scoreNumberRow}><Text style={s.scoreNumber}>{result?.score ?? demo.score}</Text><Text style={s.scoreUnit}>/ 100</Text></View>
    <Text style={[s.scoreStatus, result && { color: ({ GOOD: colors.good, CAUTION: colors.caution, HIGH: colors.high })[result.condition] }]}>{result ? `${({ GOOD: '양호', CAUTION: '주의', HIGH: '높음' })[result.condition]} (${result.condition}) · 자가관리 참고용` : '주의 단계 · 시연용 점수'}</Text>
    <View style={ui.row}>
      {([{ label: '양호', range: '0–34', color: colors.good }, { label: '주의', range: '35–69', color: colors.caution }, { label: '높음', range: '70–100', color: colors.high }]).map((state, i) =>
        <View key={state.label} style={[s.range, i === (result ? ['GOOD', 'CAUTION', 'HIGH'].indexOf(result.condition) : 1) && { backgroundColor: colors.background, borderColor: state.color }]}>
          <Text style={{ color: state.color, fontWeight: '700', fontSize: 14 }}>{state.label}</Text>
          <Text style={ui.small}>{state.range}</Text>
        </View>)}
    </View>
    {compact ? <Text style={ui.muted}>오늘의 기록을 살펴보고 관리 가이드를 확인해 보세요.</Text> : null}
  </View>;
}

export function EnvironmentCard({ detailed = false }: { detailed?: boolean }) {
  return <Card title="오늘의 환경정보">
    <View style={ui.between}><Text style={ui.body}>☀ 맑음 · {demo.environment.temperature}°C</Text><Text style={s.source}>실외 · MOCK</Text></View>
    <View style={s.metrics}>
      <Metric label="습도" value="35" unit="%" />
      <Metric label="PM2.5" value="80" unit="μg/m³" />
      <Metric label="PM10" value="95" unit="μg/m³" />
    </View>
    <Text style={ui.small}>서울 · {demo.date} · 날짜별 고정 예시 데이터</Text>
    {detailed ? <><View style={s.divider} /><Text style={ui.body}>환경 위험도 5/5 · 점수 기여 +10점</Text><Text style={ui.muted}>실외 습도와 PM2.5를 이용한 시연용 규칙입니다. 실내 습도 측정값이나 실시간 관측정보가 아닙니다.</Text></> : null}
  </Card>;
}

function Metric({ label, value, unit }: { label: string; value: string; unit: string }) {
  return <View style={s.metric}><Text style={ui.small}>{label}</Text><Text style={s.metricValue}>{value}</Text><Text style={ui.small}>{unit}</Text></View>;
}

export function GuideCards() {
  const [selected, setSelected] = useState<(typeof guides)[number] | null>(null);
  return <>
    <View style={{ gap: 10 }}><Text style={ui.sectionTitle}>오늘의 맞춤 관리</Text>
      {guides.map(guide => <View key={guide.id} style={[ui.card, { padding: 16 }]}>
        <View style={ui.between}><View style={{ flex: 1, gap: 5 }}><Text style={ui.small}>{guide.category}</Text><Text style={[ui.body, { fontWeight: '700' }]}>{guide.title}</Text><Text style={ui.muted}>{guide.reason}</Text></View>
          <Pressable accessibilityRole="button" accessibilityLabel={`${guide.title} 상세 보기`} onPress={() => setSelected(guide)} style={s.guideButton}><Text style={s.guideButtonText}>보기 ›</Text></Pressable>
        </View>
      </View>)}
    </View>
    <PreviewModal title={selected?.title ?? ''} visible={selected !== null} onClose={() => setSelected(null)}>
      <Text style={s.source}>규칙 기반 추천 · 시연 콘텐츠</Text><Text style={ui.body}>{selected?.reason}</Text><Text style={ui.body}>{selected?.detail}</Text>
      <Text style={ui.small}>의료 진단 또는 치료 지침이 아닙니다.</Text>
    </PreviewModal>
  </>;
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
