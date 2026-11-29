import type { EnvironmentSnapshot, Region } from './types.ts';
export type EnvironmentState = { status: 'idle' } | { status: 'loading'; region: Region } | { status: 'ready'; snapshot: EnvironmentSnapshot } | { status: 'error'; region: Region };
export function createEnvironmentReader(load: (region: Region) => Promise<EnvironmentSnapshot>, publish: (state: EnvironmentState) => void) {
  let generation = 0;
  return {
    async select(region: Region | null) {
      const request = ++generation;
      if (!region) { publish({ status: 'idle' }); return; }
      publish({ status: 'loading', region });
      try {
        const snapshot = await load(region);
        if (request !== generation) return;
        if (snapshot.region.id !== region.id || snapshot.region.latitude !== region.latitude || snapshot.region.longitude !== region.longitude) throw new Error('Unexpected region');
        publish({ status: 'ready', snapshot });
      } catch { if (request === generation) publish({ status: 'error', region }); }
    },
    invalidate() { generation++; },
  };
}
