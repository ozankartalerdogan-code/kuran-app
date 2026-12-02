import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as ts from "typescript";
import * as mealLookup from "../lib/mealLookup.ts";

function compile(file: string, modules: Record<string, unknown>) {
  const source = readFileSync(new URL(file, import.meta.url), "utf8");
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const mod = { exports: {} };
  new Function("require", "exports", "module", compiled)((id: string) => {
    if (!(id in modules)) throw new Error(`Native module unavailable: ${id}`);
    return modules[id];
  }, mod.exports, mod);
  return mod.exports;
}

const realPool = JSON.parse(readFileSync(new URL("../data/emirAyetleri.json", import.meta.url), "utf8"));
const surahNamesEn = JSON.parse(readFileSync(new URL("../data/surahNamesEn.json", import.meta.url), "utf8"));
const mealEnPickthall = JSON.parse(readFileSync(new URL("../data/meal_en_pickthall.json", import.meta.url), "utf8"));

function loadEmir(poolOverride?: unknown[]) {
  const poolData = poolOverride ?? realPool;
  const i18nStub = { getLang: () => "tr", useLang: () => "tr" };
  const reactStub = { useCallback: (fn: unknown) => fn };

  const surahNamesApi = compile("../lib/surahNames.ts", {
    react: reactStub,
    "../i18n": i18nStub,
    "../data/surahNamesEn.json": surahNamesEn,
  });

  const englishMealApi = compile("../lib/englishMeal.ts", {
    react: reactStub,
    "../i18n": i18nStub,
    "./mealLookup": mealLookup,
    "../data/meal_en_pickthall.json": mealEnPickthall,
  });

  const rotationApi = compile("./emirRotation.ts", {
    "../data/emirAyetleri.json": poolData,
  }) as typeof import("./emirRotation");

  const mushafTextApi = compile("../lib/mushafText.ts", {});

  const emirApi = compile("./iosEmirWidget.ts", {
    "../data/emirAyetleri.json": poolData,
    "../lib/mushafText": mushafTextApi,
    "../lib/englishMeal": englishMealApi,
    "../lib/surahNames": surahNamesApi,
    "./emirRotation": rotationApi,
  }) as typeof import("./iosEmirWidget");

  return { emirApi, rotationApi };
}

const { emirApi, rotationApi } = loadEmir();

test("dilim sınırları (her 4 saatte bir) ve 14 gün = 84 dilim", () => {
  // Yerel saat 11:15 -> mevcut dilim 08:00:00.000
  const localNow = new Date(2026, 10, 19, 11, 15, 30, 500);
  const payload = emirApi.buildIosEmirPayload({
    nowMs: localNow.getTime(),
    lang: "tr",
    theme: null,
    pickRandom: () => 0.5,
  });

  assert.equal(payload.v, 1);
  assert.equal(payload.lang, "tr");
  assert.equal(payload.theme, null);
  assert.equal(payload.writtenAtMs, localNow.getTime());
  assert.equal(payload.slots.length, 84);

  const expectedFirstStart = new Date(2026, 10, 19, 8, 0, 0, 0).getTime();
  assert.equal(payload.slots[0].startMs, expectedFirstStart);

  for (let k = 0; k < payload.slots.length; k++) {
    const slot = payload.slots[k];
    const slotDate = new Date(slot.startMs);
    assert.equal(slotDate.getMinutes(), 0);
    assert.equal(slotDate.getSeconds(), 0);
    assert.equal(slotDate.getMilliseconds(), 0);
    assert.equal(slotDate.getHours() % 4, 0);

    if (k > 0) {
      // Her dilim 4 saatlik yerel sınıra denk gelir
      const prev = new Date(payload.slots[k - 1].startMs);
      const expectedNext = new Date(
        prev.getFullYear(),
        prev.getMonth(),
        prev.getDate(),
        prev.getHours() + 4,
        0,
        0,
        0,
      ).getTime();
      assert.equal(slot.startMs, expectedNext);
    }

    const expectedAyet = rotationApi.currentEmirAyet(slotDate)!;
    assert.equal(payload.ayets[slot.i].key, expectedAyet.verse_key);
  }
});

