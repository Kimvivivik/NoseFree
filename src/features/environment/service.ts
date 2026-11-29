import type { Air, EnvironmentSnapshot, Region, Weather } from './types.ts';

const object = (value: unknown): Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
const number = (value: unknown, min: number, max = Infinity): number | null => typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max ? value : null;
const codes = new Set([0, 1, 2, 3, 45, 48, 51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 71, 73, 75, 77, 80, 81, 82, 85, 86, 95, 96, 99]);

export function validateRegion(region: Region) {
  if (!region.id || !region.name || number(region.latitude, -90, 90) === null || number(region.longitude, -180, 180) === null) throw new Error('Invalid region');
}
function current(payload: unknown, now: Date) {
  const root = object(payload), data = object(root.current), units = object(root.current_units);
  if (root.error === true || units.time !== 'unixtime' || typeof data.time !== 'number' || !Number.isFinite(data.time)) throw new Error('Invalid current data');
  const instant = new Date(data.time * 1000), age = now.getTime() - instant.getTime();
  // Do not display stale forecasts or unexpected future timestamps as current.
  if (!Number.isFinite(instant.getTime()) || age > 3 * 3600000 || age < -3600000) throw new Error('Stale current data');
  return { data, units, validAt: instant.toISOString() };
}
export function parseWeather(payload: unknown, now: Date): Weather {
  const { data, units, validAt } = current(payload, now);
  return {
    validAt,
    humidity: units.relative_humidity_2m === '%' ? number(data.relative_humidity_2m, 0, 100) : null,
    temperature: units.temperature_2m === '°C' ? number(data.temperature_2m, -100, 70) : null,
    weatherCode: typeof data.weather_code === 'number' && codes.has(data.weather_code) ? data.weather_code : null,
  };
}
export function parseAir(payload: unknown, now: Date): Air {
  const { data, units, validAt } = current(payload, now);
  return {
    validAt,
    pm25: units.pm2_5 === 'μg/m³' ? number(data.pm2_5, 0) : null,
    pm10: units.pm10 === 'μg/m³' ? number(data.pm10, 0) : null,
  };
}

export async function fetchEnvironment(region: Region, options: { fetch?: typeof fetch; now?: () => Date; timeoutMs?: number } = {}): Promise<EnvironmentSnapshot> {
  validateRegion(region);
  const get = async (base: string, variables: string) => {
    const url = new URL(base);
    url.search = new URLSearchParams({ latitude: String(region.latitude), longitude: String(region.longitude), current: variables, timezone: 'Asia/Seoul', timeformat: 'unixtime' }).toString();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 10000);
    try {
      const response = await (options.fetch ?? fetch)(url.toString(), { signal: controller.signal });
      if (!response.ok) throw new Error('Environment HTTP error');
      return await response.json() as unknown;
    } finally { clearTimeout(timer); }
  };
  const [weatherResult, airResult] = await Promise.allSettled([
    get('https://api.open-meteo.com/v1/forecast', 'temperature_2m,relative_humidity_2m,weather_code'),
    get('https://air-quality-api.open-meteo.com/v1/air-quality', 'pm2_5,pm10'),
  ]);
  const now = (options.now ?? (() => new Date()))();
  const issues: EnvironmentSnapshot['issues'] = [];
  let weather: Weather | null = null, air: Air | null = null;
  try { if (weatherResult.status !== 'fulfilled') throw new Error(); weather = parseWeather(weatherResult.value, now); } catch { issues.push('WEATHER_UNAVAILABLE'); }
  try { if (airResult.status !== 'fulfilled') throw new Error(); air = parseAir(airResult.value, now); } catch { issues.push('AIR_UNAVAILABLE'); }
  if (!weather && !air) throw new Error('Environment unavailable');
  if ([weather?.humidity, weather?.temperature, weather?.weatherCode, air?.pm25, air?.pm10].some(value => value === null || value === undefined)) issues.push('MISSING_VALUES');
  return { region: { ...region }, fetchedAt: now.toISOString(), source: 'OPEN_METEO_MODEL', weather, air, issues };
}
