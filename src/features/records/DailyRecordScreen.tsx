import { useCallback, useEffect, useRef, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Button, Card, Page, PreviewModal } from '../../components/ui';
import { AuthPanel } from '../user-management/AuthPanel';
import { useAuth } from '../user-management/AuthProvider';
import { dailyRecords, RecordApiError } from './api';
import { colors, ui } from '../../theme';
import { symptoms } from '../../../supabase/functions/_shared/insights';
import { isRecordDate, validateRecord, ValidationError } from '../../../supabase/functions/_shared/daily-record';
import type { DailyRecord, FieldErrors, SymptomKey } from '../../../supabase/functions/_shared/daily-record';

import { kstDate as localDate, shiftDate } from '../../lib/kstDate';

const symptomLabels = Object.entries(symptoms) as [SymptomKey, string][];
const tabs = ['오늘 기록', '지난 기록', '환경 기록'] as const;
function emptyForm() {
  return { symptoms: { nasalCongestion: null, sneezing: null, runnyNose: null, nasalDryness: null } as Record<SymptomKey, number | null>, sleepHours: '', wentOutside: null as boolean | null, tookMedication: null as boolean | null, gargleCount: '' };
}
function formOf(record: DailyRecord | null) {
  return record ? { symptoms: { ...record.symptoms }, sleepHours: String(record.lifestyle.sleepHours), wentOutside: record.lifestyle.wentOutside, tookMedication: record.lifestyle.tookMedication, gargleCount: record.lifestyle.gargleCount === null ? '' : String(record.lifestyle.gargleCount) } : emptyForm();
}
function numberInput(value: string) { return /^\d+(\.\d+)?$/.test(value.trim()) ? Number(value) : NaN; }

export default function DailyRecordScreen() {
  const { session, ready } = useAuth();
  const { date } = useLocalSearchParams<{ date?: string }>();
  // Switching accounts unmounts all form/history state and invalidates late responses.
  return session && ready ? <AuthenticatedRecords key={session.user.id} requestedDate={date} /> :
    <Page title="나의 하루 기록" subtitle="로그인 후 본인의 증상·생활정보를 기록해 주세요.">
      <AuthPanel /><Card title="일일 기록 서버 연결"><Text style={ui.muted}>날짜당 하나의 기록을 저장하고 다시 조회·수정할 수 있습니다. 로그인 전에는 개인 기록을 조회하지 않습니다.</Text></Card>
    </Page>;
}

