import { useRef, useState } from 'react';
import { Platform, StyleSheet, Text, TextInput, View } from 'react-native';
import { Button, Card } from '../../components/ui';
import { supabase } from '../../lib/supabase';
import { useAuth } from './AuthProvider';
import { authErrorMessage, courseworkSignupUnavailable, requestCourseworkSignup, requestSignup, resendSignup, signupRedirect, validateCredentials } from './signup';
import { colors, ui } from '../../theme';

const courseworkSignup = process.env.EXPO_PUBLIC_COURSEWORK_SIGNUP === 'true';

type Mode = 'login' | 'signup' | 'confirmation' | 'resend';

export function AuthPanel() {
  const { session, ready, error } = useAuth();
  const [mode, setMode] = useState<Mode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const pending = useRef(false);
  const disabled = !ready || busy || !supabase;

  function changeMode(next: Mode, notice = '') {
    setMode(next);
    setPassword('');
    setConfirmation('');
    setVisible(false);
    setMessage(notice);
  }

  async function submit() {
    if (!supabase || !ready || pending.current) return;
    const address = email.trim();
    const resending = mode === 'resend' || mode === 'confirmation';
    const validation = validateCredentials(address, resending ? undefined : password, mode === 'signup' ? confirmation : undefined);
    if (validation) return setMessage(validation);

    pending.current = true;
    setBusy(true);
    setMessage('');
    try {
      if (mode === 'signup' && courseworkSignup) {
        const signedIn = await requestCourseworkSignup(supabase.auth, address, password);
        if (signedIn) changeMode('login');
        else setMessage(courseworkSignupUnavailable);
        return;
      }

      const redirect = signupRedirect(Platform.OS === 'web' ? window.location.origin : undefined);
      if (mode === 'signup') {
        changeMode('confirmation', await requestSignup(supabase.auth, address, password, redirect));
      } else if (resending) {
        changeMode('confirmation', await resendSignup(supabase.auth, address, redirect));
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email: address, password });
        if (error) throw error;
        changeMode('login');
      }
    } catch (failure) {
      setMessage(authErrorMessage(failure instanceof Error ? failure : {}));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  async function logout() {
    if (!supabase || pending.current) return;
    pending.current = true;
    setBusy(true);
    setMessage('');
    try {
      const { error } = await supabase.auth.signOut({ scope: 'local' });
      if (error) throw error;
      changeMode('login');
    } catch {
      setMessage('로그아웃하지 못했습니다. 다시 시도해 주세요.');
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  const title = { login: '이메일 로그인', signup: '회원가입', confirmation: '이메일 인증 안내', resend: '인증 메일 재발송' }[mode];
  return <Card title={session ? '내 계정' : title}>
    {!ready && <Text style={ui.muted}>로그인 상태를 확인하고 있어요.</Text>}
    {error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
    {session ? <>
      <Text style={ui.body}>{session.user.email}</Text>
      <Button label={busy ? '로그아웃 중…' : '로그아웃'} secondary disabled={busy} onPress={logout} />
    </> : <>
      {mode === 'login' && <Text style={ui.muted}>로그인하면 본인의 일일 기록을 저장하고 다시 불러올 수 있어요.</Text>}
      {mode === 'signup' && <Text style={ui.muted}>{courseworkSignup
        ? '과제 검증용 회원가입입니다. 비밀번호는 8자 이상 입력해 주세요.'
        : '비밀번호는 8자 이상 입력해 주세요. 이메일 인증 후 서비스를 이용할 수 있어요.'}</Text>}
      {mode === 'confirmation' ? <Text style={ui.body}>{email.trim()}</Text> :
        <TextInput accessibilityLabel="이메일" autoComplete="email" keyboardType="email-address" autoCapitalize="none"
          autoCorrect={false} placeholder="이메일" placeholderTextColor={colors.muted} value={email}
          onChangeText={setEmail} editable={!disabled} style={styles.input} />}
      {(mode === 'signup' || mode === 'login') && <>
        <TextInput accessibilityLabel="비밀번호" autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
          autoCapitalize="none" autoCorrect={false} secureTextEntry={!visible} placeholder="비밀번호"
          placeholderTextColor={colors.muted} value={password} onChangeText={setPassword} editable={!disabled} style={styles.input} />
        {mode === 'signup' && <TextInput accessibilityLabel="비밀번호 확인" autoComplete="new-password" autoCapitalize="none"
          autoCorrect={false} secureTextEntry={!visible} placeholder="비밀번호 확인" placeholderTextColor={colors.muted}
          value={confirmation} onChangeText={setConfirmation} editable={!disabled} style={styles.input} />}
        <Button label={visible ? '비밀번호 숨기기' : '비밀번호 표시'} secondary disabled={disabled} onPress={() => setVisible(!visible)} />
      </>}
      <Button label={busy ? '처리 중…' : mode === 'login' ? '로그인' : mode === 'signup' ? '회원가입' : '인증 메일 다시 보내기'}
        disabled={disabled} onPress={submit} />
      <Button label={mode === 'login' ? '처음이신가요? 회원가입' : '로그인 화면으로'} secondary disabled={busy}
        onPress={() => changeMode(mode === 'login' ? 'signup' : 'login')} />
      {mode === 'login' && !courseworkSignup && <Button label="인증 메일 다시 받기" secondary disabled={busy} onPress={() => changeMode('resend')} />}
      {mode === 'confirmation' && <Button label="다른 이메일 입력" secondary disabled={busy} onPress={() => changeMode('resend')} />}
    </>}
    {message ? <View accessibilityLiveRegion="polite"><Text style={ui.body}>{message}</Text></View> : null}
  </Card>;
}

const styles = StyleSheet.create({
  input: { borderWidth: 1, borderColor: colors.line, borderRadius: 12, padding: 14, fontSize: 16, color: colors.ink, minHeight: 48, backgroundColor: colors.background },
  error: { color: '#A73340', fontSize: 14, lineHeight: 22 },
});
