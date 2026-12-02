import type { NotificationRequestInput } from "expo-notifications";
import type { DayTimes } from "./namazNotifications";
import type { PrayerInstants } from "./prayerInstant";

export const LEGACY_PLAN_CACHE_KEY = "namazNotifPlanCacheV1";
export const PLAN_CACHE_KEY = "namazNotifPlanCacheV2";

export function shouldRefreshNotifications(enabled: boolean, coldStart: boolean, savedStamp: string | null, stamp: string): boolean {
  return enabled && (coldStart || savedStamp !== stamp);
}

// Damganın 6. parçası (index 5) şehir anahtarını taşır; repo2: ile başlıyorsa eski biçimdir.
export function extractCityKeyFromStamp(stamp: string | null): string | null {
  if (!stamp) return null;
  const parts = stamp.split("|");
  if (parts.length < 6) return null;
  const candidate = parts[5];
  if (!candidate || candidate.startsWith("repo2:")) return null;
  return candidate;
}

// Ana Sayfa yeni bir şehir çözdüğünde önceki bildirim planından farklıysa yeniden planlama gerekir.
export function shouldRescheduleForCity(savedStamp: string | null, resolvedCityKey: string): boolean {
  if (!resolvedCityKey) return false;
  const savedCityKey = extractCityKeyFromStamp(savedStamp);
  return savedCityKey !== null && savedCityKey !== resolvedCityKey;
}

// Planlama işinin başında okunan damga iş boyunca kullanılır: iş sürerken şehir/dil
// değişse bile yazılan damga başlangıçtaki kalır (eski plana yeni şehir damgası yazılmaz).
export async function resolvePlanStamp(
  startStamp: string | null,
  readStamp: () => Promise<string>,
): Promise<string> {
  return startStamp ?? readStamp();
}

type CachedPlan = { days: DayTimes[]; requests: NotificationRequestInput[] };
const prayerKeys = ["Fajr", "Sunrise", "Dhuhr", "Asr", "Maghrib", "Isha"];
const record = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const clockPart = (value: unknown, max: number): value is number =>
  typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= max;

// JSON içindeki tarihler geri canlandırılır; bozuk/eski/farklı tercihe ait plan kullanılmaz.
export function readNotificationPlan(raw: string | null, stamp: string, prayer: boolean, dailyVerse: boolean, now = new Date()): CachedPlan | null {
  return parseNotificationPlan(raw, stamp, prayer, dailyVerse, now, false);
}

