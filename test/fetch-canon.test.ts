import { describe, it, expect, vi, afterEach } from "vitest";
import {
  httpFetchText,
  createCachedFetcher,
  type Fetcher,
} from "../src/fetch-canon.js";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("createCachedFetcher", () => {
  it("caches within the TTL and refetches after expiry", async () => {
    let calls = 0;
    const base: Fetcher = async (url: string) => {
      calls += 1;
      return `value-${calls}-${url}`;
    };
    let clock = 1000;
    const cached = createCachedFetcher(base, 500, () => clock);

    const a = await cached("u");
    const b = await cached("u");
    expect(a).toBe(b);
    expect(calls).toBe(1);

    clock += 600; // past TTL
    const c = await cached("u");
    expect(c).not.toBe(a);
    expect(calls).toBe(2);
  });

  it("keys the cache by URL", async () => {
    let calls = 0;
    const base: Fetcher = async () => {
      calls += 1;
      return String(calls);
    };
    const cached = createCachedFetcher(base, 10000, () => 0);
    await cached("a");
    await cached("b");
    expect(calls).toBe(2);
  });
});

describe("httpFetchText size and error handling", () => {
  it("rejects content larger than maxBytes via content-length", async () => {
    const big = "x".repeat(1000);
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(big, { headers: { "content-length": String(big.length) } }),
      ),
    );
    await expect(
      httpFetchText("https://raw.githubusercontent.com/a", {
        timeoutMs: 1000,
        maxBytes: 10,
      }),
    ).rejects.toThrow(/too large/i);
  });

  it("returns small content", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("hello canon")));
    const text = await httpFetchText("https://raw.githubusercontent.com/a", {
      timeoutMs: 1000,
      maxBytes: 1000,
    });
    expect(text).toBe("hello canon");
  });

  it("throws on a non-ok response", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("nope", { status: 404, statusText: "Not Found" })),
    );
    await expect(
      httpFetchText("https://raw.githubusercontent.com/missing", {
        timeoutMs: 1000,
        maxBytes: 1000,
      }),
    ).rejects.toThrow(/404/);
  });

  it("reports the upstream rate-limit reset without retrying or exposing its body", async () => {
    const fetch = vi.fn(async () => new Response("untrusted body must not enter the diagnostic", {
      status: 403, statusText: "Forbidden", headers: {
        "x-ratelimit-remaining": "0", "x-ratelimit-reset": "1795797480",
      },
    }));
    vi.stubGlobal("fetch", fetch);
    let message = "";
    try { await httpFetchText("https://api.github.com/repos/example/public/commits/main", {
      timeoutMs: 1000, maxBytes: 1000,
    }); } catch (error) { message = String(error); }
    expect(message).toContain("HTTP 403 Forbidden; upstream rate limit resets at 2026-11-27T16:38:00.000Z");
    expect(message).not.toContain("untrusted body");
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("does not invent a reset time from absent or malformed rate-limit headers", async () => {
    for (const reset of ["not-a-time", "999999999999999999999", ""]) {
      vi.stubGlobal("fetch", vi.fn(async () => new Response("nope", { status: 429,
        headers: { "x-ratelimit-remaining": "0", "x-ratelimit-reset": reset },
      })));
      await expect(httpFetchText("https://api.github.com/repos/example/public/commits/main", {
        timeoutMs: 1000, maxBytes: 1000,
      })).rejects.toThrow(/^Failed to fetch .*: HTTP 429 $/);
    }
  });
});
