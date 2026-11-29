import { supabase, supabaseUrl, supabasePublishableKey } from '../../lib/supabase';
import { createDailyRecordsApi } from './transport';
export { RecordApiError } from './transport';
export const dailyRecords = createDailyRecordsApi({ client: supabase, url: supabaseUrl, key: supabasePublishableKey });
