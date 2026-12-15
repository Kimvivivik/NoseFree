import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Card } from '../../components/ui';
import { colors, ui } from '../../theme';
import { symptoms, type Day } from '../../../supabase/functions/_shared/insights';
import type { SymptomKey } from '../../../supabase/functions/_shared/daily-record';

type Metric = 'score' | SymptomKey;
const conditionColors = { GOOD: colors.good, CAUTION: colors.caution, HIGH: colors.high };
const conditionLabels = { GOOD: '양호', CAUTION: '주의', HIGH: '높음' };

export function TrendsChart({ days, onDay }: { days: Day[]; onDay: (day: Day) => void }) {
  const [metric, setMetric] = useState<Metric>('score');
  const [selectedDate, setSelectedDate] = useState('');
  const metrics: [Metric, string][] = [['score', 'Nose Score'], ...Object.entries(symptoms) as [SymptomKey, string][]];
  const selected = days.find(day => day.date === selectedDate);
  return <Card title="점수와 증상 변화 추이">
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
      {metrics.map(([id, label]) => <Pressable key={id} accessibilityRole="button" accessibilityState={{ selected: metric === id }}
        onPress={() => setMetric(id)} style={{ minHeight: 44, padding: 10, backgroundColor: metric === id ? colors.mint : colors.background, borderRadius: 10 }}>
        <Text style={ui.body}>{label}</Text>
      </Pressable>)}
    </View>
    <Text style={ui.small}>{metric === 'score' ? '0–100점 · 양호 0–34 · 주의 35–69 · 높음 70–100' : '0–5점 · 0 증상 없음 · 5 매우 심함'}</Text>
    <ScrollView horizontal showsHorizontalScrollIndicator>
      <View style={{ flexDirection: 'row', gap: 5 }}>
        {days.map(day => {
          const value = metric === 'score' ? day.assessment?.score : day.record?.symptoms[metric];
          const condition = metric === 'score' ? day.assessment?.condition : undefined;
          const annotation = value === undefined ? day.record ? '미계산' : '기록 없음' : `${value}점${condition ? ' ' + conditionLabels[condition] : ''}`;
          return <Pressable key={day.date} accessibilityRole="button" accessibilityLabel={`${day.date} ${annotation}`}
            accessibilityState={{ selected: selectedDate === day.date }} onPress={() => { setSelectedDate(day.date); onDay(day); }}
            style={{ width: 63, alignItems: 'center', justifyContent: 'flex-end', gap: 4, paddingVertical: 6, borderRadius: 8,
              backgroundColor: selectedDate === day.date ? colors.mint : colors.background }}>
            <Text style={ui.small}>{value ?? (day.record ? '미계산' : '미기록')}</Text>
            <View style={{ height: 116, justifyContent: 'flex-end' }}>
              {value !== undefined && <View style={{ width: 22, height: Math.max(2, 112 * value / (metric === 'score' ? 100 : 5)),
                borderRadius: 4, backgroundColor: condition ? conditionColors[condition] : colors.primary }} />}
            </View>
            <Text style={ui.small}>{day.date.slice(5)}</Text>
          </Pressable>;
        })}
      </View>
    </ScrollView>
    <Text accessibilityLiveRegion="polite" style={ui.small}>{selected ? `${selected.date} 상세를 아래에서 확인하세요.` : '날짜를 선택하면 기록 상세를 확인할 수 있어요. 미기록·미계산은 막대를 표시하지 않습니다.'}</Text>
  </Card>;
}
