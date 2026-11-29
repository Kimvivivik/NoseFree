import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { userA, userB } from './fixtures.ts';
import { approvedRiskPolicy, environmentalRisk } from '../src/features/assessment/riskPolicy.ts';
import { calculateScore } from '../src/features/assessment/score.ts';

test('UNAPPLIED report SQL draft on disposable PostgreSQL only', async t => {
  const db=new PGlite();
  try {
    await db.exec(`create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
      create schema auth; create table auth.users(id uuid primary key);
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
      grant usage on schema public,auth to anon,authenticated,service_role;
      grant execute on function auth.uid() to anon,authenticated,service_role;
      insert into auth.users values ('${userA}'),('${userB}');`);
    await db.exec(await readFile(new URL('../supabase/migrations/202611230001_daily_records.sql',import.meta.url),'utf8'));
    await db.exec(await readFile(new URL('../supabase/drafts/202611260001_report_assessments.sql',import.meta.url),'utf8'));
    async function asUser(user: string|null, sql:string, params:unknown[]=[]) {
      return db.transaction(async tx=>{
        await tx.exec(`set local role ${user?'authenticated':'anon'}`);
        await tx.query("select set_config('request.jwt.claim.sub',$1,true)",[user??'']);
        return tx.query(sql,params);
      });
    }
    const r=(await asUser(userA,`insert into public.daily_records(user_id,record_date,nasal_congestion,sneezing,runny_nose,nasal_dryness,sleep_hours,went_outside,took_medication)
      values($1,(clock_timestamp() at time zone 'Asia/Seoul')::date,4,2,3,4,7.5,true,false) returning *`,[userA])).rows[0] as any;
    const snapshotSql=`insert into public.environment_snapshots(user_id,record_id,record_date,source,region_id,region_name,latitude,longitude,pm25,air_valid_at,fetched_at)
      values($1,$2,$3,'OPEN_METEO_MODEL','fixture','Fixture',37,127,80,clock_timestamp(),clock_timestamp()) returning snapshot_id`;
    const snapshot=(await db.query(snapshotSql,[userA,r.record_id,r.record_date])).rows[0] as any;
    const assessmentSql=`insert into public.nose_assessments(user_id,record_id,record_date,record_updated_at,snapshot_id,rule_set_version,calculation_mode,nasal_congestion,sneezing,runny_nose,nasal_dryness,environmental_risk)
      values($1,$2,$3,$4,$5,'nose-score-v1/environment-risk-v1',$6,$7,2,3,4,0) returning *`;
    const values=[userA,r.record_id,r.record_date,r.updated_at,snapshot.snapshot_id,'LIVE',4];
    let assessment:any, serverAssessmentId:string;
    await t.test('server derives risk, score, state and factors rather than accepting supplied risk',async()=>{
      assessment=(await db.query(assessmentSql,values)).rows[0] as any;
      assert.equal(Number(assessment.environmental_risk),5);assert.equal(Number(assessment.score),69);assert.equal(assessment.condition,'CAUTION');
      assert.equal(Number(assessment.environment_points),10);
      const flags=(await db.query(await readFile(new URL('../supabase/verify_report_assessments.sql',import.meta.url),'utf8'))).rows[0].report_verification as Record<string,boolean>;
      for(const [name,passed] of Object.entries(flags))assert.equal(passed,true,name);
    });
    await t.test('owner/date/revision/symptom spoofing and duplicate results are rejected',async()=>{
      await assert.rejects(db.query(snapshotSql,[userB,r.record_id,r.record_date]));
      await assert.rejects(db.query(assessmentSql,[userB,...values.slice(1)]));
      await assert.rejects(db.query(assessmentSql,[...values.slice(0,3),'2000-01-01T00:00:00Z',...values.slice(4)]));
      await assert.rejects(db.query(assessmentSql,[...values.slice(0,6),5]));
      await assert.rejects(db.query(assessmentSql,values));
    });
    await t.test('RLS applies through both security-invoker views; user writes and anonymous reads denied',async()=>{
      for(const table of ['environment_snapshots','nose_assessments','assessment_history','current_daily_assessments']) {
        assert.equal((await asUser(userA,`select * from public.${table}`)).rows.length,1);
        assert.equal((await asUser(userB,`select * from public.${table}`)).rows.length,0);
        await assert.rejects(asUser(null,`select * from public.${table}`));
      }
      await assert.rejects(asUser(userA,snapshotSql,[userA,r.record_id,r.record_date]));
      await assert.rejects(asUser(userA,'delete from public.nose_assessments'));
    });
    await t.test('any DailyRecord update invalidates current results while preserving history and allows new revision',async()=>{
      const updated=(await asUser(userA,'update public.daily_records set nasal_congestion=3 where record_id=$1 returning updated_at',[r.record_id])).rows[0] as any;
      assert.equal((await asUser(userA,'select * from public.current_daily_assessments')).rows.length,0);
      const history=(await asUser(userA,'select * from public.assessment_history')).rows[0] as any;
      assert.equal(history.is_current_revision,false);assert.equal(history.invalid_reason,'DAILY_RECORD_CHANGED');
      const next=(await db.query(assessmentSql,[userA,r.record_id,r.record_date,updated.updated_at,snapshot.snapshot_id,'HISTORICAL_RECALCULATION',3])).rows[0] as any;
      assert.equal(Number(next.score),63);
      assert.equal((await asUser(userA,'select * from public.current_daily_assessments')).rows.length,1);
      assert.equal((await asUser(userA,'select * from public.assessment_history')).rows.length,2);
    });
    await t.test('stored snapshots, rule definitions and scores cannot be overwritten',async()=>{
      await assert.rejects(db.query('update public.environment_snapshots set pm25=0 where snapshot_id=$1',[snapshot.snapshot_id]));
      await assert.rejects(db.query('update public.nose_assessments set environmental_risk=0 where assessment_id=$1',[assessment.assessment_id]));
      await assert.rejects(db.exec("update public.assessment_rule_sets set definition='{}'::jsonb"));
    });
    await t.test('current environment cannot be attached to a past date or retroactively captured',async()=>{
      await assert.rejects(db.query(snapshotSql,[userA,r.record_id,'2000-01-01']));
      await assert.rejects(db.query(`insert into public.environment_snapshots(user_id,record_id,record_date,source,region_id,region_name,latitude,longitude,pm25,air_valid_at,fetched_at,created_at)
        values($1,$2,$3,'OPEN_METEO_MODEL','fixture','Fixture',37,127,80,clock_timestamp()-interval '4 hours',clock_timestamp(),clock_timestamp()-interval '4 hours')`,[userA,r.record_id,r.record_date]));
    });
    await t.test('real server role can validate parent but cannot mutate history or register policies',async()=>{
      await db.transaction(async tx=>{
        await tx.exec('set local role service_role');
        const current=(await tx.query('select * from public.daily_records where record_id=$1',[r.record_id])).rows[0] as any;
        const snap=(await tx.query(snapshotSql,[userA,r.record_id,r.record_date])).rows[0] as any;
        const saved=(await tx.query(assessmentSql,[userA,r.record_id,r.record_date,current.updated_at,snap.snapshot_id,'LIVE',3])).rows[0] as any;
        assert.equal(Number(saved.score),63);
        serverAssessmentId=saved.assessment_id;
        assert.equal((await tx.query("select has_table_privilege('service_role','public.daily_records','UPDATE') as allowed")).rows[0].allowed,false);
      });
      await assert.rejects(db.transaction(async tx=>{await tx.exec('set local role service_role');await tx.exec('delete from public.nose_assessments');}));
      await assert.rejects(db.transaction(async tx=>{await tx.exec('set local role service_role');await tx.exec("insert into public.assessment_rule_sets(rule_set_version,formula_version,risk_policy_version,definition) values('unexpected','x','x','{}')");}));
    });
    await t.test('same-day latest valid result is selected while older results remain in history',async()=>{
      const rows=(await asUser(userA,'select * from public.current_daily_assessments')).rows as any[];
      assert.equal(rows.length,1);assert.equal(rows[0].assessment_id,serverAssessmentId);
      assert.equal((await asUser(userA,'select * from public.assessment_history')).rows.length,3);
    });
    await t.test('SQL uses stored version definition and matches TypeScript across every PM boundary',async()=>{
      const current=(await db.query('select * from public.daily_records where record_id=$1',[r.record_id])).rows[0] as any;
      for(const pm25 of [0,15,15.000001,25,25.000001,35,35.000001,55,55.000001,75,75.000001,1000]) {
        const snap=(await db.query(snapshotSql.replace(',80,clock_timestamp()',',$4,clock_timestamp()'),[userA,r.record_id,r.record_date,pm25])).rows[0] as any;
        const saved=(await db.query(assessmentSql,[userA,r.record_id,r.record_date,current.updated_at,snap.snapshot_id,'LIVE',3])).rows[0] as any;
        const risk=environmentalRisk(pm25,null,approvedRiskPolicy);
        assert.equal(Number(saved.environmental_risk),risk);
        assert.equal(Number(saved.score),calculateScore({nasalCongestion:3,sneezing:2,runnyNose:3,nasalDryness:4,environmentalRisk:risk}));
      }
    });
    await t.test('rollback refuses to drop captured analysis history',async()=>{
      await assert.rejects(db.exec(await readFile(new URL('../supabase/drafts/rollback_report_assessments.sql',import.meta.url),'utf8')),/Rollback refused/);
      await db.exec('rollback');
      assert.ok((await db.query('select * from public.nose_assessments')).rows.length>0);
    });
    await t.test('existing auth deletion cascade removes only dependent history without DELETE grants',async()=>{
      await db.query('delete from auth.users where id=$1',[userA]);
      assert.equal((await db.query('select * from public.environment_snapshots')).rows.length,0);
      assert.equal((await db.query('select * from public.nose_assessments')).rows.length,0);
      assert.equal((await db.query('select * from auth.users where id=$1',[userB])).rows.length,1);
    });
    await t.test('empty-history rollback restores parent schema and privilege baseline',async()=>{
      await db.exec(await readFile(new URL('../supabase/drafts/rollback_report_assessments.sql',import.meta.url),'utf8'));
      assert.equal((await db.query("select to_regclass('public.nose_assessments') as name")).rows[0].name,null);
      assert.equal((await db.query("select has_table_privilege('service_role','public.daily_records','SELECT') as allowed")).rows[0].allowed,false);
      assert.equal((await db.query('select * from auth.users where id=$1',[userB])).rows.length,1);
    });
  } finally {await db.close();}
});

test('draft failure rolls back the added parent constraint without touching existing records',async()=>{
  const db=new PGlite();
  try {
    await db.exec(`create role anon nologin;create role authenticated nologin;create role service_role nologin bypassrls;
      create schema auth;create table auth.users(id uuid primary key);
      create function auth.uid() returns uuid language sql stable as $$select null::uuid$$;`);
    await db.exec(await readFile(new URL('../supabase/migrations/202611230001_daily_records.sql',import.meta.url),'utf8'));
    await db.exec('create table public.assessment_rule_sets(existing_marker integer)');
    await assert.rejects(db.exec(await readFile(new URL('../supabase/drafts/202611260001_report_assessments.sql',import.meta.url),'utf8')));
    await db.exec('rollback');
    assert.equal(Number((await db.query("select count(*) as n from pg_constraint where conname='daily_records_analysis_identity'")).rows[0].n),0);
    assert.equal((await db.query("select to_regclass('public.environment_snapshots') as name")).rows[0].name,null);
    assert.equal(Number((await db.query("select count(*) as n from information_schema.columns where table_name='assessment_rule_sets' and column_name='existing_marker'")).rows[0].n),1);
  }finally{await db.close();}
});
