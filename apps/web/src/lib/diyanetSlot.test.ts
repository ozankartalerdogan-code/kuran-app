import { test } from "node:test";
import assert from "node:assert/strict";
import { acquireDiyanetSlot } from "./diyanetSlot.ts";

test("healthy shared budget keeps lock and releases it after use", async () => {
  const deleted: string[] = [];
  const redis = {
    set: async () => "OK",
    del: async (key: string) => { deleted.push(key); },
  };
  const slot = await acquireDiyanetSlot(redis, { limit: async (key) => {
    assert.equal(key, "global");
    return { success: true };
  } }, 11002, "2026-11-01");
  assert.equal(typeof slot, "function");
  if (typeof slot === "function") await slot();
  assert.deepEqual(deleted, ["diyanet:lock:11002:2026-11-01"]);
});

test("shared budget denial and timeout cannot authorize Diyanet", async () => {
  for (const result of [{ success: false }, { success: true, reason: "timeout" }]) {
    let deleted = false;
    const slot = await acquireDiyanetSlot({
      set: async () => "OK",
      del: async () => { deleted = true; },
    }, { limit: async () => result }, 11002, "2026-11-01");
    assert.equal(slot, false);
    assert.equal(deleted, true);
  }
});

test("daily city cap allows up to 80 requests with 26h TTL and blocks 81st", async () => {
  const counts = new Map<string, number>();
  const expiries: Array<{ key: string; seconds: number }> = [];
  const deleted: string[] = [];
  const redis = {
    set: async () => "OK",
    del: async (key: string) => { deleted.push(key); },
    incr: async (key: string) => {
      const next = (counts.get(key) ?? 0) + 1;
      counts.set(key, next);
      return next;
    },
    expire: async (key: string, seconds: number) => {
      expiries.push({ key, seconds });
      return 1;
    },
  };
  const limiter = { limit: async () => ({ success: true }) };

  for (let i = 1; i <= 80; i++) {
    const slot = await acquireDiyanetSlot(redis, limiter, 11002, "2026-11-01", { todayYmd: "2026-11-15" });
    assert.equal(typeof slot, "function");
  }
  assert.deepEqual(expiries, [{ key: "diyanet:daily:11002:2026-11-15", seconds: 26 * 3600 }]);

  const overCap = await acquireDiyanetSlot(redis, limiter, 11002, "2026-11-01", { todayYmd: "2026-11-15" });
  assert.equal(overCap, false);
  assert.deepEqual(deleted, ["diyanet:lock:11002:2026-11-01"]);
});

test("daily cap fails open when Redis is absent or daily counter errors", async () => {
  assert.equal(await acquireDiyanetSlot(null, null, 11002, "2026-11-01"), true);

  const redis = {
    set: async () => "OK",
    del: async () => 1,
    incr: async () => { throw new Error("daily counter unavailable"); },
  };
  const slot = await acquireDiyanetSlot(redis, { limit: async () => ({ success: true }) }, 11002, "2026-11-01");
  assert.equal(typeof slot, "function");
});
