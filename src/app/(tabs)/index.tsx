import { useCallback, useEffect, useState } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { Text, View } from 'react-native';
import { Button, Card, Page, ScoreCard } from '../../components/ui';
import { useAuth } from '../../features/user-management/AuthProvider';
import { HomeAssessment } from '../../features/assessment/HomeAssessment';
import { EnvironmentPanel } from '../../features/environment/EnvironmentPanel';
import { kstDate } from '../../lib/kstDate';
import { SignupConfirmation } from '../../features/user-management/SignupConfirmation';
import { clearSignupLinkToken, signupLinkToken } from '../../features/user-management/signupLink';
import { ui } from '../../theme';

export default function HomeScreen() {
  const { session, ready } = useAuth();
  const [signupToken, setSignupToken] = useState(signupLinkToken);
  useEffect(clearSignupLinkToken, []);
  const [date, setDate] = useState(kstDate);
  useFocusEffect(useCallback(() => { setDate(kstDate()); }, []));
  useEffect(() => {
    const timer = setInterval(() => setDate(kstDate()), 30000);
    return () => clearInterval(timer);
  }, []);
  if (signupToken !== null) return <SignupConfirmation token={signupToken} onClose={() => setSignupToken(null)} />;
  return <Page title="오늘도, 편안한 숨을 위해" subtitle={`${date} · 한국 시간(KST)`} liveHome>
    <View style={{ gap: 12 }}>
      <Button label="오늘 기록하기" onPress={() => router.navigate('/record')} />
    </View>
    {!ready ? <Card><Text style={ui.muted}>로그인 상태를 확인하고 있습니다.</Text></Card> :
      !session ? <Card title="오늘의 증상·생활 기록"><Text style={ui.muted}>로그인 후 본인의 오늘 기록을 확인할 수 있습니다.</Text></Card> :
        <HomeAssessment key={`${session.user.id}:${date}`} owner={session.user.id} date={date} />}
    {!ready || !session ? <><ScoreCard compact uncalculated /><EnvironmentPanel key="guest" /></> : null}
    <Card title="오늘의 맞춤 관리"><Text style={ui.muted}>기록과 점수를 바탕으로 한 가이드는 다음 단계에서 제공합니다.</Text></Card>
    <Card title="상태 악화 알림"><Text style={ui.muted}>악화 감지와 알림은 아직 연결되지 않았습니다.</Text></Card>
  </Page>;
}
