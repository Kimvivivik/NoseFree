export interface Region { id: string; name: string; latitude: number; longitude: number }
export interface Weather {
  validAt: string;
  humidity: number | null;
  temperature: number | null;
  weatherCode: number | null;
}
export interface Air { validAt: string; pm25: number | null; pm10: number | null }
export interface EnvironmentSnapshot {
  region: Region;
  fetchedAt: string;
  source: 'OPEN_METEO_MODEL';
  weather: Weather | null;
  air: Air | null;
  issues: ('WEATHER_UNAVAILABLE' | 'AIR_UNAVAILABLE' | 'MISSING_VALUES')[];
}
