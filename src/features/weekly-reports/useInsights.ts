import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import type { Insights, Period } from '../../../supabase/functions/_shared/insights';
import { insightsApi } from './api';

type State = { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; data: Insights };

export function useInsights(owner: string, period: Period, date: string) {
  const [version, setVersion] = useState(0);
  const [result, setResult] = useState<{ key: string; state: State } | null>(null);
  const key = `${owner}:${period}:${date}:${version}`;
  useFocusEffect(useCallback(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      controller.abort();
      setResult({ key, state: { status: 'error', message: '분석 조회 시간이 초과되었습니다.' } });
    }, 15000);
    setResult({ key, state: { status: 'loading' } });
    insightsApi.load(owner, period, controller.signal).then(data => {
      if (!controller.signal.aborted) setResult({ key, state: { status: 'ready', data } });
    }).catch(error => {
      if (!controller.signal.aborted) setResult({ key, state: { status: 'error', message: error.message } });
    }).finally(() => clearTimeout(timer));
    return () => { clearTimeout(timer); controller.abort(); };
  }, [key, owner, period]));
  const reload = useCallback(() => setVersion(previous => previous + 1), []);
  return {
    state: result?.key === key ? result.state : { status: 'loading' } as const,
    reload,
  };
}
