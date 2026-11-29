// UI fixtures only. No assessment, persistence, detection, or network service runs in stage 1.
export const demo = {
  date: '2026-11-19', dateLabel: '2026. 11. 19 · 목요일',
  score: 69, condition: 'CAUTION' as const,
  symptoms: { nasalCongestion: 4, sneezing: 2, runnyNose: 3, nasalDryness: 4 },
  lifestyle: { sleepHours: '7', wentOutside: true, tookMedication: false, gargleCount: '' },
  environment: { weather: '맑음', temperature: 12, humidity: 35, pm10: 95, pm25: 80, risk: 5, source: 'MOCK' as const },
};

export const factors = [
  { name: '코막힘', value: '4/5', points: 24, source: '증상' },
  { name: '재채기', value: '2/5', points: 8, source: '증상' },
  { name: '콧물', value: '3/5', points: 15, source: '증상' },
  { name: '코 건조', value: '4/5', points: 12, source: '증상' },
  { name: '환경 위험도', value: '5/5', points: 10, source: '환경' },
];

export const guides = [
  { id: 'humidity', title: '실내 습도 관리', category: '환경 관리',
    reason: '실외 습도 35%인 시연 환경이에요.',
    detail: '실외 습도는 실내 측정값과 다를 수 있어요. 실내 습도를 먼저 확인하고, 사용하는 가습 기구는 제품 안내에 따라 청결하게 관리해 주세요.' },
  { id: 'congestion', title: '코막힘 생활 관리', category: '생활 관리',
    reason: '코막힘이 4/5로 기록되어 있어요.',
    detail: '불편했던 시간과 주변 환경을 함께 기록해 보세요. 증상이 지속되거나 일상생활에 불편을 주면 의료진과 상담해 주세요. 처방받은 약은 전문가의 안내에 따라 사용해 주세요.' },
];

export const week = [
  { date: '2026-11-13', label: '13', score: 40 },
  { date: '2026-11-14', label: '14', score: 45 },
  { date: '2026-11-15', label: '15', score: 55 },
  { date: '2026-11-16', label: '16', score: 60 },
  { date: '2026-11-17', label: '17', score: 65 },
  { date: '2026-11-18', label: '18', score: 64 },
  { date: '2026-11-19', label: '19', score: 69 },
];

export const symptomLabels = [
  ['nasalCongestion', '코막힘'], ['sneezing', '재채기'],
  ['runnyNose', '콧물'], ['nasalDryness', '코 건조'],
] as const;
