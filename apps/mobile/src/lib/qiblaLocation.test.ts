import { test } from "node:test";
import assert from "node:assert/strict";
import { chooseQuickFix, FRESH_FIX_MS, OLD_FIX_MS, isLocationOld } from "./qiblaLocation.ts";

const now = 1_000_000_000;
const ist = { latitude: 41.0, longitude: 28.9 };

test("taze son bilinen konum yenileme gerektirmez", () => {
  assert.deepEqual(
    chooseQuickFix({ coords: ist, timestamp: now - 1000 }, null, now),
    { coords: ist, refine: false, ageMs: 1000 },
  );
});
test("eski son bilinen konum hemen kullanılır, arka planda yenilenir", () => {
  assert.deepEqual(
    chooseQuickFix({ coords: ist, timestamp: now - FRESH_FIX_MS - 1 }, null, now),
    { coords: ist, refine: true, ageMs: FRESH_FIX_MS + 1 },
  );
});
test("gelecekten gelen zaman damgası taze sayılmaz ve yaşı bilinmez", () => {
  const fix = chooseQuickFix({ coords: ist, timestamp: now + 60_000 }, null, now);
  assert.equal(fix?.refine, true);
  assert.equal(fix?.ageMs, null);
});
test("son bilinen yoksa kayıtlı konum kullanılır ve yenilenir", () => {
  assert.deepEqual(
    chooseQuickFix(null, { lat: 39.9, lng: 32.8 }, now),
    { coords: { latitude: 39.9, longitude: 32.8 }, refine: true, ageMs: null },
  );
  assert.deepEqual(
    chooseQuickFix(null, { coords: { lat: 39.9, lng: 32.8 }, ageMs: 3600_000 }, now),
    { coords: { latitude: 39.9, longitude: 32.8 }, refine: true, ageMs: 3600_000 },
  );
});
test("24 saatten eski veya yaşı bilinmeyen konum eski sayılır", () => {
  assert.equal(isLocationOld(null), true);
  assert.equal(isLocationOld(undefined), true);
  assert.equal(isLocationOld(Number.NaN), true);
  assert.equal(isLocationOld(OLD_FIX_MS + 1), true);
  assert.equal(isLocationOld(OLD_FIX_MS), false);
  assert.equal(isLocationOld(1000), false);
});
test("geçersiz konumlar yok sayılır", () => {
  assert.equal(chooseQuickFix(null, null, now), null);
  assert.equal(chooseQuickFix({ coords: { latitude: 0, longitude: 0 }, timestamp: now }, null, now), null);
  assert.equal(chooseQuickFix(null, { lat: Number.NaN, lng: 10 }, now), null);
  assert.equal(chooseQuickFix(null, { lat: 95, lng: 10 }, now), null);
});
