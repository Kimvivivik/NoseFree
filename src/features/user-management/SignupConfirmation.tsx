import { useRef, useState } from 'react';
import { Text } from 'react-native';
import { router } from 'expo-router';
import { Button, Card, Page } from '../../components/ui';
import { supabase } from '../../lib/supabase';
import { ui } from '../../theme';
import { authErrorMessage, verifySignup } from './signup';

export function SignupConfirmation({ token, onClose }: { token: string; onClose: () => void }) {
  const [status, setStatus] = useState<'idle' | 'busy' | 'success'>('idle');
  const [message, setMessage] = useState('');
  const pending = useRef(false);

  async function confirm() {
    if (!supabase || !token || pending.current) return;
    pending.current = true;
    setStatus('busy');
    try {
      await verifySignup(supabase.auth, token);
      setMessage('');
      setStatus('success');
    } catch (failure) {
      setMessage(authErrorMessage(failure instanceof Error ? failure : {}));
      setStatus('idle');
    } finally {
      pending.current = false;
    }
  }

  return <Page title="이메일 인증" subtitle="NoseFree 회원가입" liveHome>
    <Card>
      {status === 'success' ? <>
        <Text accessibilityLiveRegion="polite" style={ui.body}>이메일 인증이 완료됐습니다. 이제 기록을 이용할 수 있어요.</Text>
        <Button label="홈으로" onPress={onClose} />
      </> : <>
        <Text accessibilityLiveRegion="polite" style={ui.body}>{message || (token
          ? '이메일 주소를 인증하고 이 브라우저에서 해당 계정으로 로그인합니다.'
          : '인증 링크가 올바르지 않습니다. 인증 메일을 다시 받아 주세요.')}</Text>
        {token && <Button label={status === 'busy' ? '인증 중…' : '이메일 인증 완료하기'}
          disabled={status === 'busy' || !supabase} onPress={confirm} />}
        {!supabase && <Text style={ui.muted}>인증 서버 연결 설정을 확인해 주세요.</Text>}
        <Button label="로그인·인증 메일 재발송" secondary disabled={status === 'busy'}
          onPress={() => { onClose(); router.navigate('/record'); }} />
      </>}
    </Card>
  </Page>;
}
