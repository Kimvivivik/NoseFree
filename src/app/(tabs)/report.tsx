import { useCallback, useEffect, useRef, useState } from 'react';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Text, View } from 'react-native';
import { Button, Card, Page } from '../../components/ui';
import { kstDate } from '../../lib/kstDate';
import { ui } from '../../theme';
import { useAuth } from '../../features/user-management/AuthProvider';
import { PersonalGuides } from '../../features/guidance/PersonalGuides';
import { TrendsChart } from '../../features/trends/TrendsChart';
import { DayDetails } from '../../features/weekly-reports/DayDetails';
import { useInsights } from '../../features/weekly-reports/useInsights';
import { insightsApi } from '../../features/weekly-reports/api';
import { periods, symptoms, type Insights, type Period } from '../../../supabase/functions/_shared/insights';

const conditions = { GOOD: '양호', CAUTION: '주의', HIGH: '높음' };

export default function ReportScreen() {
  const { ready, session } = useAuth();
  return <Page title="나의 비염 리포트" subtitle="한국 시간(KST) 기준" liveReport>
    {ready && session ? <LiveReport key={session.user.id} owner={session.user.id} /> : <Card>
      <Text style={ui.muted}>{ready ? '로그인하면 본인의 리포트를 볼 수 있습니다.' : '로그인 상태를 확인 중입니다.'}</Text>
      {ready && <Button label="로그인 화면으로" onPress={() => router.navigate('/record')} />}
    </Card>}
  </Page>;
}

function LiveReport({ owner }: { owner: string }) {
  const params = useLocalSearchParams<{ date?: string }>();
  const [period, setPeriod] = useState<Period>(7);
  const [today, setToday] = useState(kstDate);
  const [selected, setSelected] = useState('');
  useFocusEffect(useCallback(() => {
    setToday(kstDate());
    const timer = setInterval(() => setToday(kstDate()), 30000);
    return () => clearInterval(timer);
  }, []));
  useEffect(() => {
    if (params.date) { setSelected(params.date); setPeriod(30); }
  }, [params.date]);
  const { state, reload } = useInsights(owner, period, today);
  if (state.status === 'loading') return <Card><Text style={ui.muted}>리포트를 불러오는 중입니다.</Text></Card>;
  if (state.status === 'error') return <Card><Text accessibilityRole="alert" style={ui.body}>{state.message}</Text>
    <Button label="다시 불러오기" onPress={reload} /></Card>;
  const report = state.data;
  const currentDay = report.days.at(-1)!;
  const day = report.days.find(item => item.date === selected) ?? currentDay;
  const week = report.week;
  const recent = report.days.slice(-7);
  return <>
    <Card title="조회 기간">
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {periods.map(value => <Button key={value} label={`최근 ${value}일`} secondary={period !== value} onPress={() => setPeriod(value)} />)}
      </View>
    </Card>
    {!report.days.some(day => day.record) && <Card title="이 기간에 저장한 기록이 없습니다">
      <Button label="일일 기록 작성" onPress={() => router.navigate('/record')} />
    </Card>}
    <Text style={ui.sectionTitle}>오늘의 Nose Score 분석</Text>
    <DayDetails day={currentDay} />
    <TrendsChart days={report.days} onDay={item => setSelected(item.date)} />
    {day.date !== currentDay.date && <DayDetails day={day} />}
    {day.record && <Button label={`${day.date} 기록 상세·수정`} secondary onPress={() => router.navigate({ pathname: '/record', params: { date: day.date } })} />}
    <Card title="주간 리포트">
      <Text style={ui.small}>{recent[0].date} ~ {recent.at(-1)!.date} · KST</Text>
      <Text style={ui.body}>7일 중 {week.recorded}일 기록 · 유효 점수 {week.scored}일</Text>
      <Card title="평균 Nose Score"><Text style={ui.title}>{week.average == null ? '미계산' : `${week.average}점`}</Text></Card>
      <Card title="최고점"><Text style={ui.title}>{week.peak ? `${week.peak.score}점 · ${week.peak.date}` : '미계산'}</Text></Card>
      <Text style={ui.sectionTitle}>주요 증상과 기여도</Text>
      {week.recorded ? week.factors.map(factor => <Text key={factor.key} style={ui.body}>
        {symptoms[factor.key]} · 평균 강도 {factor.averageSeverity}/5 · {factor.averageContribution == null ? '기여도 미계산' : `평균 +${factor.averageContribution}점`}
      </Text>) : <Text style={ui.muted}>증상 기록이 없습니다.</Text>}
      <Text style={ui.sectionTitle}>환경 요인</Text>
      <Text style={ui.body}>{week.environment.count ? `환경 근거 ${week.environment.count}일 · 평균 실외 PM2.5 ${week.environment.pm25} μg/m³ · 평균 실외 습도 ${week.environment.humidity == null ? '정보 없음' : `${week.environment.humidity}%`}` : '환경정보 부족으로 분석할 수 없습니다.'}</Text>
      <Text style={ui.sectionTitle}>점수 변화</Text>
      <Text style={ui.body}>{week.change ? `첫 유효 점수 ${week.change.from} ${week.change.before}점 → 마지막 유효 점수 ${week.change.to} ${week.change.after}점 (${week.change.delta > 0 ? '+' : ''}${week.change.delta}점) · ${conditions[week.change.previousCondition]} → ${conditions[week.change.condition]}` : '비교할 유효 점수가 부족합니다.'}</Text>
    </Card>
    <PersonalGuides guides={report.guides} />
    <Explanation key={report.summary.join('|')} report={report} owner={owner} />
  </>;
}

function Explanation({ owner, report }: { owner: string; report: Insights }) {
  const [explanation, setExplanation] = useState<{ source: 'rules' | 'ai-assisted'; text: string }>({ source: 'rules', text: report.summary.join(' ') });
  const [working, setWorking] = useState(false);
  const [notice, setNotice] = useState('');
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => { pending.current?.abort(); pending.current = null; }, []);
  async function ask() {
    if (pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setWorking(true);
    setNotice('');
    const timeout = setTimeout(() => controller.abort(), 12000);
    try {
      const output = await insightsApi.explain(owner, controller.signal);
      if (!controller.signal.aborted) {
        setExplanation(output);
        if (output.source === 'rules') setNotice('현재는 규칙 기반 요약을 표시합니다.');
      }
    } catch {
      if (pending.current === controller) setNotice('AI 설명을 불러오지 못해 규칙 기반 요약을 표시합니다.');
      if (pending.current === controller) setExplanation({ source: 'rules', text: report.summary.join(' ') });
    } finally {
      clearTimeout(timeout);
      if (pending.current === controller) { pending.current = null; setWorking(false); }
    }
  }
  return <Card title={explanation.source === 'ai-assisted' ? 'AI가 선택한 설명' : '규칙 기반 요약'}>
    <Text style={ui.body}>{explanation.text}</Text>
    {report.week.recorded > 0 && <>
      <Text style={ui.small}>요청하면 주간 요약 문장만 외부 AI로 전송해 설명을 선택합니다.</Text>
      <Button secondary label={working ? '설명을 확인하는 중…' : 'AI 설명 요청'} disabled={working} onPress={ask} />
    </>}
    {notice ? <Text accessibilityLiveRegion="polite" style={ui.muted}>{notice}</Text> : null}
  </Card>;
}
