import type { Region } from './types.ts';

// Reference points explicitly selected by the user; never inferred location.
export const regions: readonly Region[] = [
  { id: 'seoul', name: '서울 중심부', latitude: 37.5665, longitude: 126.978 },
  { id: 'busan', name: '부산 중심부', latitude: 35.1796, longitude: 129.0756 },
  { id: 'daejeon', name: '대전 중심부', latitude: 36.3504, longitude: 127.3845 },
  { id: 'jeju', name: '제주시 중심부', latitude: 33.4996, longitude: 126.5312 },
];
