export const ISTANBUL_FALLBACK = { lat: 41.0082, lng: 28.9784 };

export type Coords = { lat: number; lng: number };
export type StoredCoords = Coords & { at?: number };
export type CoordsWithAge = { coords: Coords; ageMs: number | null };

export function serializeCoords(c: Coords, nowMs = Date.now()): StoredCoords {
  return { lat: c.lat, lng: c.lng, at: nowMs };
}

// Eski kayıtlar `at` alanı olmadan saklanmış olabilir; geriye uyum için kabul edilir.
export function parseSavedCoordsWithAge(raw: unknown, nowMs = Date.now()): CoordsWithAge | null {
  if (!raw || typeof raw !== "object") return null;
  const record = raw as { lat?: unknown; lng?: unknown; at?: unknown };
  if (
    typeof record.lat !== "number" || !Number.isFinite(record.lat) ||
    typeof record.lng !== "number" || !Number.isFinite(record.lng)
  ) {
    return null;
  }
  const ageMs = typeof record.at === "number" && Number.isFinite(record.at)
    ? Math.max(0, nowMs - record.at)
    : null;
  return { coords: { lat: record.lat, lng: record.lng }, ageMs };
}

// Başarıda ve hatada zamanlayıcıyı temizleyerek açık handle bırakmaz.
export async function withTimeout<T>(p: Promise<T>, ms: number): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      p,
      new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), ms);
      }),
    ]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

export type LocationResolutionDeps = {
  getManualCity: () => Promise<Coords | null>;
  getPermissionStatus: () => Promise<string>;
  getLastKnownPosition?: () => Promise<Coords | null>;
  getCurrentPosition: () => Promise<Coords | null>;
  readSavedCoords: () => Promise<Coords | null>;
  saveCoords: (c: Coords) => void;
  timeoutMs: number;
};

export async function resolveCoordsWithFallback(deps: LocationResolutionDeps): Promise<Coords> {
  const manual = await deps.getManualCity().catch(() => null);
  if (manual !== null) return manual;

  const fallback = async (): Promise<Coords> => {
    const saved = await deps.readSavedCoords().catch(() => null);
    return saved ?? ISTANBUL_FALLBACK;
  };

  try {
    const status = await deps.getPermissionStatus();
    if (status !== "granted") return fallback();
    const lastKnown = deps.getLastKnownPosition
      ? await deps.getLastKnownPosition().catch(() => null)
      : null;
    const pos = lastKnown ?? await withTimeout(deps.getCurrentPosition(), deps.timeoutMs);
    if (!pos) return fallback();
    deps.saveCoords(pos);
    return pos;
  } catch {
    return fallback();
  }
}
