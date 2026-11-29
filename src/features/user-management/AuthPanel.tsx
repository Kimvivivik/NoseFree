import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { Button, Card } from '../../components/ui';
import { supabase } from '../../lib/supabase';
import { useAuth } from './AuthProvider';
import { colors, ui } from '../../theme';

export function AuthPanel() {
  const { session, ready, error } = useAuth();
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  async function submit() {
    if (!supabase || busy) return;
    const address = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address) || password.length < 8) {
      setMessage('이메일과 8자 이상의 비밀번호를 입력해 주세요.'); return;
    }
    setBusy(true); setMessage('');
    try {
      const result = mode === 'signup' ? await supabase.auth.signUp({ email: address, password }) : await supabase.auth.signInWithPassword({ email: address, password });
      if (result.error) {
        const code = result.error.code;
        setMessage(code === 'email_not_confirmed' ? '이메일 인증 후 다시 로그인해 주세요.' : code === 'invalid_credentials' ? '이메일 또는 비밀번호를 확인해 주세요.' : code === 'weak_password' ? '프로젝트의 비밀번호 보안 조건을 충족해 주세요.' : '인증 요청을 처리하지 못했습니다. 연결 상태와 계정 설정을 확인해 주세요.');
      } else {
        setPassword('');
        if (mode === 'signup' && !result.data.session) {
          setMessage('인증 메일을 확인한 뒤 이 화면으로 돌아와 로그인해 주세요.'); setMode('login');
        }
      }
    } catch { setMessage('인증 서버에 연결하지 못했습니다. 다시 시도해 주세요.'); }
    finally { setBusy(false); }
  }
  async function logout() {
    if (!supabase || busy) return;
    setBusy(true); setMessage('');
    try {
      const { error } = await supabase.auth.signOut({ scope: 'local' });
      if (error) setMessage('로그아웃하지 못했습니다. 다시 시도해 주세요.');
      setPassword('');
    } catch { setMessage('로그아웃하지 못했습니다. 다시 시도해 주세요.'); }
    finally { setBusy(false); }
  }
  return <Card title={session ? '내 계정' : mode === 'login' ? '이메일 로그인' : '회원가입'}>
    {!ready ? <Text style={ui.muted}>로그인 상태를 확인하고 있어요.</Text> : null}
    {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
    {session ? <><Text style={ui.body}>{session.user.email}</Text><Button label={busy ? '로그아웃 중…' : '로그아웃'} secondary disabled={busy} onPress={logout} /></> : <>
      <Text style={ui.muted}>로그인하면 본인의 일일 기록을 서버에 저장하고 다시 불러올 수 있어요.</Text>
      <TextInput accessibilityLabel="이메일" autoComplete="email" keyboardType="email-address" autoCapitalize="none" autoCorrect={false} placeholder="이메일" placeholderTextColor={colors.muted} value={email} onChangeText={setEmail} editable={ready && !busy && !!supabase} style={styles.input} />
      <TextInput accessibilityLabel="비밀번호" autoCapitalize="none" autoCorrect={false} secureTextEntry placeholder="비밀번호 (8자 이상)" placeholderTextColor={colors.muted} value={password} onChangeText={setPassword} editable={ready && !busy && !!supabase} style={styles.input} />
      <Button label={busy ? '처리 중…' : mode === 'login' ? '로그인' : '회원가입'} disabled={!ready || busy || !supabase} onPress={submit} />
      <Button label={mode === 'login' ? '처음이신가요? 회원가입' : '이미 계정이 있나요? 로그인'} secondary disabled={busy} onPress={() => { setMode(mode === 'login' ? 'signup' : 'login'); setMessage(''); setPassword(''); }} />
    </>}
    {message ? <View accessibilityLiveRegion="polite"><Text style={ui.body}>{message}</Text></View> : null}
  </Card>;
}
const styles = StyleSheet.create({
  input: { borderWidth: 1, borderColor: colors.line, borderRadius: 12, padding: 14, fontSize: 16, color: colors.ink, minHeight: 48, backgroundColor: colors.background },
  error: { color: '#A73340', fontSize: 14, lineHeight: 22 },
});
