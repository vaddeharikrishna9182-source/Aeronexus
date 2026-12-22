import type { AirportRecord, TelemetryAircraft, TelemetryData, WeatherData } from '../types.ts';

interface CacheEntry<T> {
  data: T;
  expiresAt: number;
}

const weatherCache = new Map<string, CacheEntry<WeatherData>>();
const telemetryCache = new Map<string, CacheEntry<TelemetryData>>();
const lastTelemetrySync = new Map<string, string>();

const WEATHER_TTL_MS = 5 * 60 * 1000; // 5 minutes
const TELEMETRY_TTL_MS = 45 * 1000; // 45 seconds (respect OpenSky rate limits)

const WMO_LABELS: Record<number, string> = {
  0: 'Clear sky',
  1: 'Mainly clear',
  2: 'Partly cloudy',
  3: 'Overcast',
  45: 'Fog',
  48: 'Depositing rime fog',
  51: 'Light drizzle',
  53: 'Moderate drizzle',
  55: 'Dense drizzle',
  61: 'Slight rain',
  63: 'Moderate rain',
  65: 'Heavy rain',
  71: 'Slight snow',
  80: 'Slight rain showers',
  81: 'Moderate rain showers',
  82: 'Violent rain showers',
  95: 'Thunderstorm',
  96: 'Thunderstorm with hail',
  99: 'Heavy thunderstorm with hail',
};

function labelFromWmo(code: number | null): string {
  if (code === null || code === undefined) return 'Unknown';
  return WMO_LABELS[code] ?? `Weather code ${code}`;
}

