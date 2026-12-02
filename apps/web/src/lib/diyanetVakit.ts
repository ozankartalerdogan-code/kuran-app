export type DiyanetCity = {
  id: number;
  name: string;
  state: string;
  country: string;
  lat: number;
  lon: number;
  tz: string;
};

export type VakitKey = "imsak" | "gunes" | "ogle" | "ikindi" | "aksam" | "yatsi";

export type VakitDay = {
  date: string;
  times: Record<VakitKey, string>;
  hijri: { day: number; month: number; year: number } | null;
  utcOffsetMin: number;
};

const REQUIRED_CITY_FIELDS = ["id", "name", "state", "country", "lat", "lon", "tz"] as const;
const TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;
const DATE_SHORT_PATTERN = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/;
const DATE_YMD_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const MONTH_PATTERN = /^(\d{4})-(\d{2})$/;
const HIJRI_PATTERN = /^(\d{1,2})\.(\d{1,2})\.(\d{1,4})$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

function daysInMonth(year: number, month: number): number {
  if (month < 1 || month > 12) return 0;
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function roundTo(value: number, digits: number): number {
  const factor = 10 ** digits;
  const rounded = Math.round(value * factor) / factor;
  return Object.is(rounded, -0) ? 0 : rounded;
}

export function decodeCities(json: unknown): DiyanetCity[] {
  if (!isRecord(json)) throw new Error("Gecersiz sehir verisi: kok nesne bekleniyordu");
  if (json.v !== 1) throw new Error(`Desteklenmeyen sehir verisi surumu: ${String(json.v)}`);
  if (!Array.isArray(json.fields) || !Array.isArray(json.rows)) {
    throw new Error("Gecersiz sehir verisi: fields ve rows dizileri gerekli");
  }

  const index = new Map<string, number>();
  json.fields.forEach((field, i) => {
    if (typeof field === "string") index.set(field, i);
  });

  const missingField = REQUIRED_CITY_FIELDS.some((field) => !index.has(field));
  if (missingField) return [];

  const cities: DiyanetCity[] = [];
  const idIndex = index.get("id");
  const nameIndex = index.get("name");
  const stateIndex = index.get("state");
  const countryIndex = index.get("country");
  const latIndex = index.get("lat");
  const lonIndex = index.get("lon");
  const tzIndex = index.get("tz");
  if (
    idIndex === undefined ||
    nameIndex === undefined ||
    stateIndex === undefined ||
    countryIndex === undefined ||
    latIndex === undefined ||
    lonIndex === undefined ||
    tzIndex === undefined
  ) {
    throw new Error("decodeCities: unexpected missing field index");
  }
  for (const row of json.rows) {
    if (!Array.isArray(row)) continue;

    const id = row[idIndex];
    const name = row[nameIndex];
    const state = row[stateIndex];
    const country = row[countryIndex];
    const lat = row[latIndex];
    const lon = row[lonIndex];
    const tz = row[tzIndex];

    if (!Number.isInteger(id) || typeof id !== "number") continue;
    if (!isNonEmptyString(name) || typeof state !== "string" || typeof country !== "string") continue;
    if (!isFiniteNumber(lat) || !isFiniteNumber(lon) || !isNonEmptyString(tz)) continue;

    cities.push({ id, name, state, country, lat, lon, tz });
  }

  return cities;
}

export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(a)));
}

export function findNearestCity(
  lat: number,
  lon: number,
  cities: DiyanetCity[],
  opts?: {
    maxKm?: number;
    utcOffsetMin?: number;
    offsetOf?: (tz: string) => number | null;
    offsetsOf?: (tz: string) => number[];
  },
): { city: DiyanetCity; distanceKm: number } | null {
  const maxKm = opts?.maxKm ?? 50;
  const offsetOf = opts?.offsetOf;
  const offsetsOf = opts?.offsetsOf;
  const utcOffsetMin = opts?.utcOffsetMin;
  const filterByOffset =
    utcOffsetMin !== undefined && (typeof offsetsOf === "function" || typeof offsetOf === "function");

  let best: { city: DiyanetCity; distanceKm: number } | null = null;

  for (const city of cities) {
    if (filterByOffset && utcOffsetMin !== undefined) {
      if (typeof offsetsOf === "function") {
        const allowed = offsetsOf(city.tz);
        if (allowed.length > 0 && !allowed.includes(utcOffsetMin)) continue;
      } else if (typeof offsetOf === "function") {
        const cityOffset = offsetOf(city.tz);
        if (cityOffset !== null && cityOffset !== utcOffsetMin) continue;
      }
    }

    const distanceKm = haversineKm(lat, lon, city.lat, city.lon);
    if (best === null || distanceKm < best.distanceKm) {
      best = { city, distanceKm };
    }
  }

  if (best === null || best.distanceKm > maxKm) return null;
  return best;
}

export function roundCoord(x: number): number {
  return roundTo(x, 2);
}

export function parseDiyanetHijri(
  s: string | null | undefined,
): { day: number; month: number; year: number } | null {
  if (typeof s !== "string") return null;
  const match = HIJRI_PATTERN.exec(s.trim());
  if (!match) return null;

  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);

  if (!Number.isInteger(day) || day < 1 || day > 30) return null;
  if (!Number.isInteger(month) || month < 1 || month > 12) return null;
  if (!Number.isInteger(year) || year < 1) return null;

  return { day, month, year };
}

