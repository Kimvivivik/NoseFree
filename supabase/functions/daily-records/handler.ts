import { isRecordDate, validateRecord, ValidationError } from '../_shared/daily-record.ts';
import type { DailyRecord, DailyRecordInput } from '../_shared/daily-record.ts';

export interface RecordRepository {
  find(date: string): Promise<DailyRecord | null>;
  list(from: string, to: string): Promise<DailyRecord[]>;
  save(input: DailyRecordInput, updateOnly: boolean): Promise<DailyRecord | null>;
}
export class RequestError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) { super(message); this.status = status; this.code = code; }
}
export interface Dependencies {
  authorize(token: string): Promise<RecordRepository>;
}
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'GET, PUT, PATCH, OPTIONS',
  'Access-Control-Max-Age': '86400',
};
const MAX_BODY = 8192;
async function readJson(req: Request): Promise<unknown> {
  if (!req.headers.get('content-type')?.toLowerCase().startsWith('application/json')) throw new RequestError(415, 'CONTENT_TYPE', 'JSON 형식으로 전송해 주세요.');
  if (!req.body) throw new RequestError(400, 'INVALID_JSON', '요청 내용이 없습니다.');
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.length;
      if (length > MAX_BODY) { await reader.cancel(); throw new RequestError(413, 'BODY_TOO_LARGE', '요청 내용이 너무 큽니다.'); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
  try { return JSON.parse(new TextDecoder().decode(bytes)); }
  catch { throw new RequestError(400, 'INVALID_JSON', 'JSON 요청을 확인해 주세요.'); }
}

export function createHandler(deps: Dependencies) {
  return async (req: Request): Promise<Response> => {
    const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (!['GET', 'PUT', 'PATCH'].includes(req.method)) return json({ error: { code: 'METHOD_NOT_ALLOWED', message: '지원하지 않는 요청입니다.' } }, 405);
    try {
      const match = /^Bearer\s+(\S+)$/i.exec(req.headers.get('authorization') ?? '');
      if (!match) throw new RequestError(401, 'UNAUTHORIZED', '로그인이 필요합니다.');
      const repository = await deps.authorize(match[1]);
      const query = new URL(req.url).searchParams;
      if (req.method === 'GET') {
        if ([...query.keys()].some(key => !['date', 'from', 'to'].includes(key)) || [...new Set(query.keys())].some(key => query.getAll(key).length > 1)) throw new RequestError(400, 'INVALID_QUERY', '조회 조건을 확인해 주세요.');
        const date = query.get('date');
        if (date !== null) {
          if (!isRecordDate(date) || query.has('from') || query.has('to')) throw new RequestError(400, 'INVALID_DATE', '조회 날짜를 확인해 주세요.');
          return json({ record: await repository.find(date) });
        }
        const from = query.get('from'), to = query.get('to');
        if (!isRecordDate(from) || !isRecordDate(to) || from > to || (Date.parse(to) - Date.parse(from)) / 86400000 > 365) throw new RequestError(400, 'INVALID_RANGE', '조회 기간은 최대 366일입니다.');
        return json({ records: await repository.list(from, to) });
      }
      if (query.size) throw new RequestError(400, 'INVALID_QUERY', '저장 요청에는 조회 조건을 사용할 수 없습니다.');
      const input = validateRecord(await readJson(req));
      const record = await repository.save(input, req.method === 'PATCH');
      if (!record) throw new RequestError(404, 'NOT_FOUND', '수정할 기록이 없습니다. 새 기록으로 저장해 주세요.');
      return json({ record });
    } catch (error) {
      if (error instanceof ValidationError) return json({ error: { code: 'VALIDATION_ERROR', message: error.message, fields: error.fields } }, 422);
      if (error instanceof RequestError) return json({ error: { code: error.code, message: error.message } }, error.status);
      // Never return/log raw DB messages, request bodies, or tokens.
      return json({ error: { code: 'INTERNAL_ERROR', message: '서버에서 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.' } }, 500);
    }
  };
}
