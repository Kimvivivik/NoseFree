import { test } from 'node:test';
import assert from 'node:assert/strict';
import { approvedRiskPolicy, environmentalRisk } from '../src/features/assessment/riskPolicy.ts';
import { assessToday } from '../src/features/assessment/service.ts';
import type { DailyRecord } from '../supabase/functions/_shared/daily-record.ts';
import type { EnvironmentSnapshot } from '../src/features/environment/types.ts';
import { input, userA, userB } from './fixtures.ts';

const now = new Date('2026-11-26T03:00:00Z');
const date = '2026-11-26';
const region = { id: 'selected', name: 'Selected fixture', latitude: 37, longitude: 127 };
const record: DailyRecord = { ...input, userId: userA, recordDate: date, recordId: 'fixture', createdAt: now.toISOString(), updatedAt: now.toISOString() };
const environment: EnvironmentSnapshot = { region, source: 'OPEN_METEO_MODEL', fetchedAt: now.toISOString(), air: { validAt: now.toISOString(), pm25: 80, pm10: null }, weather: { validAt: now.toISOString(), humidity: 50, temperature: 10, weatherCode: 0 }, issues: [] };
const base = () => ({ userId: userA, date, now, region, record: structuredClone(record), environment: structuredClone(environment) });

for (const [pm25, risk] of [[0,0],[15,0],[15.000001,1],[25,1],[25.000001,2],[35,2],[35.000001,3],[55,3],[55.000001,4],[75,4],[75.000001,5],[1000,5]]) {
  test(`project v1 PM2.5 ${pm25} maps to risk ${risk}`, () => {
    assert.equal(environmentalRisk(pm25,null,approvedRiskPolicy),risk);
  });
}
test('project v1 rejects invalid PM2.5 instead of defaulting to zero', () => {
  for (const value of [-1,NaN,Infinity,null,undefined,'15']) assert.throws(()=>environmentalRisk(value as number,null,approvedRiskPolicy));
});
test('default approved v1 activates actual formula and keeps policy provenance', () => {
  const result=assessToday(base());
  assert.equal(result.status,'calculated');
  if(result.status==='calculated') {
    assert.equal(result.assessment.score,69);assert.equal(result.assessment.condition,'CAUTION');
    assert.equal(result.assessment.riskPolicyVersion,'environment-risk-v1');
    assert.equal(result.assessment.factors.environmentalRisk,10);
  }
});
test('v1 weather API failure or humidity missing does not block PM2.5 score', () => {
  for(const weather of [null,{...environment.weather!,humidity:null}]) {
    const result=assessToday({...base(),environment:{...environment,weather,issues:['WEATHER_UNAVAILABLE']}});
    assert.equal(result.status,'calculated');
    if(result.status==='calculated')assert.equal(result.assessment.score,69);
  }
});
test('v1 excludes humidity even when its value or timestamp changes', () => {
  for(const humidity of [0,20,50,100,null]) {
    const result=assessToday({...base(),environment:{...environment,weather:{...environment.weather!,humidity,validAt:'2026-11-25T00:00:00Z'}}});
    assert.equal(result.status,'calculated');
    if(result.status==='calculated')assert.equal(result.assessment.score,69);
  }
});
test('v1 missing, negative or nonnumeric PM2.5 remains uncalculated', () => {
  for(const pm25 of [null,-1,NaN,'80']) assert.equal(assessToday({...base(),environment:{...environment,air:{...environment.air!,pm25:pm25 as number}}}).status,'pending');
  assert.equal(assessToday({...base(),environment:{...environment,air:null}}).status,'pending');
});
test('v1 stale, future or wrong KST date PM2.5 remains uncalculated', () => {
  for(const validAt of ['2026-11-25T22:00:00Z','2026-11-26T04:00:00Z','invalid']) assert.equal(assessToday({...base(),environment:{...environment,air:{...environment.air!,validAt}}}).status,'pending');
  const midnight=new Date('2026-11-25T15:10:00Z');
  assert.equal(assessToday({...base(),now:midnight,environment:{...environment,fetchedAt:midnight.toISOString(),air:{...environment.air!,validAt:'2026-11-25T14:59:00Z'}}}).status,'pending');
});
test('v1 re-evaluates edited symptoms and newly selected region with their own values', () => {
  const edited=assessToday({...base(),record:{...record,symptoms:{...record.symptoms,nasalCongestion:3}}});
  assert.equal(edited.status,'calculated');if(edited.status==='calculated')assert.equal(edited.assessment.score,63);
  const next={...region,id:'new',latitude:35};
  const changed=assessToday({...base(),region:next,environment:{...environment,region:next,air:{...environment.air!,pm25:15}}});
  assert.equal(changed.status,'calculated');if(changed.status==='calculated')assert.equal(changed.assessment.score,59);
  assert.equal(assessToday({...base(),region:next}).status,'pending'); // Delayed old region cannot be used.
});
test('v1 cannot score absent, foreign or historical records', () => {
  assert.equal(assessToday({...base(),record:null}).status,'pending');
  assert.equal(assessToday({...base(),userId:userB}).status,'pending');
  assert.equal(assessToday({...base(),record:{...record,recordDate:'2026-11-25'}}).status,'pending');
});
test('v1 still refuses Mock or stale query metadata', () => {
  assert.equal(assessToday({...base(),environment:{...environment,source:'MOCK' as never}}).status,'pending');
  assert.equal(assessToday({...base(),environment:{...environment,fetchedAt:'2026-11-25T23:00:00Z'}}).status,'pending');
});
