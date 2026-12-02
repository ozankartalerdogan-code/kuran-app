// Kıble ekranının anlık konum seçimi: bekletmeden pusula açmak için eldeki en iyi konum.
// Kıble yönü şehir içinde neredeyse değişmez; eski konum yaklaşık gösterilir ve arka planda yenilenir.
export type LatLng = { latitude: number; longitude: number };
export type QuickFix = { coords: LatLng; refine: boolean; ageMs: number | null } | null;

// Bu süreden yeni "son bilinen konum" taze sayılır, yenileme yapılmaz.
export const FRESH_FIX_MS = 10 * 60 * 1000;
// Bu süreden eski (veya yaşı bilinmeyen) konumda yönün yanlış olabileceği uyarılır.
export const OLD_FIX_MS = 24 * 60 * 60 * 1000;

export function isLocationOld(ageMs: number | null | undefined): boolean {
  return ageMs == null || !Number.isFinite(ageMs) || ageMs > OLD_FIX_MS;
}

type SavedInput =
  | { lat: number; lng: number; ageMs?: number | null }
  | { coords: { lat: number; lng: number }; ageMs: number | null };

function valid(c: { latitude?: unknown; longitude?: unknown } | null | undefined): c is LatLng {
  return !!c && typeof c.latitude === "number" && typeof c.longitude === "number" &&
    Number.isFinite(c.latitude) && Number.isFinite(c.longitude) &&
    Math.abs(c.latitude) <= 90 && Math.abs(c.longitude) <= 180 &&
    !(c.latitude === 0 && c.longitude === 0);
}

export function chooseQuickFix(
  lastKnown: { coords: { latitude: number; longitude: number }; timestamp: number } | null,
  saved: SavedInput | null,
  now: number,
): QuickFix {
  if (lastKnown && valid(lastKnown.coords)) {
    const age = now - lastKnown.timestamp;
    const ageMs = Number.isFinite(age) && age >= 0 ? age : null;
    return {
      coords: { latitude: lastKnown.coords.latitude, longitude: lastKnown.coords.longitude },
      refine: !(ageMs !== null && ageMs <= FRESH_FIX_MS),
      ageMs,
    };
  }
  if (saved) {
    const raw = "coords" in saved ? saved.coords : saved;
    const coords = { latitude: raw.lat, longitude: raw.lng };
    if (valid(coords)) {
      const ageMs = typeof saved.ageMs === "number" && Number.isFinite(saved.ageMs) && saved.ageMs >= 0
        ? saved.ageMs
        : null;
      return { coords, refine: true, ageMs };
    }
  }
  return null;
}
