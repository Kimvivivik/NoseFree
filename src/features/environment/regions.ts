import type { Region } from './types.ts';

// Modeled reference points. Seoul is selected initially unless the user changes it.
export const regions: readonly Region[] = [
  { id: 'seoul', name: '서울 중심부', latitude: 37.5665, longitude: 126.978 },
  { id: 'busan', name: '부산 중심부', latitude: 35.1796, longitude: 129.0756 },
  { id: 'daejeon', name: '대전 중심부', latitude: 36.3504, longitude: 127.3845 },
  { id: 'jeju', name: '제주시 중심부', latitude: 33.4996, longitude: 126.5312 },
];

export const defaultRegion = regions.find(region => region.id === 'seoul') ?? regions[0]!;

let selectedRegion = defaultRegion;

export function getSelectedRegion() {
  return selectedRegion;
}

export function setSelectedRegion(region: Region) {
  selectedRegion = region;
}
