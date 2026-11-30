// Read-only CLI allowlist. Intentionally has no apply/deploy/login/write command.
import { execFile } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { loadEnvFile } from 'node:process';
import { lookup } from 'node:dns/promises';

try { loadEnvFile('.env.local'); } catch { console.error('Cannot load .env.local'); process.exit(2); }
let projectRef;
try {
  const url = new URL(process.env.EXPO_PUBLIC_SUPABASE_URL);
  if (!/^[a-z]{20}\.supabase\.co$/.test(url.hostname)) throw new Error();
  projectRef = url.hostname.split('.')[0];
} catch { console.error('Invalid Cloud project URL; no credentials printed.'); process.exit(2); }
const actions = {
  'report-preflight': ['db', 'query', `--remote=${projectRef}`, '--read-only', '--file', 'supabase/report_preflight.sql', '--output', 'json'],
  'report-verify': ['db', 'query', `--remote=${projectRef}`, '--read-only', '--file', 'supabase/verify_report_assessments.sql', '--output', 'json'],
  schema: ['db', 'query', `--remote=${projectRef}`, '--read-only', '--file', 'supabase/preflight.sql', '--output', 'json'],
  verify: ['db', 'query', `--remote=${projectRef}`, '--read-only', '--file', 'supabase/verify_daily_records.sql', '--output', 'json'],
  functions: ['functions', 'list', `--remote=${projectRef}`, '--output', 'json'],
  history: ['migration', 'list', `--remote=${projectRef}`],
  'dry-run': ['db', 'push', `--remote=${projectRef}`, '--dry-run', '--skip-vault'],
};
const action = process.argv[2];
if ((!Object.hasOwn(actions, action) && action !== 'connection') || process.argv.length !== 3) {
  console.error('Usage: node scripts/cloud-review.mjs connection|schema|verify|functions|history|dry-run|report-preflight|report-verify'); process.exit(2);
}
const refFile = 'supabase/.temp/project-ref';
if (!existsSync(refFile) || readFileSync(refFile, 'utf8').trim() !== projectRef) {
  console.error('CLI linked project must match .env.local before review.'); process.exit(2);
}
if (action === 'connection') {
  // Resolve the saved host, but never print a URI, username, password, or address.
  const report = { linkedProjectMatches: true, sessionPoolerConfigured: false, ipv4Available: false };
  try {
    const pooler = new URL(readFileSync('supabase/.temp/pooler-url', 'utf8').trim());
    report.sessionPoolerConfigured = pooler.port === '5432';
    const result = await lookup(pooler.hostname, { family: 4 });
    report.ipv4Available = result.family === 4;
  } catch { process.exitCode = 1; }
  console.log(JSON.stringify(report, null, 2));
  process.exit(process.exitCode ?? 0);
}
function redact(text = '') {
  for (const name of ['EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'SUPABASE_ACCESS_TOKEN', 'SUPABASE_DB_PASSWORD', 'PGPASSWORD']) {
    if (process.env[name]) text = text.replaceAll(process.env[name], '[REDACTED]');
  }
  return text.replace(/postgres(?:ql)?:\/\/[^\s"'<>]+/gi, '[REDACTED_DATABASE_URL]')
    .replace(/\bsb_(?:publishable|secret)_[A-Za-z0-9_-]+/g, '[REDACTED_API_KEY]')
    .replace(/\bsbp_[A-Za-z0-9_-]+/g, '[REDACTED_ACCESS_TOKEN]')
    .replace(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g, '[REDACTED_JWT]')
    .replace(/("password"\s*:\s*")[^"]*/gi, '$1[REDACTED]');
}
// The Windows command contains only fixed arguments and a validated public project ref.
// Neither a key nor a database URL/password is placed on the command line.
const command = ['--yes', 'supabase@3.3.0', ...actions[action]];
const windows = process.platform === 'win32';
const executable = windows ? process.env.ComSpec ?? 'cmd.exe' : 'npx';
const args = windows ? ['/d', '/s', '/c', `npx.cmd ${command.join(' ')}`] : command;
const result = await new Promise(resolve => {
  execFile(executable, args, { env: process.env, windowsHide: true, timeout: 120000, maxBuffer: 8 * 1024 * 1024 }, (error, stdout, stderr) => {
    resolve({ error, stdout, stderr });
  });
});
if (result.stdout) console.log(redact(result.stdout));
if (result.stderr) console.error(redact(result.stderr));
if (result.error) {
  console.error(`Review ${action} failed (no raw command/credential details logged).`);
  process.exitCode = 1;
}
