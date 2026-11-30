// Server configuration validation only. User JWT authentication remains auth.getUser.
interface Environment {
  url?: string;
  appKey?: string;
  publishableKeys?: string;
  anonKey?: string;
}

export function isPublicApiKey(key: string): boolean {
  if (/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) return true;
  if (!/^eyJ[A-Za-z0-9_-]*\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(key)) return false;
  try {
    const claims = JSON.parse(atob(key.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    return claims !== null && claims.role === 'anon';
  } catch { return false; }
}

export function readServerConfig(env: Environment): { url: string; key: string } | null {
  const url = env.url?.trim();
  if (!url) return null;
  try {
    const parsed = new URL(url);
    if (!['http:', 'https:'].includes(parsed.protocol) || !parsed.hostname || parsed.username || parsed.password) return null;
  } catch { return null; }
  let key: unknown;
  if (env.appKey !== undefined) {
    key = env.appKey; // Invalid explicit overrides fail closed; never silently fall back.
  } else if (env.publishableKeys !== undefined) {
    try {
      const keys: unknown = JSON.parse(env.publishableKeys);
      if (keys === null || typeof keys !== 'object' || Array.isArray(keys)) return null;
      key = Object.hasOwn(keys, 'default') ? (keys as Record<string, unknown>).default : env.anonKey;
    } catch { return null; }
  } else { key = env.anonKey; }
  if (typeof key !== 'string' || !isPublicApiKey(key.trim())) return null;
  return { url: url.replace(/\/$/, ''), key: key.trim() };
}
