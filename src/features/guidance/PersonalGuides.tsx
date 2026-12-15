import { useState } from 'react';
import { Text } from 'react-native';
import { Button, Card, PreviewModal } from '../../components/ui';
import { ui } from '../../theme';
import type { Insights } from '../../../supabase/functions/_shared/insights';

export function PersonalGuides({ guides }: { guides: Insights['guides'] }) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = guides.find(guide => guide.id === selectedId);
  return <>
    <Card title="오늘의 맞춤 관리">
      {guides.length === 0 ? <Text style={ui.muted}>현재 기록에서 해당하는 관리 가이드가 없습니다.</Text> :
        guides.map(guide => <Card key={guide.id} title={guide.title}>
          <Text style={ui.body}>{guide.reason}</Text>
          <Button secondary label={`${guide.title} 보기`} onPress={() => setSelectedId(guide.id)} />
        </Card>)}
    </Card>
    <PreviewModal title={selected?.title ?? ''} visible={!!selected} onClose={() => setSelectedId(null)}>
      {selected && <>
        <Text style={ui.body}>{selected.reason}</Text>
        <Text style={ui.body}>{selected.detail}</Text>
        <Text style={ui.small}>자가관리 참고용입니다. 증상이 지속되거나 악화되면 의료기관에 상담하고, 처방은 의료진의 안내를 따라 주세요.</Text>
      </>}
    </PreviewModal>
  </>;
}