function parseNotificationPlan(raw: string | null, stamp: string, prayer: boolean, dailyVerse: boolean, now: Date, legacy: boolean): CachedPlan | null {
  try {
    if (!raw) return null;
    const value: unknown = JSON.parse(raw);
    if (!record(value) || value.version !== (legacy ? 1 : 2) || value.stamp !== stamp || value.prayer !== prayer || value.dailyVerse !== dailyVerse) return null;
    if (!Array.isArray(value.days) || value.days.length < 1 || value.days.length > 7 || !Array.isArray(value.requests) || value.requests.length > 62) return null;
    const days: DayTimes[] = [];
    const dates = new Set<string>();
    for (const day of value.days) {
      if (!record(day) || typeof day.date !== "string" || !record(day.times)) return null;
      const date = new Date(day.date);
      if (!Number.isFinite(date.getTime()) || date.toISOString() !== day.date) return null;
      const ymd = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
      if (dates.has(ymd)) return null;
      dates.add(ymd);
      const times: Record<string, string> = {};
      for (const key of prayerKeys) {
        const time = day.times[key];
        if (typeof time !== "string" || !/^([01]?\d|2[0-3]):[0-5]\d$/.test(time)) return null;
        times[key] = time;
      }
      if (legacy && day.at === undefined) {
        day.at = Object.fromEntries(prayerKeys.map(key => {
          const local = new Date(date);
          const [hour, minute] = times[key].split(":").map(Number);
          local.setHours(hour, minute, 0, 0);
          return [key, local.getTime()];
        }));
      }
      if (!record(day.at)) return null;
      const parsedAt: Record<string, number> = {};
      for (const key of prayerKeys) {
        const value = day.at[key];
        if (typeof value !== "number" || !Number.isFinite(value)) return null;
        parsedAt[key] = value;
      }
      const at = parsedAt as PrayerInstants;
      let carry: Partial<PrayerInstants> | undefined;
      if (day.carry !== undefined) {
        if (!record(day.carry)) return null;
        const sourceKeys = Object.keys(day.carry);
        if (sourceKeys.length > prayerKeys.length) return null;
        const parsed: Partial<PrayerInstants> = {};
        for (const key of prayerKeys) {
          if (!(key in day.carry)) continue;
          const value = day.carry[key];
          if (typeof value !== "number" || !Number.isFinite(value)) return null;
          parsed[key as keyof PrayerInstants] = value;
        }
        // Tanınmayan anahtar (sayı uyuşmazlığı) bozuk carry sayılır.
        if (Object.keys(parsed).length !== sourceKeys.length) return null;
        carry = parsed;
      }
      const entry: DayTimes = { date, times };
      if (at !== undefined) entry.at = at;
      if (carry !== undefined) entry.carry = carry;
      days.push(entry);
    }
    if (!dates.has(stamp.split("|")[0])) return null;
    const firstDay = new Date(days[0].date);
    firstDay.setHours(0, 0, 0, 0);
    if (stamp.split("|")[0] !== `${firstDay.getFullYear()}-${String(firstDay.getMonth() + 1).padStart(2, "0")}-${String(firstDay.getDate()).padStart(2, "0")}`) return null;
    for (let i = 0; i < days.length; i++) {
      const expected = new Date(firstDay);
      expected.setDate(expected.getDate() + i);
      const actual = days[i].date;
      if (expected.toDateString() !== actual.toDateString()) return null;
    }
    const requests: NotificationRequestInput[] = [];
    const triggers = new Set<string>();
    let dailyRequests = 0;
    for (const request of value.requests) {
      if (!record(request) || !record(request.content) || !record(request.trigger)) return null;
      const { content, trigger } = request;
      if (typeof content.title !== "string" || typeof content.body !== "string" || content.sound !== true || !record(content.data)) return null;
      const route = content.data.route;
      if (typeof route !== "string" || (route !== "/namaz" && !/^\/ayah\/\d+\/\d+$/.test(route))) return null;
      if (route === "/namaz" ? !prayer : !dailyVerse) return null;
      // "gunun-ayeti" = 1.2.6 öncesi kaydedilmiş plan; geri yüklerken yeni (DEFAULT) kanala taşınır.
      if (route === "/namaz" ? trigger.channelId !== "namaz-vakitleri" : trigger.channelId !== "gunun-ayeti-v2" && trigger.channelId !== "gunun-ayeti") return null;
      const channelId = route === "/namaz" ? "namaz-vakitleri" : "gunun-ayeti-v2";
      const triggerKey = JSON.stringify([trigger.channelId, trigger.type, trigger.date, trigger.hour, trigger.minute]);
      if (triggers.has(triggerKey)) return null;
      triggers.add(triggerKey);
      if (route !== "/namaz") dailyRequests++;
      let restored: NotificationRequestInput["trigger"];
      if (trigger.type === "date" && typeof trigger.date === "string") {
        const date = new Date(trigger.date);
        if (!Number.isFinite(date.getTime()) || date.toISOString() !== trigger.date) return null;
        if (date.getTime() <= now.getTime()) continue;
        restored = { type: "date", date, channelId } as NotificationRequestInput["trigger"];
      } else if (trigger.type === "daily" && route !== "/namaz" && clockPart(trigger.hour, 23) && clockPart(trigger.minute, 59)) {
        restored = { type: "daily", hour: trigger.hour, minute: trigger.minute, channelId } as NotificationRequestInput["trigger"];
      } else return null;
      const open = content.data.open;
      const openMatch = typeof open === "string" ? /^\/ayah\/\d+\/\d+$/.exec(open) : null;
      const data = route === "/namaz" && openMatch && openMatch[0] === open ? { route, open } : { route };
      requests.push({ content: { title: content.title, body: content.body, sound: true, ...(route === "/namaz" ? { interruptionLevel: "timeSensitive" as const } : {}), data }, trigger: restored });
    }
    // Geçmiş bildirimler elenebilir; kaynak planda etkin türün kayıp olması bozulmadır.
    if (dailyVerse && dailyRequests === 0) return null;
    if (prayer) {
      const expected = days.flatMap(day => {
        const scheduled = prayerKeys.map(key => {
          return day.at![key as keyof PrayerInstants] + 2 * 60_000;
        });
        const carried = day.carry
          ? prayerKeys.flatMap(key => {
              const value = day.carry?.[key as keyof PrayerInstants];
              return value === undefined ? [] : [value + 2 * 60_000];
            })
          : [];
        return [...scheduled, ...carried];
      }).filter(time => time > now.getTime()).sort((a, b) => a - b);
      const actual = requests.filter(r => r.content.data?.route === "/namaz").map(r =>
        (r.trigger as { date: Date }).date.getTime()).sort((a, b) => a - b);
      if (JSON.stringify(expected) !== JSON.stringify(actual)) return null;
    }
    return { days, requests };
  } catch { return null; }
}

// İptal sonrası native hata olursa son başarılı planın hâlâ geçerli kısmı geri kurulur.
export function readNotificationRollback(raw: string | null, prayer: boolean, dailyVerse: boolean, now = new Date()): NotificationRequestInput[] {
  try {
    const value = JSON.parse(raw ?? "null");
    if (!record(value) || typeof value.stamp !== "string" || typeof value.prayer !== "boolean" || typeof value.dailyVerse !== "boolean") return [];
    const plan = parseNotificationPlan(raw, value.stamp, value.prayer, value.dailyVerse, now, value.version === 1);
    return plan?.requests.filter(r => r.content.data?.route === "/namaz" ? prayer : dailyVerse) ?? [];
  } catch { return []; }
}

// Aynı cityKey için eşzamanlı senkronu engeller; işlem bitince (başarı ya da hata)
// 60 sn bekler, böylece geçici ağ hatası oturum boyu kilide dönüşmez.
export function createCitySyncGate(cooldownMs = 60_000) {
  const inFlight = new Set<string>();
  const cooldownUntil = new Map<string, number>();

  return {
    tryStart(cityKey: string, nowMs = Date.now()): boolean {
      if (!cityKey || inFlight.has(cityKey)) return false;
      const until = cooldownUntil.get(cityKey);
      if (until !== undefined && nowMs < until) return false;
      inFlight.add(cityKey);
      return true;
    },
    cancel(cityKey: string): void {
      inFlight.delete(cityKey);
    },
    finish(cityKey: string, nowMs = Date.now()): void {
      inFlight.delete(cityKey);
      cooldownUntil.set(cityKey, nowMs + cooldownMs);
    },
  };
}
