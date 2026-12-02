import { test } from "node:test";
import assert from "node:assert/strict";
import {
  scrubSentryBreadcrumb,
  scrubSentryEvent,
  scrubSentryTransaction,
  scrubUrlQuery,
} from "./sentryScrub.ts";

test("scrubUrlQuery strips query string and keeps path and hash", () => {
  assert.equal(
    scrubUrlQuery("https://api.aladhan.com/v1/calendar/2026/6?latitude=41.01&longitude=28.99"),
    "https://api.aladhan.com/v1/calendar/2026/6?[filtered]",
  );
  assert.equal(
    scrubUrlQuery("GET https://example.com/vakit/sehir?lat=41&lon=29#top"),
    "GET https://example.com/vakit/sehir?[filtered]#top",
  );
  assert.equal(scrubUrlQuery("https://example.com/plain"), "https://example.com/plain");
});

test("scrubSentryBreadcrumb filters http/fetch/xhr data.url and leaves other categories untouched", () => {
  for (const category of ["http", "fetch", "xhr"]) {
    const out = scrubSentryBreadcrumb({
      category,
      data: { url: "https://example.com/vakit?lat=41.01&lon=28.99", method: "GET" },
    });
    assert.deepEqual(out.data, { url: "https://example.com/vakit?[filtered]", method: "GET" });
  }
  const nav = { category: "navigation", data: { url: "https://example.com/?q=secret" } };
  assert.equal(scrubSentryBreadcrumb(nav), nav);
});

test("scrubSentryEvent scrubs event.request.url query", () => {
  const event = {
    message: "fail",
    request: { url: "https://example.com/vakit/sehir?lat=41.008&lon=28.978", method: "GET" },
  };
  assert.deepEqual(scrubSentryEvent(event), {
    message: "fail",
    request: { url: "https://example.com/vakit/sehir?[filtered]", method: "GET" },
  });
  const noReq = { message: "ok" };
  assert.equal(scrubSentryEvent(noReq), noReq);
});

test("scrubSentryTransaction scrubs span description, data['http.url'], and data.url", () => {
  const tx = {
    request: { url: "https://example.com/api?q=1" },
    spans: [
      {
        description: "GET https://api.aladhan.com/v1/calendar/2026/6?latitude=41.01&longitude=28.99",
        data: {
          "http.url": "https://api.aladhan.com/v1/calendar/2026/6?latitude=41.01&longitude=28.99",
          url: "https://api.aladhan.com/v1/calendar/2026/6?latitude=41.01&longitude=28.99",
          status: 200,
        },
      },
      { description: "ui.render", data: { route: "/namaz" } },
    ],
  };
  const out = scrubSentryTransaction(tx);
  assert.equal(out.request?.url, "https://example.com/api?[filtered]");
  assert.deepEqual(out.spans[0], {
    description: "GET https://api.aladhan.com/v1/calendar/2026/6?[filtered]",
    data: {
      "http.url": "https://api.aladhan.com/v1/calendar/2026/6?[filtered]",
      url: "https://api.aladhan.com/v1/calendar/2026/6?[filtered]",
      status: 200,
    },
  });
  assert.deepEqual(out.spans[1], { description: "ui.render", data: { route: "/namaz" } });
});
