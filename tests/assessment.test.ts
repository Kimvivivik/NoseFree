import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calculateScore, classifyScore, contributions, validateInputs, type ScoreInputs } from '../src/features/assessment/score.ts';
import { approvedRiskPolicy, environmentalRisk, scaleRisk, type RiskPolicy } from '../src/features/assessment/riskPolicy.ts';
import { assessToday } from '../src/features/assessment/service.ts';
import type { EnvironmentSnapshot } from '../src/features/environment/types.ts';
import type { DailyRecord } from '../supabase/functions/_shared/daily-record.ts';
import { createTodayReader } from '../src/features/records/todayReader.ts';
import { createEnvironmentReader } from '../src/features/environment/reader.ts';
import { input, userA, userB } from './fixtures.ts';

// Arbitrary boundary fixtures ONLY. These are NOT approved application thresholds.
const fixturePolicy: RiskPolicy = { version: 'TEST-ONLY', pm25: { upperBounds: [10,20,30,40,50], levels: [0,1,2,3,4,5] }, humidity: { upperBounds: [20,40,60,80], levels: [5,2,0,2,5] }, combination: 'MAX' };
const now = new Date('2026-11-26T03:00:00Z');
const date = '2026-11-26';
const region = { id: 'selected', name: 'Selected fixture', latitude: 37, longitude: 127 };
const record: DailyRecord = { ...input, recordDate: date, userId: userA, recordId: 'synthetic', createdAt: now.toISOString(), updatedAt: now.toISOString() };
const env: EnvironmentSnapshot = { source: 'OPEN_METEO_MODEL', region, fetchedAt: now.toISOString(), weather: { validAt: now.toISOString(), humidity: 50, temperature: 12, weatherCode: 0 }, air: { validAt: now.toISOString(), pm25: 5, pm10: 10 }, issues: [] };
const base = () => ({ userId: userA, date, record: structuredClone(record), region, environment: structuredClone(env), now, policy: fixturePolicy });
const inputs: ScoreInputs = { ...input.symptoms, environmentalRisk: 5 };

