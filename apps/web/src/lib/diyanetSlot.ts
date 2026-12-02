type SlotRedis = {
  set(key: string, value: string, options: { nx: true; ex: number }): Promise<unknown>;
  del(key: string): Promise<unknown>;
  incr?(key: string): Promise<number>;
  expire?(key: string, seconds: number): Promise<unknown>;
};

const DAILY_LIMIT = 80;
const DAILY_TTL_SECONDS = 26 * 3600;

export async function acquireDiyanetSlot(
  redis: SlotRedis | null,
  limiter: { limit(key: string): Promise<{ success: boolean; reason?: string }> } | null,
  cityId: number,
  startYmd: string,
  opts?: { todayYmd?: string; dailyLimit?: number },
): Promise<boolean | (() => Promise<void>)> {
  if (!redis || !limiter) return true; // Local development without Redis.

  const lockKey = `diyanet:lock:${cityId}:${startYmd}`;
  try {
    const locked = await redis.set(lockKey, "1", { nx: true, ex: 15 });
    if (!locked) return false;

    const result = await limiter.limit("global");
    if (!result.success || result.reason === "timeout") {
      await redis.del(lockKey).catch(() => undefined);
      return false;
    }

    // Şehir başına günlük tavan; Redis sayacı yoksa veya hata verirse fail-open.
    if (typeof redis.incr === "function") {
      const todayYmd = opts?.todayYmd ?? new Date().toISOString().slice(0, 10);
      const dailyKey = `diyanet:daily:${cityId}:${todayYmd}`;
      const limit = opts?.dailyLimit ?? DAILY_LIMIT;
      try {
        const count = await redis.incr(dailyKey);
        if (count === 1 && typeof redis.expire === "function") {
          await redis.expire(dailyKey, DAILY_TTL_SECONDS).catch(() => undefined);
        }
        if (count > limit) {
          await redis.del(lockKey).catch(() => undefined);
          return false;
        }
      } catch {
        // Günlük sayaç hatasında mevcut davranış korunur (fail-open).
      }
    }

    return async () => {
      await redis.del(lockKey).catch(() => undefined);
    };
  } catch {
    // An unverified shared budget must never authorize an upstream call.
    // Any acquired lock expires after 15 seconds.
    return false;
  }
}
