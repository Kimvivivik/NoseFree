import { useCallback, useEffect, useRef, useState } from 'react';
import { Text } from 'react-native';
import { Button, Card } from '../../components/ui';
import { ui } from '../../theme';
import { TodayRecordSummary } from '../records/TodayRecordSummary';
import { EnvironmentPanel } from '../environment/EnvironmentPanel';
import type { EnvironmentState } from '../environment/reader';
import { useInsights } from '../weekly-reports/useInsights';
import { insightsApi } from '../weekly-reports/api';
import { DayDetails } from '../weekly-reports/DayDetails';
import { PersonalGuides } from '../guidance/PersonalGuides';
import { guides, sameDayWeather } from '../../../supabase/functions/_shared/insights';
import { WorseningAlert } from '../worsening-alerts/WorseningAlert';

export function HomeAssessment({ owner, date }: { owner: string; date: string }) {
  const { state, reload } = useInsights(owner, 7, date);
  const [environment, setEnvironment] = useState<EnvironmentState>({ status: 'idle' });
  const [captureMessage, setCaptureMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const pending = useRef<AbortController | null>(null);
  const attempted = useRef<string | null>(null);
  useEffect(() => () => { pending.current?.abort(); pending.current = null; }, []);
  const report = state.status === 'ready' ? state.data : null;
  const day = report?.days.at(-1);
  const live = environment.status === 'ready' ? environment.snapshot : null;
  const regionId = live?.region.id ?? null;
  const liveWeather = day && live && !day.environment && sameDayWeather(live, day.date);
  const recommendations = day && live && liveWeather
    ? guides({ ...day, environment: { ...live, air: null, weather: liveWeather } })
    : report?.guides ?? [];

  const capture = useCallback(async () => {
    if (!regionId || pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    setCaptureMessage('');
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      await insightsApi.capture(owner, regionId, controller.signal);
      reload();
    } catch (error) {
      if (!controller.signal.aborted) setCaptureMessage(error instanceof Error ? error.message : '환경 근거 저장에 실패했습니다.');
    } finally {
      clearTimeout(timer);
      if (pending.current === controller) {
        pending.current = null;
        setBusy(false);
        if (controller.signal.aborted) setCaptureMessage('환경 근거 저장 응답이 늦습니다. 분석을 다시 불러와 확인해 주세요.');
      }
    }
  }, [owner, regionId, reload]);
  useEffect(() => {
    if (!day?.record || day.environment || !regionId || attempted.current === regionId || pending.current) return;
    attempted.current = regionId;
    void capture();
  }, [day, regionId, capture, busy]);

  return <>
    {day ? <DayDetails day={day} /> : <Card title="오늘의 Nose Score">
      <Text style={ui.muted}>{state.status === 'error' ? state.message : '오늘의 분석을 불러오는 중입니다.'}</Text>
      {state.status === 'error' && <Button label="분석 다시 불러오기" secondary onPress={reload} />}
    </Card>}
    <TodayRecordSummary owner={owner} date={date} />
    <EnvironmentPanel onStateChange={setEnvironment} />
    {day?.record && !day.environment && <Card title="오늘 점수의 환경 근거">
      <Text style={ui.muted}>지역을 선택하면 오늘의 유효한 모델값을 서버에서 확인하고 점수에 사용합니다. 처음 저장한 근거를 이후에도 사용합니다.</Text>
      <Button label={busy ? '환경정보 저장 중…' : '환경 근거 다시 저장'} disabled={!regionId || busy} onPress={capture} />
    </Card>}
    {captureMessage ? <Text accessibilityRole="alert" style={ui.body}>{captureMessage}</Text> : null}
    {report && <><PersonalGuides guides={recommendations} /><WorseningAlert alert={report.alert} /></>}
  </>;
}