test('score formula preserves the specified 69-point contribution example', () => {
  assert.equal(calculateScore(inputs), 69);
  assert.deepEqual(contributions(inputs), { nasalCongestion: 24, sneezing: 8, runnyNose: 15, nasalDryness: 12, environmentalRisk: 10 });
});
test('score minimum and maximum are exactly 0 and 100', () => {
  for (const value of [0,5]) {
    const values = Object.fromEntries(Object.keys(inputs).map(key => [key,value])) as ScoreInputs;
    assert.equal(calculateScore(values), value * 20);
  }
});
test('score remains within range across every valid integer input combination', () => {
  for (let a=0;a<=5;a++) for(let b=0;b<=5;b++) for(let c=0;c<=5;c++) for(let d=0;d<=5;d++) for(let e=0;e<=5;e++) {
    const score = calculateScore({nasalCongestion:a,sneezing:b,runnyNose:c,nasalDryness:d,environmentalRisk:e});
    assert.ok(score>=0 && score<=100);
  }
});
for (const [score,condition] of [[0,'GOOD'],[34,'GOOD'],[35,'CAUTION'],[69,'CAUTION'],[70,'HIGH'],[100,'HIGH']] as const) test(`score state boundary ${score} is ${condition}`, () => { assert.equal(classifyScore(score), condition); });
test('score classification rejects invalid numbers instead of clamping', () => {
  for(const score of [-1,101,34.5,NaN,Infinity]) assert.throws(()=>classifyScore(score));
});
test('each score input rejects missing, strings, fraction and out of range', () => {
  for(const key of Object.keys(inputs)) for(const value of [undefined,null,'3',-1,6,2.5,NaN,Infinity]) assert.throws(()=>validateInputs({...inputs,[key]:value}));
});
test('test-only risk thresholds use upper-exclusive boundaries', () => {
  assert.equal(environmentalRisk(9.99,50,fixturePolicy),0);
  assert.equal(environmentalRisk(10,50,fixturePolicy),1);
  assert.equal(environmentalRisk(50,50,fixturePolicy),5);
  assert.equal(environmentalRisk(0,19.99,fixturePolicy),5);
  assert.equal(environmentalRisk(0,20,fixturePolicy),2);
  assert.equal(environmentalRisk(0,40,fixturePolicy),0);
});
test('malformed risk policy and invalid environmental input cannot produce a score', () => {
  assert.throws(()=>scaleRisk(1,{upperBounds:[20,10],levels:[0,1,2]}));
  assert.throws(()=>scaleRisk(1,{upperBounds:[10],levels:[0]}));
  assert.throws(()=>environmentalRisk(-1,50,fixturePolicy));
  assert.throws(()=>environmentalRisk(0,101,fixturePolicy));
});
test('application uses approved project v1 and explicitly absent policy stays uncalculated', () => {
  assert.equal(approvedRiskPolicy.version,'environment-risk-v1');
  assert.deepEqual(assessToday({...base(),policy:null}),{status:'pending',reason:'RISK_POLICY_UNCONFIRMED'});
});
test('valid same-owner today data produces a versioned provenance snapshot with explicit fixture policy', () => {
  const options=base();const result=assessToday(options);assert.equal(result.status,'calculated');
  if(result.status!=='calculated')return;
  assert.equal(result.assessment.score,59);assert.equal(result.assessment.condition,'CAUTION');
  assert.equal(result.assessment.riskPolicyVersion,'TEST-ONLY');assert.equal(result.assessment.environment.source,'OPEN_METEO_MODEL');
  options.environment.air!.pm25=999;
  assert.equal(result.assessment.environment.air?.pm25,5);
});
test('today record absent or symptom missing produces no score', () => {
  assert.deepEqual(assessToday({...base(),record:null}),{status:'pending',reason:'NO_RECORD'});
  assert.equal(assessToday({...base(),record:{...record,symptoms:{...record.symptoms,sneezing:undefined} as never}}).status,'pending');
});
test('account and date mismatch cannot expose another user score', () => {
  for(const change of [{userId:userB},{date:'2026-11-25'},{record:{...record,userId:userB}},{record:{...record,recordDate:'2026-11-25'}}]) assert.deepEqual(assessToday({...base(),...change}),{status:'pending',reason:'OWNER_DATE_MISMATCH'});
});
test('missing region, environment, PM2.5 or humidity does not use defaults', () => {
  for(const options of [{...base(),region:null},{...base(),environment:null},{...base(),environment:{...env,air:null}},{...base(),environment:{...env,weather:{...env.weather!,humidity:null}}}]) assert.equal(assessToday(options).status,'pending');
});
test('nonessential PM10/temperature missing does not invent values or prevent valid core calculation', () => {
  assert.equal(assessToday({...base(),environment:{...env,air:{...env.air!,pm10:null},weather:{...env.weather!,temperature:null}}}).status,'calculated');
});
test('stale, future, invalid or wrong-source environmental snapshot stays uncalculated', () => {
  for(const validAt of ['2026-11-25T22:00:00Z','2026-11-26T04:00:00Z','invalid']) assert.equal(assessToday({...base(),environment:{...env,air:{...env.air!,validAt}}}).status,'pending');
  assert.equal(assessToday({...base(),environment:{...env,source:'MOCK' as never}}).status,'pending');
  assert.equal(assessToday({...base(),environment:{...env,region:{...region,id:'old'}}}).status,'pending');
});
test('fresh timestamps from previous KST day are rejected even within 3 hours', () => {
  const midnight=new Date('2026-11-25T15:10:00Z');const previous='2026-11-25T14:55:00Z';
  assert.equal(assessToday({...base(),now:midnight,environment:{...env,fetchedAt:midnight.toISOString(),air:{...env.air!,validAt:previous},weather:{...env.weather!,validAt:previous}}}).status,'pending');
});
test('record edits and region changes recalculate with their own evidence', () => {
  const a=assessToday(base());
  const changed=assessToday({...base(),record:{...record,symptoms:{...record.symptoms,nasalCongestion:3}}});
  const nextRegion={...region,id:'B'};
  const b=assessToday({...base(),region:nextRegion,environment:{...env,region:nextRegion,air:{...env.air!,pm25:35}}});
  assert.ok(a.status==='calculated' && changed.status==='calculated' && b.status==='calculated');
  if(a.status==='calculated'&&changed.status==='calculated'&&b.status==='calculated'){assert.equal(changed.assessment.score,a.assessment.score-6);assert.equal(b.assessment.score,a.assessment.score+6);}
});
test('late record and environment responses after invalidation cannot publish an assessment input', async () => {
  let recordFinish!:(v:DailyRecord)=>void,envFinish!:(v:EnvironmentSnapshot)=>void;
  let records=0,environments=0;
  const r=createTodayReader(userA,date,()=>new Promise(resolve=>{recordFinish=resolve;}),s=>{if(s.status==='ready')records++;});
  const e=createEnvironmentReader(()=>new Promise(resolve=>{envFinish=resolve;}),s=>{if(s.status==='ready')environments++;});
  const rp=r.load(),ep=e.select(region);r.invalidate();e.invalidate();recordFinish(record);envFinish(env);await Promise.all([rp,ep]);
  assert.equal(records,0);assert.equal(environments,0);
});
