import pool from "../data/emirAyetleri.json";
import type { Lang } from "../i18n";
import { localizedMeal } from "../lib/englishMeal";
import { localizedSurahName } from "../lib/surahNames";
import { vakifBosluguKoru } from "../lib/mushafText";
import { currentEmirAyet, type EmirAyet } from "./emirRotation";
import type { WidgetThemePreference } from "./widgetTheme";

export const IOS_EMIR_WIDGET_KEY = "emirWidgetV1";

const SLOT_HOURS = 4;
const SLOTS_PER_DAY = 24 / SLOT_HOURS; // 6 dilim/gün
const HORIZON_DAYS = 14;
const TOTAL_SLOTS = HORIZON_DAYS * SLOTS_PER_DAY; // 84 dilim
const EXTRA_COUNT = 24;

function localDaySeed(now: Date): number {
  return now.getFullYear() * 10000 + (now.getMonth() + 1) * 100 + now.getDate();
}

// Aynı gün içinde her payload yazımında aynı extras dizisini üretmek için deterministik PRNG.
function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type IosEmirAyetItem = {
  key: string;
  surah: number;
  ayah: number;
  badge: string;
  arabic: string | null;
  meal: string;
  a11y: string;
};

export type IosEmirSlot = {
  startMs: number;
  i: number;
};

export type IosEmirWidgetPayload = {
  v: 1;
  lang: Lang;
  theme: WidgetThemePreference;
  refreshA11y: string;
  emptyText: string;
  slots: IosEmirSlot[];
  extras: number[];
  ayets: IosEmirAyetItem[];
  writtenAtMs: number;
};

type BuildIosEmirPayloadInput = {
  nowMs: number;
  lang: Lang;
  theme: WidgetThemePreference;
  pickRandom?: () => number;
};

function formatAyet(ayet: EmirAyet, lang: Lang): IosEmirAyetItem {
  const surahName = ayet.surah_name
    ? localizedSurahName(ayet.surah_id, ayet.surah_name, lang)
    : null;
  const badge = surahName
    ? `${surahName} ${ayet.surah_id}:${ayet.ayah_number}`
    : `${ayet.surah_id}:${ayet.ayah_number}`;
  const meal = localizedMeal(
    { surah: ayet.surah_id, ayah: ayet.ayah_number },
    ayet.meal,
    lang,
  );
  const a11y = lang === "tr"
    ? `${badge}. ${meal}. Ayeti uygulamada açmak için dokun.`
    : `${badge}. ${meal}. Tap to open the verse in the app.`;

  return {
    key: ayet.verse_key,
    surah: ayet.surah_id,
    ayah: ayet.ayah_number,
    badge,
    arabic: ayet.arabic_text ? vakifBosluguKoru(ayet.arabic_text) : null,
    meal,
    a11y,
  };
}

/** iOS "Emir Ayetleri" widget'ı için 14 günlük (84 dilim) + 24 yenileme ayetli payload üretir. */
export function buildIosEmirPayload(input: BuildIosEmirPayloadInput): IosEmirWidgetPayload {
  const { nowMs, lang, theme, pickRandom } = input;
  const emptyText = lang === "tr"
    ? "Ayet için uygulamayı açın"
    : "Open the app to load verses";
  const refreshA11y = lang === "tr"
    ? "Başka bir emir ayeti göster"
    : "Show another command verse";

  const ayets: IosEmirAyetItem[] = [];
  const indexByKey = new Map<string, number>();

  const registerAyet = (ayet: EmirAyet): number => {
    const existing = indexByKey.get(ayet.verse_key);
    if (existing !== undefined) return existing;
    const idx = ayets.length;
    ayets.push(formatAyet(ayet, lang));
    indexByKey.set(ayet.verse_key, idx);
    return idx;
  };

  // Mevcut 4 saatlik yerel dilimin başlangıcından itibaren 14 gün (84 dilim).
  // Yerel saat kurucusu (year, month, day, hour) DST geçişlerinde saat kaymasını önler.
  const now = new Date(nowMs);
  const currentBlockHour = Math.floor(now.getHours() / SLOT_HOURS) * SLOT_HOURS;
  const slots: IosEmirSlot[] = [];

  for (let k = 0; k < TOTAL_SLOTS; k++) {
    const slotDate = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
      currentBlockHour + k * SLOT_HOURS,
      0,
      0,
      0,
    );
    const ayet = currentEmirAyet(slotDate);
    if (!ayet) break;
    slots.push({
      startMs: slotDate.getTime(),
      i: registerAyet(ayet),
    });
  }

  const rng = pickRandom ?? mulberry32(localDaySeed(now));
  const typedPool = pool as EmirAyet[];
  const extras: number[] = [];
  if (typedPool.length > 0) {
    for (let k = 0; k < EXTRA_COUNT; k++) {
      const raw = Math.floor(rng() * typedPool.length);
      const poolIndex = Math.min(typedPool.length - 1, Math.max(0, raw));
      extras.push(registerAyet(typedPool[poolIndex]));
    }
  }

  return {
    v: 1,
    lang,
    theme,
    refreshA11y,
    emptyText,
    slots,
    extras,
    ayets,
    writtenAtMs: nowMs,
  };
}
