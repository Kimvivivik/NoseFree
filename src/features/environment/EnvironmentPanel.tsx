import { useCallback, useMemo, useState } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Button, Card } from '../../components/ui';
import { colors, ui } from '../../theme';
import { regions } from './regions';
import { fetchEnvironment } from './service';
import { createEnvironmentReader, type EnvironmentState } from './reader';
import type { Region } from './types';

const time = (value: string) => new Date(value).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' });
const metric = (value: number | null | undefined, unit: string) => value === null || value === undefined ? '정보 없음' : `${value} ${unit}`;
function weather(code: number | null | undefined) {
  if (code === null || code === undefined) return '정보 없음';
  if (code === 0) return '맑음';
  if (code <= 3) return '구름';
  if (code <= 48) return '안개';
  if (code <= 67 || (code >= 80 && code <= 82)) return '비';
  if (code <= 86) return '눈';
  return '뇌우';
}

export function EnvironmentPanel({ onStateChange }: { onStateChange?: (state: EnvironmentState) => void }) {
  const [selected, setSelected] = useState<Region | null>(null);
  const [state, setState] = useState<EnvironmentState>({ status: 'idle' });
  const reader = useMemo(() => createEnvironmentReader(fetchEnvironment, next => { setState(next); onStateChange?.(next); }), [onStateChange]);
  useFocusEffect(useCallback(() => {
    void reader.select(selected);
    return () => { reader.invalidate(); onStateChange?.({ status: 'idle' }); };
  }, [reader, selected, onStateChange]));
  const snapshot = selected && state.status === 'ready' && state.snapshot.region.id === selected.id ? state.snapshot : null;
  return <Card title="오늘의 환경정보">
    <Text style={ui.muted}>위치 권한 없이 지역을 직접 선택하세요. 선택한 중심 좌표의 실외 모델 정보이며 내 위치를 자동 추정하지 않습니다.</Text>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {regions.map(region => <Pressable key={region.id} accessibilityRole="button" accessibilityState={{ selected: selected?.id === region.id }} onPress={() => { if (selected?.id === region.id) { void reader.select(region); } else { reader.invalidate(); onStateChange?.({ status: 'loading', region }); setSelected(region); } }} style={{ padding: 10, minHeight: 44, borderRadius: 12, backgroundColor: selected?.id === region.id ? colors.mint : colors.background }}><Text style={ui.body}>{region.name}</Text></Pressable>)}
    </View>
    {!selected ? <Text style={ui.muted}>지역을 선택하면 조회합니다. 아직 환경정보를 조회하지 않았습니다.</Text> : <>
      <Text style={ui.small}>선택 지역: {selected.name} · {selected.latitude}, {selected.longitude}</Text>
      {snapshot ? <>
        <Text style={ui.body}>날씨 {weather(snapshot.weather?.weatherCode)} · 기온 {metric(snapshot.weather?.temperature, '°C')}</Text>
        <Text style={ui.body}>실외 습도 {metric(snapshot.weather?.humidity, '%')}</Text>
        <Text style={ui.body}>PM2.5 {metric(snapshot.air?.pm25, 'μg/m³')} · PM10 {metric(snapshot.air?.pm10, 'μg/m³')}</Text>
        {snapshot.weather ? <Text style={ui.small}>날씨·습도 유효 시각: {time(snapshot.weather.validAt)} KST</Text> : null}
        {snapshot.air ? <Text style={ui.small}>미세먼지 유효 시각: {time(snapshot.air.validAt)} KST</Text> : null}
        <Text style={ui.small}>조회 완료: {time(snapshot.fetchedAt)} KST</Text>
        {snapshot.issues.length ? <Text accessibilityRole="alert" style={ui.muted}>일부 정보를 가져오지 못했거나 누락됐습니다. 없는 값은 대체하지 않습니다.</Text> : null}
      </> : state.status === 'error' && state.region.id === selected.id ? <Text accessibilityRole="alert" style={ui.muted}>환경정보를 불러오지 못했습니다. 연결 상태를 확인하고 다시 시도해 주세요.</Text> : <Text accessibilityLiveRegion="polite" style={ui.muted}>선택 지역의 환경정보를 조회 중입니다.</Text>}
      <Button secondary label="환경정보 다시 조회" onPress={() => void reader.select(selected)} />
      <Button secondary label="지역 선택 해제" onPress={() => { setSelected(null); void reader.select(null); }} />
    </>}
    <Text style={ui.small}>실제 API · Open-Meteo / CAMS 모델 예보. 센서 실측값·실내 습도·개인 노출량이 아닙니다. 오늘의 분석에만 사용할 수 있으며 과거 기록에 저장하지 않습니다.</Text>
    <Text accessibilityRole="link" onPress={() => { void Linking.openURL('https://open-meteo.com/').catch(() => {}); }} style={[ui.small, { textDecorationLine: 'underline' }]}>Weather & Air Quality: Open-Meteo (CC BY 4.0)</Text>
    <Text accessibilityRole="link" onPress={() => { void Linking.openURL('https://atmosphere.copernicus.eu/').catch(() => {}); }} style={[ui.small, { textDecorationLine: 'underline' }]}>Air Quality: Copernicus Atmosphere Monitoring Service (CAMS)</Text>
  </Card>;
}
