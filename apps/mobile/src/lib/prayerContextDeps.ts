import * as Location from "expo-location";
import { storage } from "./storage";
import { getManualCity, resolveDiyanetCity, roundCoord2 } from "./diyanetPrayer";
import { deviceOffsetMin, diyanetDeps } from "./diyanetPrayerDeps";
import { deviceTimeZone } from "./timeZone";
import { intlZoneSupported } from "./prayerInstant";
import type { PrayerContext } from "./prayerDayRepository";
import {
  ISTANBUL_FALLBACK,
  parseSavedCoordsWithAge,
  resolveCoordsWithFallback,
  serializeCoords,
  withTimeout,
  type Coords,
  type CoordsWithAge,
} from "./locationCoords";

export { ISTANBUL_FALLBACK, withTimeout };
export type { Coords, CoordsWithAge };

// Başarılı her konum çözümü buraya yazılır. Canlı konum alınamadığında (özellikle
// ARKA PLAN görevi: yalnız-ön-plan izinle GPS çağrısı başarısız olur) İstanbul'a
// düşmeden önce kullanıcının son bilinen konumu kullanılır.
export const LAST_COORDS_KEY = "lastKnownCoords";

export function rememberCoords(c: Coords): void {
  storage.setJSON(LAST_COORDS_KEY, serializeCoords(c)).catch(() => {});
}

// Son kaydedilen konum ve yaşı (yoksa null; eski kayıtlarda ageMs null).
export async function getSavedCoordsWithAge(): Promise<CoordsWithAge | null> {
  try {
    const saved = await storage.getJSON<unknown>(LAST_COORDS_KEY);
    return parseSavedCoordsWithAge(saved);
  } catch { /* okunamadı */ }
  return null;
}

// Son kaydedilen konum (yoksa null) — kıble ekranının anında açılması için.
export async function getSavedCoords(): Promise<Coords | null> {
  const saved = await getSavedCoordsWithAge();
  return saved ? saved.coords : null;
}

export async function savedCoordsOrIstanbul(): Promise<Coords> {
  const saved = await getSavedCoords();
  return saved ?? ISTANBUL_FALLBACK;
}

async function getManualCoords(): Promise<Coords | null> {
  const manual = await getManualCity(diyanetDeps());
  return manual !== null ? { lat: manual.lat, lng: manual.lon } : null;
}

async function readCurrentPositionCoords(): Promise<Coords | null> {
  const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
  if (!pos || !("coords" in pos)) return null;
  return { lat: pos.coords.latitude, lng: pos.coords.longitude };
}

async function readLastKnownCoords(): Promise<Coords | null> {
  const pos = await Location.getLastKnownPositionAsync({ maxAge: 10 * 60 * 1000 });
  if (!pos || !("coords" in pos)) return null;
  return { lat: pos.coords.latitude, lng: pos.coords.longitude };
}

// İzin SORMADAN mevcut izni okuyarak konum getirir (sessiz arka plan yenilemesi için).
export async function getLocationSilent(): Promise<Coords> {
  return resolveCoordsWithFallback({
    getManualCity: getManualCoords,
    getPermissionStatus: async () => (await Location.getForegroundPermissionsAsync()).status,
    getLastKnownPosition: readLastKnownCoords,
    getCurrentPosition: readCurrentPositionCoords,
    readSavedCoords: getSavedCoords,
    saveCoords: rememberCoords,
    timeoutMs: 8000,
  });
}

// Ana sayfa konumu: önce OS'un 10 dk içindeki son bilinen konumu (anında),
// yoksa 10 sn'e kadar canlı GPS; izin yoksa/başarısızsa kayıtlı son konum (yoksa İstanbul).
export async function getHomeLocation(): Promise<Coords> {
  return resolveCoordsWithFallback({
    getManualCity: getManualCoords,
    getPermissionStatus: async () => (await Location.getForegroundPermissionsAsync()).status,
    getLastKnownPosition: readLastKnownCoords,
    getCurrentPosition: readCurrentPositionCoords,
    readSavedCoords: getSavedCoords,
    saveCoords: rememberCoords,
    timeoutMs: 10000,
  });
}

export async function buildPrayerContext(lat: number, lng: number): Promise<PrayerContext> {
  const deps = diyanetDeps();
  const manual = await getManualCity(deps);
  const matchesManual = manual !== null && Math.abs(manual.lat - lat) < 1e-6 && Math.abs(manual.lon - lng) < 1e-6;
  const offMin = deviceOffsetMin();
  const city = matchesManual ? manual : await resolveDiyanetCity(lat, lng, offMin, deps);
  const deviceTz = deviceTimeZone();
  return {
    cityKey: city ? `${matchesManual ? "m" : "c"}${city.id}` : `geo:${roundCoord2(lat).toFixed(2)},${roundCoord2(lng).toFixed(2)}`,
    diyanetCity: city,
    lat, lon: lng, cityTimeZone: intlZoneSupported() ? city?.tz ?? deviceTz : deviceTz,
    deviceTimeZone: deviceTz, offMin, nowMs: Date.now(),
  };
}

