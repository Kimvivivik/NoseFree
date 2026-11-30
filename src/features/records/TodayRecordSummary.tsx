import { useCallback, useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Button, Card } from '../../components/ui';
import { ui } from '../../theme';
import { dailyRecords } from './api';
import { createTodayReader, type TodayState } from './todayReader';

export function TodayRecordSummary({ owner, date, onStateChange }: { owner: string; date: string; onStateChange?: (state: TodayState) => void }) {
  const [state, setState] = useState<TodayState>({ status: 'loading' });
  const reader = useMemo(() => createTodayReader(owner, date, dailyRecords.find, next => { setState(next); onStateChange?.(next); }), [owner, date, onStateChange]);
  useFocusEffect(useCallback(() => {
    void reader.load();
    return () => { reader.invalidate(); onStateChange?.({ status: 'loading' }); };
  }, [reader, onStateChange]));

  return <Card title="오늘의 증상·생활 기록">
    <Text style={ui.small}>{date} · KST · 본인 저장 기록</Text>
    {state.status === 'loading' ? <Text accessibilityLiveRegion="polite" style={ui.muted}>오늘 기록을 불러오는 중입니다.</Text> :
      state.status === 'error' ? <><Text accessibilityRole="alert" style={ui.muted}>기록을 불러오지 못했습니다.</Text><Button secondary label="오늘 기록 다시 조회" onPress={() => void reader.load()} /></> :
      !state.record ? <Text style={ui.muted}>오늘 저장한 기록이 없습니다. 기록 탭에서 입력해 주세요.</Text> : <>
        <View style={{ gap: 6 }}>
          <Text style={ui.body}>코막힘 {state.record.symptoms.nasalCongestion}/5 · 재채기 {state.record.symptoms.sneezing}/5</Text>
          <Text style={ui.body}>콧물 {state.record.symptoms.runnyNose}/5 · 코 건조 {state.record.symptoms.nasalDryness}/5</Text>
        </View>
        <Text style={ui.body}>수면 {state.record.lifestyle.sleepHours}시간</Text>
        <Text style={ui.body}>외출 {state.record.lifestyle.wentOutside ? '예' : '아니요'} · 복약 {state.record.lifestyle.tookMedication ? '예' : '아니요'}</Text>
        <Text style={ui.body}>가글 {state.record.lifestyle.gargleCount === null ? '미입력' : `${state.record.lifestyle.gargleCount}회`}</Text>
        <Text style={ui.small}>서버 저장 시각: {new Date(state.record.updatedAt).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' })} (KST)</Text>
      </>}
  </Card>;
}
