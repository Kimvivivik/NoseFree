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
      <Button secondary label="나의 리포트 보기" onPress={() => router.navigate('/report')} />
    </View>
    {!ready ? <Card><Text style={ui.muted}>로그인 상태를 확인하고 있습니다.</Text></Card> :
      !session ? <Card title="오늘의 증상·생활 기록"><Text style={ui.muted}>로그인 후 본인의 오늘 기록을 확인할 수 있습니다.</Text></Card> :
        <HomeAssessment key={`${session.user.id}:${date}`} owner={session.user.id} date={date} />}
    {!ready || !session ? <><ScoreCard compact /><EnvironmentPanel key="guest" /></> : null}
  </Page>;
}
