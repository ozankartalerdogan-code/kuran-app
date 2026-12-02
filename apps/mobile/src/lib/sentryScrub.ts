/**
 * Sentry telemetrisinden URL query string'lerini (ör. koordinat/arama sorguları)
 * temizleyen saf yardımcılar.
 */

const HTTP_BREADCRUMB_CATEGORIES = new Set(["http", "fetch", "xhr"]);

/** URL veya "METHOD https://..." metnindeki query string'i ?[filtered] ile değiştirir. */
export function scrubUrlQuery(url: string): string {
  return url.replace(/\?[^#\s]*/g, (match) => (match.length > 1 ? "?[filtered]" : match));
}

type BreadcrumbLike = {
  category?: unknown;
  data?: Record<string, unknown>;
};

/** http/fetch/xhr breadcrumb'larında data.url içindeki query string'i temizler. */
export function scrubSentryBreadcrumb<T extends BreadcrumbLike>(breadcrumb: T): T {
  if (
    !breadcrumb ||
    typeof breadcrumb !== "object" ||
    typeof breadcrumb.category !== "string" ||
    !HTTP_BREADCRUMB_CATEGORIES.has(breadcrumb.category) ||
    !breadcrumb.data ||
    typeof breadcrumb.data.url !== "string"
  ) {
    return breadcrumb;
  }
  const scrubbed = scrubUrlQuery(breadcrumb.data.url);
  if (scrubbed === breadcrumb.data.url) return breadcrumb;
  return {
    ...breadcrumb,
    data: { ...breadcrumb.data, url: scrubbed },
  };
}

type EventLike = {
  request?: { url?: unknown };
};

/** Hata event'inde event.request.url içindeki query string'i temizler. */
export function scrubSentryEvent<T extends EventLike>(event: T): T {
  if (!event || typeof event !== "object" || !event.request || typeof event.request.url !== "string") {
    return event;
  }
  const scrubbed = scrubUrlQuery(event.request.url);
  if (scrubbed === event.request.url) return event;
  return {
    ...event,
    request: { ...event.request, url: scrubbed },
  };
}

type SpanLike = {
  description?: unknown;
  data?: Record<string, unknown>;
};

type TransactionLike = EventLike & {
  spans?: SpanLike[];
};

function scrubSpan<T extends SpanLike>(span: T): T {
  if (!span || typeof span !== "object") return span;
  const nextDesc = typeof span.description === "string" ? scrubUrlQuery(span.description) : span.description;
  const hasData = span.data && typeof span.data === "object";
  const httpUrl = hasData && typeof span.data!["http.url"] === "string"
    ? scrubUrlQuery(span.data!["http.url"])
    : undefined;
  const dataUrl = hasData && typeof span.data!.url === "string"
    ? scrubUrlQuery(span.data!.url)
    : undefined;

  const descChanged = nextDesc !== span.description;
  const httpUrlChanged = httpUrl !== undefined && httpUrl !== span.data!["http.url"];
  const dataUrlChanged = dataUrl !== undefined && dataUrl !== span.data!.url;
  if (!descChanged && !httpUrlChanged && !dataUrlChanged) return span;

  return {
    ...span,
    ...(descChanged ? { description: nextDesc } : {}),
    ...(httpUrlChanged || dataUrlChanged
      ? {
          data: {
            ...span.data,
            ...(httpUrlChanged ? { "http.url": httpUrl } : {}),
            ...(dataUrlChanged ? { url: dataUrl } : {}),
          },
        }
      : {}),
  };
}

/** Transaction event'lerinde request.url ile span description/url alanlarındaki query'yi temizler. */
export function scrubSentryTransaction<T extends TransactionLike>(event: T): T {
  const base = scrubSentryEvent(event);
  if (!base || typeof base !== "object" || !Array.isArray(base.spans)) {
    return base;
  }
  return {
    ...base,
    spans: base.spans.map(scrubSpan),
  };
}
