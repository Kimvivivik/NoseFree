import type { DailyRecord } from '../../../supabase/functions/_shared/daily-record.ts';

export type TodayState =
  | { status: 'loading' }
  | { status: 'ready'; record: DailyRecord | null }
  | { status: 'error' };

// One reader per authenticated owner/date. Invalidating also covers blur/unmount.
export function createTodayReader(owner: string, date: string,
  find: (date: string) => Promise<DailyRecord | null>, publish: (state: TodayState) => void) {
  let generation = 0;
  return {
    async load() {
      const request = ++generation;
      publish({ status: 'loading' });
      try {
        const record = await find(date);
        if (request !== generation) return;
        if (record && (record.userId !== owner || record.recordDate !== date)) throw new Error('Unexpected owner/date');
        publish({ status: 'ready', record });
      } catch {
        if (request === generation) publish({ status: 'error' });
      }
    },
    invalidate() { generation++; },
  };
}
