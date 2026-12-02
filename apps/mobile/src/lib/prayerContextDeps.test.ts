import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ISTANBUL_FALLBACK,
  parseSavedCoordsWithAge,
  resolveCoordsWithFallback,
  serializeCoords,
  withTimeout,
  type Coords,
} from "./locationCoords.ts";

test("serializeCoords zaman damgası ekler", () => {
  const stored = serializeCoords({ lat: 39.9, lng: 32.8 }, 123456);
  assert.deepEqual(stored, { lat: 39.9, lng: 32.8, at: 123456 });
});

test("parseSavedCoordsWithAge eski (at yok) ve yeni kayıtları okur", () => {
  const legacy = parseSavedCoordsWithAge({ lat: 39.9, lng: 32.8 }, 10_000);
  assert.deepEqual(legacy, { coords: { lat: 39.9, lng: 32.8 }, ageMs: null });

  const fresh = parseSavedCoordsWithAge({ lat: 38.4, lng: 27.1, at: 4_000 }, 10_000);
  assert.deepEqual(fresh, { coords: { lat: 38.4, lng: 27.1 }, ageMs: 6_000 });

  const futureClock = parseSavedCoordsWithAge({ lat: 38.4, lng: 27.1, at: 12_000 }, 10_000);
  assert.deepEqual(futureClock, { coords: { lat: 38.4, lng: 27.1 }, ageMs: 0 });

  assert.equal(parseSavedCoordsWithAge(null, 10_000), null);
  assert.equal(parseSavedCoordsWithAge({ lat: "39", lng: 32 }, 10_000), null);
  assert.equal(parseSavedCoordsWithAge({ lat: Number.NaN, lng: 32 }, 10_000), null);
});

test("withTimeout başarıda sonucu döner ve sayacı temizler, zaman aşımında null döner", async () => {
  const ok = await withTimeout(Promise.resolve("tamam"), 5000);
  assert.equal(ok, "tamam");

  const timedOut = await withTimeout(new Promise<string>(() => {}), 10);
  assert.equal(timedOut, null);

  await assert.rejects(
    () => withTimeout(Promise.reject(new Error("gps-err")), 5000),
    /gps-err/,
  );
});

test("resolveCoordsWithFallback zaman aşımı ve izin reddinde kayıtlı konumu, yoksa İstanbul'u döner", async () => {
  const saved: Coords = { lat: 37.87, lng: 32.48 };

  const onTimeoutWithSaved = await resolveCoordsWithFallback({
    getManualCity: async () => null,
    getPermissionStatus: async () => "granted",
    getCurrentPosition: () => new Promise<Coords | null>(() => {}),
    readSavedCoords: async () => saved,
    saveCoords: () => { assert.fail("zaman aşımında kaydetmemeli"); },
    timeoutMs: 10,
  });
  assert.deepEqual(onTimeoutWithSaved, saved);

  const onTimeoutWithoutSaved = await resolveCoordsWithFallback({
    getManualCity: async () => null,
    getPermissionStatus: async () => "granted",
    getCurrentPosition: () => new Promise<Coords | null>(() => {}),
    readSavedCoords: async () => null,
    saveCoords: () => { assert.fail("zaman aşımında kaydetmemeli"); },
    timeoutMs: 10,
  });
  assert.deepEqual(onTimeoutWithoutSaved, ISTANBUL_FALLBACK);

  const onDeniedWithSaved = await resolveCoordsWithFallback({
    getManualCity: async () => null,
    getPermissionStatus: async () => "denied",
    getCurrentPosition: async () => { assert.fail("izin yokken GPS çağrılmamalı"); },
    readSavedCoords: async () => saved,
    saveCoords: () => {},
    timeoutMs: 10,
  });
  assert.deepEqual(onDeniedWithSaved, saved);
});

test("resolveCoordsWithFallback başarılı konumda kaydeder ve lastKnown önceliğini korur", async () => {
  const recorded: Coords[] = [];
  const gpsCoords: Coords = { lat: 36.89, lng: 30.71 };

  const fromGps = await resolveCoordsWithFallback({
    getManualCity: async () => null,
    getPermissionStatus: async () => "granted",
    getLastKnownPosition: async () => null,
    getCurrentPosition: async () => gpsCoords,
    readSavedCoords: async () => null,
    saveCoords: (c) => { recorded.push(c); },
    timeoutMs: 100,
  });
  assert.deepEqual(fromGps, gpsCoords);
  assert.deepEqual(recorded, [gpsCoords]);

  const lastKnownCoords: Coords = { lat: 40.18, lng: 29.06 };
  const fromLastKnown = await resolveCoordsWithFallback({
    getManualCity: async () => null,
    getPermissionStatus: async () => "granted",
    getLastKnownPosition: async () => lastKnownCoords,
    getCurrentPosition: async () => { assert.fail("lastKnown varken canlı GPS beklenmemeli"); },
    readSavedCoords: async () => null,
    saveCoords: (c) => { recorded.push(c); },
    timeoutMs: 100,
  });
  assert.deepEqual(fromLastKnown, lastKnownCoords);
  assert.deepEqual(recorded, [gpsCoords, lastKnownCoords]);
});

test("resolveCoordsWithFallback lastKnown hata verirse canlı GPS'e düşer ve sonucu kaydeder", async () => {
  const recorded: Coords[] = [];
  const gpsCoords: Coords = { lat: 39.92, lng: 32.85 };

  const result = await resolveCoordsWithFallback({
    getManualCity: async () => null,
    getPermissionStatus: async () => "granted",
    getLastKnownPosition: async () => { throw new Error("os-cache-err"); },
    getCurrentPosition: async () => gpsCoords,
    readSavedCoords: async () => null,
    saveCoords: (c) => { recorded.push(c); },
    timeoutMs: 8000,
  });
  assert.deepEqual(result, gpsCoords);
  assert.deepEqual(recorded, [gpsCoords]);
});