function AuthenticatedRecords({ requestedDate }: { requestedDate?: string }) {
  const [tab, setTab] = useState<(typeof tabs)[number]>('오늘 기록');
  const [date, setDate] = useState(() => isRecordDate(requestedDate) && requestedDate <= localDate() ? requestedDate : localDate());
  const [dateInput, setDateInput] = useState(date);
  const [form, setForm] = useState(emptyForm);
  const [record, setRecord] = useState<DailyRecord | null>(null);
  const [loadedDate, setLoadedDate] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [message, setMessage] = useState('');
  const [pendingDate, setPendingDate] = useState<string | null>(null);
  const [history, setHistory] = useState<DailyRecord[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState('');
  const [historyVersion, setHistoryVersion] = useState(0);
  const version = useRef(0), saveLock = useRef(false), alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; version.current++; }; }, []);

  const load = useCallback(async (target: string) => {
    const request = ++version.current;
    setLoading(true); setLoadedDate(''); setMessage(''); setErrors({});
    setRecord(null); setForm(emptyForm()); setDirty(false);
    try {
      const found = await dailyRecords.find(target);
      if (!alive.current || request !== version.current) return;
      setRecord(found); setForm(formOf(found)); setLoadedDate(target); setDirty(false);
    } catch (error) {
      if (alive.current && request === version.current) setMessage(error instanceof Error ? error.message : '기록을 불러오지 못했습니다.');
    } finally { if (alive.current && request === version.current) setLoading(false); }
  }, []);
  useEffect(() => { void load(date); }, [date, load]);
  useEffect(() => {
    if (tab !== '지난 기록') return;
    let active = true;
    const end = localDate(); const start = shiftDate(end, -29);
    setHistoryLoading(true); setHistoryError(''); setHistory([]);
    dailyRecords.list(start, end).then(records => { if (active) setHistory(records); })
      .catch(error => { if (active) setHistoryError(error instanceof Error ? error.message : '지난 기록 조회에 실패했습니다.'); })
      .finally(() => { if (active) setHistoryLoading(false); });
    return () => { active = false; };
  }, [tab, historyVersion]);

  const previousLink = useRef(requestedDate);
  useEffect(() => {
    if (loading || saving || !requestedDate || requestedDate === previousLink.current) return;
    previousLink.current = requestedDate;
    if (isRecordDate(requestedDate) && requestedDate <= localDate()) changeDate(requestedDate);
  }, [requestedDate, loading, saving, dirty]);

  function changeDate(target: string) {
    if (!isRecordDate(target)) { setErrors({ recordDate: 'YYYY-MM-DD 형식의 실제 날짜를 입력해 주세요.' }); return; }
    if (saving || loading) return;
    if (dirty) { setPendingDate(target); return; }
    setDateInput(target); setDate(target); setTab('오늘 기록');
    if (target === date) void load(target);
  }
  function edit(patch: Partial<ReturnType<typeof emptyForm>>) {
    setForm(previous => ({ ...previous, ...patch })); setDirty(true); setErrors({}); setMessage('');
  }
  async function save() {
    if (saveLock.current || loading || loadedDate !== date) return;
    let input;
    try {
      input = validateRecord({ recordDate: date, symptoms: form.symptoms, lifestyle: {
        sleepHours: numberInput(form.sleepHours), wentOutside: form.wentOutside, tookMedication: form.tookMedication,
        gargleCount: form.gargleCount.trim() === '' ? null : numberInput(form.gargleCount),
      } });
    } catch (error) {
      if (error instanceof ValidationError) setErrors(error.fields);
      setMessage('오류가 표시된 항목을 확인해 주세요.'); return;
    }
    saveLock.current = true; setSaving(true); setErrors({}); setMessage('');
    const request = ++version.current;
    try {
      const saved = await dailyRecords.save(input, record !== null);
      if (!alive.current || request !== version.current) return;
      setRecord(saved); setForm(formOf(saved)); setDirty(false);
      setMessage(`${saved.recordDate} 기록을 서버에 저장했습니다.`); setHistoryVersion(previous => previous + 1);
    } catch (error) {
      if (!alive.current || request !== version.current) return;
      setMessage(error instanceof Error ? error.message : '저장에 실패했습니다. 입력은 유지됩니다.');
      if (error instanceof RecordApiError) setErrors(error.fields);
    } finally { saveLock.current = false; if (alive.current && request === version.current) setSaving(false); }
  }
  const disabled = loading || saving || loadedDate !== date;
  const fieldError = (name: string) => errors[name] ? <Text accessibilityRole="alert" style={styles.error}>{errors[name]}</Text> : null;
  return <Page title="나의 하루 기록" subtitle="증상·생활정보를 본인 계정에 저장합니다." liveRecords
    footer={tab === '오늘 기록' ? <Button label={saving ? '서버에 저장 중…' : record ? '기록 수정 저장' : '일일 기록 저장'} disabled={disabled || !dirty} onPress={save} /> : undefined}>
    <AuthPanel />
    <View accessibilityRole="tablist" style={styles.tabs}>
      {tabs.map(item => <Pressable key={item} accessibilityRole="tab" accessibilityState={{ selected: tab === item, disabled: saving }} disabled={saving} onPress={() => setTab(item)} style={[styles.tab, tab === item && { backgroundColor: colors.white }]}><Text style={{ color: tab === item ? colors.primary : colors.muted, fontWeight: '600', fontSize: 14 }}>{item}</Text></Pressable>)}
    </View>
    {tab !== '환경 기록' ? <Card title="기록 날짜">
      <TextInput accessibilityLabel="기록 날짜 YYYY-MM-DD" value={dateInput} onChangeText={setDateInput} placeholder="YYYY-MM-DD" placeholderTextColor={colors.muted} editable={!loading && !saving} style={styles.dateInput} />
      <Button label="이 날짜 기록 조회" secondary disabled={loading || saving} onPress={() => changeDate(dateInput.trim())} />
      {fieldError('recordDate')}<Text style={ui.small}>한국 시간(KST) 기준 · 다른 날짜는 위 버튼으로 조회해 주세요.</Text>
    </Card> : null}
    {tab === '오늘 기록' ? <>
      <Text style={ui.sectionTitle}>{date} · {record ? '저장된 기록 수정' : '일일 기록'}</Text>
      {loading ? <Text accessibilityLiveRegion="polite" style={ui.muted}>서버에서 기록을 불러오고 있어요.</Text> : null}
      {!loading && loadedDate !== date ? <Button label="기록 다시 불러오기" secondary onPress={() => void load(date)} /> : null}
      <Text style={ui.muted}>0 = 증상 없음 · 5 = 매우 심함</Text>
      <View style={ui.card}>{symptomLabels.map(([key, label]) => <View key={key} style={{ gap: 10 }}>
        <View style={ui.between}><Text style={ui.body}>{label}</Text><Text style={ui.muted}>{form.symptoms[key] ?? '미선택'}</Text></View>
        <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ flexDirection: 'row', gap: 6 }}>{[0, 1, 2, 3, 4, 5].map(value =>
          <Pressable key={value} accessibilityRole="radio" accessibilityLabel={`${label} ${value}점`} accessibilityState={{ checked: form.symptoms[key] === value, disabled }} disabled={disabled} onPress={() => edit({ symptoms: { ...form.symptoms, [key]: value } })} style={[styles.step, form.symptoms[key] === value && styles.selected]}><Text style={{ fontSize: 16, color: form.symptoms[key] === value ? colors.white : colors.ink }}>{value}</Text></Pressable>)}
        </View>{fieldError(`symptoms.${key}`)}
      </View>)}</View>
      <Card title="생활정보">
        <View style={ui.between}><Text style={ui.body}>수면 시간</Text><View style={ui.row}><TextInput accessibilityLabel="수면 시간" value={form.sleepHours} onChangeText={sleepHours => edit({ sleepHours })} keyboardType="decimal-pad" editable={!disabled} style={styles.input} maxLength={8} /><Text style={ui.muted}>시간</Text></View></View>{fieldError('lifestyle.sleepHours')}
        <BooleanInput label="외출 여부" value={form.wentOutside} disabled={disabled} onChange={wentOutside => edit({ wentOutside })} />{fieldError('lifestyle.wentOutside')}
        <BooleanInput label="복약 여부" value={form.tookMedication} disabled={disabled} onChange={tookMedication => edit({ tookMedication })} />{fieldError('lifestyle.tookMedication')}
        <View style={ui.between}><Text style={ui.body}>가글 횟수 <Text style={ui.small}>(선택)</Text></Text><TextInput accessibilityLabel="가글 횟수 선택 입력" placeholder="미입력" placeholderTextColor={colors.muted} value={form.gargleCount} onChangeText={gargleCount => edit({ gargleCount })} keyboardType="number-pad" editable={!disabled} style={styles.input} maxLength={10} /></View>{fieldError('lifestyle.gargleCount')}
      </Card>
      {record ? <Text style={ui.small}>서버 저장 시각: {new Date(record.updatedAt).toLocaleString('ko-KR')}</Text> : null}
      {dirty ? <Text style={ui.muted}>아직 저장하지 않은 변경사항이 있습니다.</Text> : null}
      <Text style={ui.small}>환경정보가 없어도 저장할 수 있습니다. 홈에서 선택한 오늘의 환경 근거를 리포트에 사용합니다.</Text>
    </> : tab === '지난 기록' ? <>
      <View style={ui.between}><Text style={ui.sectionTitle}>최근 30일 저장 기록</Text><Button label="새로고침" secondary disabled={historyLoading} onPress={() => setHistoryVersion(previous => previous + 1)} /></View>
      {historyLoading ? <Text style={ui.muted}>기록 목록을 불러오고 있어요.</Text> : null}
      {historyError ? <Text accessibilityRole="alert" style={styles.error}>{historyError}</Text> : null}
      {!historyLoading && !historyError && history.length === 0 ? <Text style={ui.muted}>저장된 기록이 없습니다. 더 오래된 기록은 날짜를 입력해 조회할 수 있어요.</Text> : null}
      {history.map(item => <Card key={item.recordId} title={item.recordDate}>
        <Text style={ui.body}>코막힘 {item.symptoms.nasalCongestion} · 재채기 {item.symptoms.sneezing} · 콧물 {item.symptoms.runnyNose} · 건조 {item.symptoms.nasalDryness}</Text>
        <Text style={ui.muted}>수면 {item.lifestyle.sleepHours}시간 · 외출 {item.lifestyle.wentOutside ? '예' : '아니요'} · 복약 {item.lifestyle.tookMedication ? '예' : '아니요'} · 가글 {item.lifestyle.gargleCount ?? '미입력'}</Text>
        <Button label="기록 상세·수정" secondary disabled={loading || saving} onPress={() => changeDate(item.recordDate)} />
      </Card>)}
    </> : <Card title="날짜별 환경 근거"><Text style={ui.muted}>리포트에서는 해당 날짜에 저장된 환경 근거와 점수를 함께 볼 수 있습니다.</Text><Button secondary label="리포트에서 확인" onPress={() => router.navigate({ pathname: '/report', params: { date } })} /></Card>}
    {message ? <Text accessibilityLiveRegion="polite" style={ui.body}>{message}</Text> : null}
    <PreviewModal title="날짜를 다시 조회할까요?" visible={pendingDate !== null} onClose={() => setPendingDate(null)}>
      <Text style={ui.body}>저장하지 않은 입력이 초기화됩니다. 서버에 저장된 기록은 삭제하지 않습니다.</Text>
      <Button label="입력 취소 후 조회" onPress={() => { const target = pendingDate!; setPendingDate(null); setDirty(false); setDateInput(target); setDate(target); setTab('오늘 기록'); if (target === date) void load(target); }} />
    </PreviewModal>
  </Page>;
}