async function fetchWithTimeout(
  url: string,
  options: RequestInit = {},
  timeoutMs = 7000,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function getAirportWeather(airport: AirportRecord): Promise<WeatherData> {
  const cached = weatherCache.get(airport.id);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  const now = new Date().toISOString();
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${airport.latitude}&longitude=${airport.longitude}` +
    `&current=temperature_2m,precipitation,weather_code,wind_speed_10m,wind_direction_10m,visibility` +
    `&hourly=temperature_2m,precipitation,weather_code,wind_speed_10m&forecast_days=1&timezone=auto`;

  try {
    const resp = await fetchWithTimeout(url, { headers: { Accept: 'application/json' } }, 7000);
    if (!resp.ok) {
      throw new Error(`Open-Meteo HTTP ${resp.status}`);
    }
    const json = (await resp.json()) as {
      current?: {
        temperature_2m?: number;
        precipitation?: number;
        weather_code?: number;
        wind_speed_10m?: number;
        wind_direction_10m?: number;
        visibility?: number;
      };
      hourly?: {
        time?: string[];
        temperature_2m?: number[];
        precipitation?: number[];
        weather_code?: number[];
        wind_speed_10m?: number[];
      };
    };

    const cur = json.current ?? {};
    const windSpeed = typeof cur.wind_speed_10m === 'number' ? cur.wind_speed_10m : null;
    const precip = typeof cur.precipitation === 'number' ? cur.precipitation : null;
    const visibility = typeof cur.visibility === 'number' ? cur.visibility : null;
    const code = typeof cur.weather_code === 'number' ? cur.weather_code : null;

    const riskNotes: string[] = [];
    let risk: WeatherData['operationalRisk'] = 'LOW';

    if (code !== null && code >= 95) {
      risk = 'HIGH';
      riskNotes.push('Thunderstorm activity reported; potential ramp pause and approach delays.');
    }
    if (precip !== null && precip >= 5) {
      risk = 'HIGH';
      riskNotes.push(`Heavy precipitation (${precip.toFixed(1)} mm) may reduce runway braking efficiency.`);
    } else if (precip !== null && precip > 0.5) {
      if (risk === 'LOW') risk = 'MODERATE';
      riskNotes.push(`Active precipitation (${precip.toFixed(1)} mm) reported.`);
    }
    if (windSpeed !== null && windSpeed >= 40) {
      risk = 'HIGH';
      riskNotes.push(`Strong winds (${windSpeed.toFixed(0)} km/h) may require crosswind checks.`);
    } else if (windSpeed !== null && windSpeed >= 25) {
      if (risk === 'LOW') risk = 'MODERATE';
      riskNotes.push(`Elevated surface winds (${windSpeed.toFixed(0)} km/h).`);
    }
    if (visibility !== null && visibility < 1500) {
      risk = 'HIGH';
      riskNotes.push(`Low visibility (${Math.round(visibility)} m); low-visibility procedures may apply.`);
    } else if (visibility !== null && visibility < 4000) {
      if (risk === 'LOW') risk = 'MODERATE';
      riskNotes.push(`Reduced visibility (${Math.round(visibility)} m).`);
    }
    if (riskNotes.length === 0) {
      riskNotes.push('Current Open-Meteo metrics show nominal operational conditions.');
    }

    const times = json.hourly?.time ?? [];
    const currentIdx = Math.max(
      0,
      times.findIndex((t) => new Date(t).getTime() >= Date.now() - 30 * 60_000),
    );
    const forecastNext6Hours = times.slice(currentIdx, currentIdx + 6).map((t, offset) => {
      const idx = currentIdx + offset;
      return {
        time: t,
        temperatureC: json.hourly?.temperature_2m?.[idx] ?? null,
        windSpeedKmh: json.hourly?.wind_speed_10m?.[idx] ?? null,
        precipitationMm: json.hourly?.precipitation?.[idx] ?? null,
        conditionLabel: labelFromWmo(json.hourly?.weather_code?.[idx] ?? null),
      };
    });

    const data: WeatherData = {
      airportId: airport.id,
      airportCode: airport.code,
      status: 'AVAILABLE',
      source: 'Open-Meteo API',
      fetchedAt: now,
      isStale: false,
      temperatureC: typeof cur.temperature_2m === 'number' ? cur.temperature_2m : null,
      windSpeedKmh: windSpeed,
      windDirectionDeg: typeof cur.wind_direction_10m === 'number' ? cur.wind_direction_10m : null,
      precipitationMm: precip,
      visibilityMeters: visibility,
      weatherCode: code,
      conditionLabel: labelFromWmo(code),
      operationalRisk: risk,
      riskNotes,
      forecastNext6Hours,
      errorMessage: null,
    };

    weatherCache.set(airport.id, { data, expiresAt: Date.now() + WEATHER_TTL_MS });
    return data;
  } catch (err) {
    const stale = cached?.data;
    if (stale) {
      return {
        ...stale,
        isStale: true,
        errorMessage: `Refresh failed (${err instanceof Error ? err.message : 'network error'}); showing cached snapshot.`,
      };
    }
    return {
      airportId: airport.id,
      airportCode: airport.code,
      status: 'UNAVAILABLE',
      source: 'Open-Meteo API',
      fetchedAt: now,
      isStale: false,
      temperatureC: null,
      windSpeedKmh: null,
      windDirectionDeg: null,
      precipitationMm: null,
      visibilityMeters: null,
      weatherCode: null,
      conditionLabel: 'Unavailable',
      operationalRisk: 'LOW',
      riskNotes: [
        'Live weather could not be retrieved. Weather is never fabricated or assumed as a delay cause.',
      ],
      forecastNext6Hours: [],
      errorMessage: err instanceof Error ? err.message : 'Open-Meteo request failed',
    };
  }
}

export async function getAirportTelemetry(airport: AirportRecord): Promise<TelemetryData> {
  const cached = telemetryCache.get(airport.id);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  const now = new Date().toISOString();
  const delta = 1.6; // ~175 km radius box
  const boundingBox = {
    lamin: Number((airport.latitude - delta).toFixed(4)),
    lomin: Number((airport.longitude - delta).toFixed(4)),
    lamax: Number((airport.latitude + delta).toFixed(4)),
    lomax: Number((airport.longitude + delta).toFixed(4)),
  };

  const url =
    `https://opensky-network.org/api/states/all?lamin=${boundingBox.lamin}` +
    `&lomin=${boundingBox.lomin}&lamax=${boundingBox.lamax}&lomax=${boundingBox.lomax}`;

  const headers: Record<string, string> = { Accept: 'application/json' };
  if (process.env.OPENSKY_USERNAME && process.env.OPENSKY_PASSWORD) {
    const encoded = Buffer.from(
      `${process.env.OPENSKY_USERNAME}:${process.env.OPENSKY_PASSWORD}`,
    ).toString('base64');
    headers.Authorization = `Basic ${encoded}`;
  }

  try {
    const resp = await fetchWithTimeout(url, { headers }, 8000);
    if (!resp.ok) {
      throw new Error(`OpenSky HTTP ${resp.status}${resp.status === 429 ? ' (rate limited)' : ''}`);
    }
    const json = (await resp.json()) as { states?: Array<Array<unknown>> | null };
    const rawStates = json.states ?? [];

    const aircraft: TelemetryAircraft[] = rawStates
      .filter((s) => typeof s[5] === 'number' && typeof s[6] === 'number')
      .slice(0, 80)
      .map((s) => ({
        icao24: String(s[0] ?? ''),
        callsign: typeof s[1] === 'string' && s[1].trim() ? s[1].trim() : null,
        originCountry: String(s[2] ?? 'Unknown'),
        longitude: Number(s[5]),
        latitude: Number(s[6]),
        altitudeMeters: typeof s[7] === 'number' ? Math.round(s[7]) : null,
        onGround: Boolean(s[8]),
        velocityMs: typeof s[9] === 'number' ? Number(s[9].toFixed(1)) : null,
        headingDeg: typeof s[10] === 'number' ? Math.round(s[10]) : null,
        lastContact:
          typeof s[4] === 'number' ? new Date(s[4] * 1000).toISOString() : now,
      }));

    lastTelemetrySync.set(airport.id, now);

    const data: TelemetryData = {
      airportId: airport.id,
      airportCode: airport.code,
      status: aircraft.length > 0 ? 'AVAILABLE' : 'EMPTY_AIRSPACE',
      source: 'OpenSky Network API',
      fetchedAt: now,
      lastSuccessfulSync: now,
      isStale: false,
      aircraftCount: aircraft.length,
      aircraft,
      boundingBox,
      notice:
        aircraft.length > 0
          ? 'Live ADS-B state vectors from OpenSky Network. State vectors do not include commercial manifests or gate assignments.'
          : 'OpenSky responded with no airborne state vectors currently inside this bounding box.',
      errorMessage: null,
    };

    telemetryCache.set(airport.id, { data, expiresAt: Date.now() + TELEMETRY_TTL_MS });
    return data;
  } catch (err) {
    const stale = cached?.data;
    if (stale) {
      return {
        ...stale,
        isStale: true,
        notice: 'Showing last cached OpenSky state vectors; refresh failed.',
        errorMessage: err instanceof Error ? err.message : 'OpenSky request failed',
      };
    }
    return {
      airportId: airport.id,
      airportCode: airport.code,
      status: 'UNAVAILABLE',
      source: 'OpenSky Network API',
      fetchedAt: now,
      lastSuccessfulSync: lastTelemetrySync.get(airport.id) ?? null,
      isStale: false,
      aircraftCount: 0,
      aircraft: [],
      boundingBox,
      notice:
        'Live OpenSky telemetry is unavailable right now. AeroNexus never invents aircraft GPS positions.',
      errorMessage: err instanceof Error ? err.message : 'OpenSky request failed',
    };
  }
}