test("slots ve extras indeksleri geçerli, extras = 24, ayets'te tekrar yok", () => {
  let step = 0;
  const pickRandom = () => {
    step = (step + 1) % 50;
    return step / 50;
  };
  const nowMs = new Date(2026, 10, 19, 0, 0, 0, 0).getTime();
  const payload = emirApi.buildIosEmirPayload({
    nowMs,
    lang: "tr",
    theme: "dark",
    pickRandom,
  });

  assert.equal(payload.theme, "dark");
  assert.equal(payload.extras.length, 24);
  for (const s of payload.slots) {
    assert.ok(s.i >= 0 && s.i < payload.ayets.length);
  }
  for (const idx of payload.extras) {
    assert.ok(idx >= 0 && idx < payload.ayets.length);
  }

  const keys = payload.ayets.map(a => a.key);
  assert.equal(new Set(keys).size, keys.length);

  for (const ayet of payload.ayets) {
    assert.ok(ayet.badge.includes(`${ayet.surah}:${ayet.ayah}`));
    assert.ok(ayet.a11y.includes(ayet.badge));
    assert.ok(ayet.a11y.includes(ayet.meal));
  }
});

test("en dilinde İngilizce meal, sure adı ve a11y/emptyText metinleri üretilir", () => {
  const nowMs = new Date(2026, 10, 19, 14, 0, 0, 0).getTime();
  const trPayload = emirApi.buildIosEmirPayload({
    nowMs,
    lang: "tr",
    theme: "light",
    pickRandom: () => 0.1,
  });
  const enPayload = emirApi.buildIosEmirPayload({
    nowMs,
    lang: "en",
    theme: "light",
    pickRandom: () => 0.1,
  });

  assert.equal(enPayload.lang, "en");
  assert.equal(enPayload.emptyText, "Open the app to load verses");
  assert.equal(enPayload.refreshA11y, "Show another command verse");
  assert.equal(trPayload.emptyText, "Ayet için uygulamayı açın");
  assert.equal(trPayload.refreshA11y, "Başka bir emir ayeti göster");

  // Aynı slot için key aynı, fakat meal İngilizce (Pickthall) olmalı
  const firstTr = trPayload.ayets[trPayload.slots[0].i];
  const firstEn = enPayload.ayets[enPayload.slots[0].i];
  assert.equal(firstEn.key, firstTr.key);
  assert.notEqual(firstEn.meal, firstTr.meal);
  assert.match(firstEn.a11y, /Tap to open the verse in the app\.$/);
});

test("boş havuzda boş ama geçerli payload döner", () => {
  const empty = loadEmir([]);
  const nowMs = new Date(2026, 10, 19, 12, 0, 0, 0).getTime();
  const payload = empty.emirApi.buildIosEmirPayload({
    nowMs,
    lang: "tr",
    theme: null,
  });

  assert.equal(payload.v, 1);
  assert.equal(payload.lang, "tr");
  assert.equal(payload.emptyText, "Ayet için uygulamayı açın");
  assert.equal(payload.refreshA11y, "Başka bir emir ayeti göster");
  assert.deepEqual(payload.slots, []);
  assert.deepEqual(payload.extras, []);
  assert.deepEqual(payload.ayets, []);
  assert.equal(payload.writtenAtMs, nowMs);
});

test("varsayılan extras aynı yerel günde deterministik, farklı günde farklıdır", () => {
  const day1Morning = new Date(2026, 10, 19, 9, 0, 0, 0).getTime();
  const day1LaterSameSlot = new Date(2026, 10, 19, 10, 30, 0, 0).getTime();
  const day1Evening = new Date(2026, 10, 19, 21, 15, 0, 0).getTime();
  const day2Morning = new Date(2026, 10, 20, 9, 0, 0, 0).getTime();

  const p1 = emirApi.buildIosEmirPayload({ nowMs: day1Morning, lang: "tr", theme: null });
  const p1SameSlot = emirApi.buildIosEmirPayload({ nowMs: day1LaterSameSlot, lang: "tr", theme: null });
  const p1Evening = emirApi.buildIosEmirPayload({ nowMs: day1Evening, lang: "tr", theme: null });
  const p2 = emirApi.buildIosEmirPayload({ nowMs: day2Morning, lang: "tr", theme: null });

  assert.equal(p1.extras.length, 24);
  assert.deepEqual(p1.extras, p1SameSlot.extras);
  assert.deepEqual(
    p1.extras.map((i) => p1.ayets[i].key),
    p1Evening.extras.map((i) => p1Evening.ayets[i].key),
  );
  assert.notDeepEqual(
    p1.extras.map((i) => p1.ayets[i].key),
    p2.extras.map((i) => p2.ayets[i].key),
  );
});