function BooleanInput({ label, value, disabled, onChange }: { label: string; value: boolean | null; disabled: boolean; onChange: (value: boolean) => void }) {
  return <View style={ui.between}><Text style={ui.body}>{label}</Text><View accessibilityRole="radiogroup" accessibilityLabel={label} style={ui.row}>{[true, false].map(option => <Pressable key={String(option)} accessibilityRole="radio" accessibilityLabel={`${label} ${option ? '예' : '아니요'}`} accessibilityState={{ checked: value === option, disabled }} disabled={disabled} onPress={() => onChange(option)} style={[styles.boolean, value === option && { backgroundColor: colors.mint }]}><Text style={{ color: value === option ? colors.primary : colors.muted }}>{value === option ? '●' : '○'} {option ? '예' : '아니요'}</Text></Pressable>)}</View></View>;
}
const styles = StyleSheet.create({
  tabs: { flexDirection: 'row', padding: 4, backgroundColor: '#EAF1ED', borderRadius: 13 },
  tab: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 10 },
  step: { flex: 1, minHeight: 44, borderRadius: 12, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background },
  selected: { backgroundColor: colors.primary, borderColor: colors.primary },
  input: { minHeight: 44, width: 90, borderWidth: 1, borderColor: colors.line, borderRadius: 10, padding: 10, textAlign: 'center', fontSize: 16, color: colors.ink, backgroundColor: colors.background },
  dateInput: { minHeight: 48, borderWidth: 1, borderColor: colors.line, borderRadius: 10, padding: 12, fontSize: 16, color: colors.ink },
  boolean: { minHeight: 44, paddingHorizontal: 10, borderRadius: 10, justifyContent: 'center' },
  error: { fontSize: 14, lineHeight: 22, color: '#A73340' },
});
