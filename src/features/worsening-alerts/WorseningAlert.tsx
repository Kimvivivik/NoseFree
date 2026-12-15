import { Text } from 'react-native';
import { Card } from '../../components/ui';
import { ui } from '../../theme';
import type { Insights } from '../../../supabase/functions/_shared/insights';

export function WorseningAlert({ alert }: { alert: Insights['alert'] }) {
  if (!alert) return null;
  return <Card title="상태 변화 알림">
    <Text accessibilityRole="alert" style={ui.body}>{[
      alert.rising && '최근 3일 동안 Nose Score가 매일 상승했습니다.',
      alert.high && '최근 3일 모두 높음 구간(70점 이상)이었습니다.',
    ].filter(Boolean).join(' ')}</Text>
    <Text style={ui.body}>{alert.dates.map((date, index) => `${date.slice(5)} ${alert.scores[index]}점`).join(' → ')}</Text>
    <Text style={ui.muted}>최근 증상과 생활환경을 함께 기록해 보세요. {alert.high ? '불편이 지속되면 의료기관에 상담하세요.' : '증상이 심해지거나 지속되면 의료기관에 상담하세요.'}</Text>
    <Text style={ui.small}>NoseFree의 시연용 감지 기준이며 의료 진단이나 검증된 경보가 아닙니다.</Text>
  </Card>;
}
