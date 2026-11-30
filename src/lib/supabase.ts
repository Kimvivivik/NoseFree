import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, processLock } from '@supabase/supabase-js';
import { Platform } from 'react-native';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim();
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
export const supabaseUrl = url?.replace(/\/$/, '');
export const supabasePublishableKey = key;
function validUrl(value: string) {
  try { const parsed = new URL(value); return ['https:', 'http:'].includes(parsed.protocol) && !!parsed.hostname && !parsed.username && !parsed.password; }
  catch { return false; }
}
// Do not invent credentials or silently fall back to mock persistence.
export const configurationError = !url || !key
  ? 'Supabase 연결 설정이 없습니다. README의 E2E 설정 절차를 확인해 주세요.'
  : !validUrl(url) || !(key.startsWith('sb_publishable_') || key.startsWith('eyJ'))
    ? 'Supabase URL 또는 publishable key 형식을 확인해 주세요.'
    : key.startsWith('eyJ') && (() => {
      // Legacy anon keys are allowed; legacy service-role keys must never enter a client.
      try { return JSON.parse(atob(key.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).role !== 'anon'; }
      catch { return true; }
    })() ? '클라이언트에는 publishable 또는 anon key만 사용할 수 있습니다.' : null;

export const supabase = !configurationError && url && key ? createClient(url, key, {
  auth: {
    ...(Platform.OS !== 'web' ? { storage: AsyncStorage } : {}),
    persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, lock: processLock,
  },
}) : null;