export function tzOffsetMin(tz: string, at: Date): number | null {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      timeZoneName: "longOffset",
    }).formatToParts(at);

    const name = parts.find((part) => part.type === "timeZoneName")?.value;
    if (!name) return null;
    if (name === "GMT" || name === "UTC") return 0;

    const match = /^(?:GMT|UTC)([+-])(\d{1,2})(?::(\d{2}))?$/.exec(name);
    if (!match) return null;

    const sign = match[1] === "-" ? -1 : 1;
    const hours = Number(match[2]);
    const minutes = Number(match[3] ?? "0");

    return sign * (hours * 60 + minutes);
  } catch {
    return null;
  }
}

const DST_WINDOW_MS = 2 * 3_600_000;

/**
 * Verilen saat diliminde `at` anı ve ±2 saat penceresindeki UTC ofsetlerini döndürür.
 * Yaz/kış saati geçişi sırasında istemci ile sunucu arasındaki kısa süreli farkı tolere eder.
 */
export function tzOffsetsNear(tz: string, at: Date): number[] {
  const offsets: number[] = [];
  for (const deltaMs of [0, -DST_WINDOW_MS, DST_WINDOW_MS]) {
    const offset = tzOffsetMin(tz, new Date(at.getTime() + deltaMs));
    if (offset !== null && !offsets.includes(offset)) {
      offsets.push(offset);
    }
  }
  return offsets;
}

export function formatOffset(min: number): string {
  if (!Number.isFinite(min)) return "+00:00";
  const total = Math.round(min);
  const sign = total < 0 ? "-" : "+";
  const absolute = Math.abs(total);
  return `${sign}${pad2(Math.floor(absolute / 60))}:${pad2(absolute % 60)}`;
}

function parseGregorianDateShort(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const match = DATE_SHORT_PATTERN.exec(value.trim());
  if (!match) return null;

  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);

  if (month < 1 || month > 12) return null;
  if (day < 1 || day > daysInMonth(year, month)) return null;

  return `${year}-${pad2(month)}-${pad2(day)}`;
}

function validTime(value: unknown): value is string {
  return typeof value === "string" && TIME_PATTERN.test(value);
}

export function normalizeDiyanetDay(raw: unknown): VakitDay | null {
  if (!isRecord(raw)) return null;

  const date = parseGregorianDateShort(raw.gregorianDateShort);
  if (date === null) return null;

  const fajr = raw.fajr;
  const sunrise = raw.sunrise;
  const dhuhr = raw.dhuhr;
  const asr = raw.asr;
  const maghrib = raw.maghrib;
  const isha = raw.isha;

  if (
    !validTime(fajr) ||
    !validTime(sunrise) ||
    !validTime(dhuhr) ||
    !validTime(asr) ||
    !validTime(maghrib) ||
    !validTime(isha)
  ) {
    return null;
  }

  const gmt = raw.greenwichMeanTimeZone;
  if (!isFiniteNumber(gmt)) return null;

  const utcOffsetMin = Math.round(gmt * 60);
  if (!Number.isFinite(utcOffsetMin)) return null;

  const offset = formatOffset(utcOffsetMin);
  const at = (time: string) => `${date}T${time}:00${offset}`;

  return {
    date,
    times: {
      imsak: at(fajr),
      gunes: at(sunrise),
      ogle: at(dhuhr),
      ikindi: at(asr),
      aksam: at(maghrib),
      yatsi: at(isha),
    },
    hijri: parseDiyanetHijri(
      typeof raw.hijriDateShort === "string" ? raw.hijriDateShort : null,
    ),
    utcOffsetMin,
  };
}

export function monthKey(dateYmd: string): string {
  return dateYmd.slice(0, 7);
}

export function monthsToServe(todayYmd: string): string[] {
  const match = DATE_YMD_PATTERN.exec(todayYmd);
  if (!match) throw new Error(`Gecersiz tarih: ${todayYmd}`);

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  if (month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) {
    throw new Error(`Gecersiz tarih: ${todayYmd}`);
  }

  const months = [`${year}-${pad2(month)}`];
  if (day > daysInMonth(year, month) - 7) {
    const nextMonth = month === 12 ? 1 : month + 1;
    const nextYear = month === 12 ? year + 1 : year;
    months.push(`${nextYear}-${pad2(nextMonth)}`);
  }

  return months;
}

export function monthDateRange(month: string): { start: string; end: string } {
  const match = MONTH_PATTERN.exec(month);
  if (!match) throw new Error(`Gecersiz ay: ${month}`);

  const year = Number(match[1]);
  const monthNumber = Number(match[2]);
  if (monthNumber < 1 || monthNumber > 12) {
    throw new Error(`Gecersiz ay: ${month}`);
  }

  return {
    start: `${year}-${pad2(monthNumber)}-01`,
    end: `${year}-${pad2(monthNumber)}-${pad2(daysInMonth(year, monthNumber))}`,
  };
}
