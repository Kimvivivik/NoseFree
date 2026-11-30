import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Card, GuideCards, Page, ScoreCard } from '../../components/ui';
import { demo, factors, week } from '../../data/mock';
import { colors, ui } from '../../theme';

export default function ReportScreen() {
  const [period, setPeriod] = useState<3 | 7>(7);
  const days = week.slice(-period);
  return <Page title="오늘의 분석 결과" subtitle={demo.dateLabel + ' · 시연 기준일'}>
    <ScoreCard />
    <Card title="점수에 반영된 주요 요인">
      {factors.map(factor => <View key={factor.name} style={ui.between}>
        <Text style={ui.body}>{factor.name} <Text style={ui.muted}>{factor.value}</Text></Text><Text style={styles.contribution}>+{factor.points}점</Text>
      </View>)}
      <Text style={ui.small}>환경 근거: 실외 습도 35% · PM2.5 80 μg/m³ (Mock)</Text>
      <View style={styles.rule}><Text style={ui.small}>시연 규칙 · 코막힘×6 + 재채기×4 + 콧물×5 + 건조×3 + 환경×2</Text><Text style={ui.small}>기여도 합계 69점 · 의료적으로 검증된 지표가 아닙니다.</Text></View>
    </Card>
    <GuideCards />
    <Card title="변화 추이">
      <View style={ui.between}><Text style={ui.muted}>Nose Score · 예시</Text><View style={styles.periods}>{([3, 7] as const).map(value => <Pressable key={value} accessibilityRole="button" accessibilityState={{ selected: period === value }} onPress={() => setPeriod(value)} style={[styles.period, period === value && { backgroundColor: colors.primary }]}><Text style={{ color: period === value ? colors.white : colors.primary, fontSize: 13 }}>{value}일</Text></Pressable>)}</View></View>
      <View style={styles.chart}>
        {days.map(day => <View key={day.date} accessible accessibilityLabel={`${day.date} ${day.score}점`} style={styles.column}>
          <Text style={ui.small}>{day.score}</Text><View style={[styles.bar, { height: day.score * 1.4, backgroundColor: day.date === demo.date ? colors.caution : '#8CBBA9' }]} /><Text style={ui.small}>{day.label}일</Text>
        </View>)}
      </View>
      <Text style={ui.small}>11월 {days[0].label}일–19일 · 점수 범위 0–100</Text>
      <Text style={ui.muted}>증상별 그래프와 실제 기록 조회는 다음 단계에서 연결합니다.</Text>
    </Card>
    <Card title="주간 리포트">
      <Text style={ui.small}>11.13–11.19 · 최근 7일 시연 요약</Text>
      <View style={ui.row}><View style={styles.stat}><Text style={ui.muted}>평균 점수</Text><Text style={styles.statNumber}>56.9<Text style={ui.muted}>점</Text></Text></View><View style={styles.stat}><Text style={ui.muted}>최고점 · 11월 19일</Text><Text style={styles.statNumber}>69<Text style={ui.muted}>점</Text></Text></View></View>
      <Text style={ui.body}>주요 요인 · 코막힘과 환경 조건</Text>
      <Text style={ui.muted}>이번 예시에서는 첫날보다 마지막 날의 점수가 높아요. 증상과 주변 환경을 함께 살펴보세요.</Text>
      <Text style={ui.small}>7일 점수 예시의 고정 요약입니다. 자동 집계·서버 스케줄러는 아직 연결되지 않았습니다.</Text>
    </Card>
  </Page>;
}

const styles = StyleSheet.create({
  contribution: { color: colors.primary, fontSize: 15, fontWeight: '600' },
  rule: { padding: 12, backgroundColor: colors.background, borderRadius: 12, gap: 4 },
  periods: { flexDirection: 'row', gap: 4, backgroundColor: colors.mint, padding: 3, borderRadius: 12 },
  period: { minHeight: 38, minWidth: 48, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  chart: { height: 184, flexDirection: 'row', alignItems: 'flex-end', gap: 10, borderBottomWidth: 1, borderBottomColor: colors.line, paddingBottom: 6 },
  column: { flex: 1, alignItems: 'center', gap: 7 }, bar: { width: '70%', maxWidth: 44, borderTopLeftRadius: 7, borderTopRightRadius: 7 },
  stat: { flex: 1, backgroundColor: colors.background, padding: 12, borderRadius: 12, gap: 8 },
  statNumber: { color: colors.primary, fontSize: 30, fontWeight: '700' },
});
