// Operator-only data cleanup, scoped to IDs returned by this test run. No schema/policy changes.
import { loadEnvFile } from 'node:process';
import { readFileSync, writeFileSync } from 'node:fs';
import { execFile } from 'node:child_process';
loadEnvFile('.env.local');
const path = 'supabase/.temp/e2e-run.json';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
try {
  const ledger = JSON.parse(readFileSync(path, 'utf8'));
  const ref = new URL(process.env.EXPO_PUBLIC_SUPABASE_URL).hostname.split('.')[0];
  if (ref !== 'eqjtnoyrxekjfwedlbre' || ledger.projectRef !== ref || readFileSync('supabase/.temp/project-ref', 'utf8').trim() !== ref) throw new Error();
  if (ledger.state === 'cleaned') { console.log('Test records already cleaned.'); process.exit(0); }
  // Never guess a row ID after an uncertain request. Reconcile it read-only first.
  if (ledger.pendingOwnerIds?.length || ledger.recordDate !== '2026-11-26') throw new Error();
  if (!Array.isArray(ledger.userIds) || ledger.userIds.length !== 2 || !ledger.userIds.every(id => uuid.test(id))) throw new Error();
  if (!Array.isArray(ledger.records) || ledger.records.length > 2 || !ledger.records.every(item => uuid.test(item.recordId) && ledger.userIds.includes(item.userId))) throw new Error();
  if (ledger.records.length === 0) {
    ledger.state = 'cleaned'; writeFileSync(path, JSON.stringify(ledger, null, 2));
    console.log('No tracked test rows to delete.'); process.exit(0);
  }
  const predicates = ledger.records.map(item => `(record_id='${item.recordId}'::uuid and user_id='${item.userId}'::uuid)`).join(' or ');
  const scope = `record_date='${ledger.recordDate}'::date and (${predicates})`;
  async function query(sql, readOnly) {
    writeFileSync('supabase/.temp/e2e-cleanup.sql', sql);
    const command = `npx.cmd --yes supabase@3.3.0 db query --remote=${ref} --file supabase/.temp/e2e-cleanup.sql ${readOnly ? '--read-only' : '--yes'} --output json`;
    const output = await new Promise((resolve, reject) => execFile(process.env.ComSpec ?? 'cmd.exe', ['/d', '/s', '/c', command], { env: process.env, windowsHide: true, timeout: 120000, maxBuffer: 1024 * 1024 }, (error, stdout) => error ? reject(new Error()) : resolve(stdout)));
    return JSON.parse(output);
  }
  const ids = ledger.records.map(item => `'${item.recordId}'::uuid`).join(',');
  const before = await query(`select count(*)::int as tracked_ids_found, count(*) filter (where ${scope})::int as matching_owner_date from public.daily_records where record_id in (${ids});`, true);
  const found = Number(before.rows?.[0]?.tracked_ids_found);
  const matching = Number(before.rows?.[0]?.matching_owner_date);
  if (!Number.isInteger(found) || found !== matching || found > ledger.records.length) throw new Error();
  console.log(JSON.stringify({ cleanupPrecheckPassed: true, trackedIdsFound: found, ownerDateMatches: matching }));
  const result = await query(`with removed as (delete from public.daily_records where ${scope} returning 1) select count(*)::int as deleted_test_records from removed;`, false);
  const count = Number(result.rows?.[0]?.deleted_test_records);
  if (!Number.isInteger(count) || count < 0 || count > ledger.records.length) throw new Error();
  const verified = await query(`select count(*)::int as remaining_test_records from public.daily_records where ${scope};`, true);
  if (Number(verified.rows?.[0]?.remaining_test_records) !== 0) throw new Error();
  ledger.state = 'cleaned'; ledger.deletedCount = count;
  writeFileSync(path, JSON.stringify(ledger, null, 2));
  console.log(JSON.stringify({ cleanupCompleted: true, deletedSyntheticRecords: count, remainingTrackedRecords: 0, schemaChanged: false }));
} catch {
  console.error('Cleanup not confirmed: check target, ignored test ledger, pending writes, and CLI access. No credentials or raw CLI output printed.');
  process.exitCode = 1;
}
