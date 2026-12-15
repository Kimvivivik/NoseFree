import type { DailyRecord } from '../_shared/daily-record.ts';
import { kstDate, shiftDate } from '../../../src/lib/kstDate.ts';
import { regions } from '../../../src/features/environment/regions.ts';
import type { EnvironmentSnapshot, Region } from '../../../src/features/environment/types.ts';
import { buildInsights, eligibleEnvironment, periods, type Period } from '../_shared/insights.ts';

interface Account {
  id: string;
  list(from: string, to: string): Promise<DailyRecord[]>;
  evidence(from: string, to: string): Promise<Map<string, EnvironmentSnapshot>>;
  capture(date: string, sample: EnvironmentSnapshot): Promise<void>;
}
export class InsightsError extends Error {
  readonly status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Cache-Control': 'no-store',
};

export function createInsightsHandler(deps: {
  authorize(token: string): Promise<Account>;
  fetchEnvironment(region: Region): Promise<EnvironmentSnapshot>;
  now(): Date;
}) {
  return async (req: Request) => {
    const json = (data: unknown, status = 200) => Response.json(data, { status, headers: cors });
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    try {
      if (req.method !== 'GET' && req.method !== 'POST') throw new InsightsError(405, '지원하지 않는 요청입니다.');
      const token = /^Bearer\s+(\S+)$/i.exec(req.headers.get('authorization') ?? '')?.[1];
      if (!token) throw new InsightsError(401, '로그인이 필요합니다.');
      const account = await deps.authorize(token);
      const query = new URL(req.url).searchParams;
      const period = Number(query.get('period') ?? 7) as Period;
      const region = query.get('region');
      if (!periods.includes(period) || (req.method === 'POST' && region === null) || (req.method === 'GET' && region !== null)
        || [...query.keys()].some(key => !['period', 'region'].includes(key) || query.getAll(key).length !== 1)) {
        throw new InsightsError(400, 'Invalid query');
      }
      const end = kstDate(deps.now());
      const from = shiftDate(end, 1 - period);
      const [records, evidence] = await Promise.all([account.list(from, end), account.evidence(from, end)]);
      const selected = region === null ? null : regions.find(item => item.id === region);
      if (selected === undefined) throw new InsightsError(422, '지원하는 지역을 선택해 주세요.');
      if (selected && !evidence.has(end)) {
        if (!records.some(record => record.userId === account.id && record.recordDate === end)) {
          throw new InsightsError(409, '오늘 기록을 먼저 저장해 주세요.');
        }
        const environment = await deps.fetchEnvironment(selected).catch(() => null);
        const sample = environment && eligibleEnvironment(environment, end);
        if (!sample || kstDate(deps.now()) !== end) throw new InsightsError(503, '오늘의 유효한 환경정보가 없습니다. 잠시 후 다시 시도해 주세요.');
        await account.capture(end, sample);
        // Concurrent captures use the first committed sample.
        const captured = (await account.evidence(end, end)).get(end);
        if (captured) evidence.set(end, captured);
      }
      const report = buildInsights(account.id, end, period, records, evidence);
      return json({ report });
    } catch (error) {
      return error instanceof InsightsError ? json({ message: error.message }, error.status)
        : json({ message: '분석을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.' }, 503);
    }
  };
}
