import { Text } from 'react-native';
import { Card, ScoreCard } from '../../components/ui';
import { ui } from '../../theme';
import { factorLabels, symptoms, type Day } from '../../../supabase/functions/_shared/insights';

export function DayDetails({ day }: { day: Day }) {
  return <>
    <ScoreCard result={day.assessment ?? undefined} />
    <Card title={`${day.date} 기록 상세`}>
      {!day.record ? <Text style={ui.muted}>저장한 기록이 없습니다.</Text> :
        Object.entries(day.record.symptoms).map(([key, severity]) => {
          const factor = key as keyof typeof symptoms;
          return <Text key={key} style={ui.body}>{symptoms[factor]} {severity}/5{day.assessment ? ` · +${day.assessment.factors[factor]}점` : ''}</Text>;
        })}
      {day.assessment && <Text style={ui.body}>{factorLabels.environmentalRisk} · +{day.assessment.factors.environmentalRisk}점</Text>}
      {day.environment ? <>
        <Text style={ui.muted}>{day.environment.region.name} · PM2.5 {day.environment.air?.pm25} μg/m³ · 실외 습도 {day.environment.weather?.humidity == null ? '정보 없음' : `${day.environment.weather.humidity}%`}</Text>
        <Text style={ui.small}>Open-Meteo/CAMS 모델 · {new Date(day.environment.air!.validAt).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' })} KST</Text>
      </> : <Text style={ui.muted}>이 날짜에 저장된 유효한 환경 근거가 없습니다.</Text>}
      {day.assessment && <Text style={ui.small}>{day.assessment.formulaVersion} · {day.assessment.riskPolicyVersion} · 실외 습도는 점수에서 제외합니다.</Text>}
    </Card>
  </>;
}
