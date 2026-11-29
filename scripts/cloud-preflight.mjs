// Read-only readiness probe. Never prints keys, tokens, raw Auth responses, or user data.
import { loadEnvFile } from 'node:process';

try { loadEnvFile('.env.local'); }
catch { console.error('Missing or unreadable .env.local'); process.exit(2); }
const url = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim();
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
let parsed;
try { parsed = new URL(url); } catch {}
const validUrl = parsed?.protocol === 'https:' && /^[a-z0-9]+\.supabase\.co$/.test(parsed.hostname) && !parsed.username && !parsed.password;
const report = {
  urlConfigured: !!url,
  urlFormatValid: !!validUrl,
  publishableKeyConfigured: !!key,
  publishableKeyFormatValid: !!key?.startsWith('sb_publishable_'),
};
if (!report.urlFormatValid || !report.publishableKeyFormatValid) {
  console.log(JSON.stringify(report, null, 2)); process.exit(2);
}
if (!process.argv.includes('--offline')) {
  try {
    const response = await fetch(`${parsed.origin}/auth/v1/settings`, {
      headers: { apikey: key }, signal: AbortSignal.timeout(15000),
    });
    report.authSettingsHttpStatus = response.status;
    if (response.ok) {
      const settings = await response.json();
      report.emailAuthEnabled = settings.external?.email ?? null;
      report.emailConfirmationRequired = typeof settings.mailer_autoconfirm === 'boolean' ? !settings.mailer_autoconfirm : null;
      report.signupDisabled = settings.disable_signup ?? null;
    } else { process.exitCode = 1; }
  } catch {
    report.authSettingsReachable = false;
    process.exitCode = 1;
  }
}
console.log(JSON.stringify(report, null, 2));
