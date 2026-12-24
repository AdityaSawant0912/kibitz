// @vitest-environment jsdom
import { expect, test, vi } from "vitest";

const trackPageview = vi.fn();
vi.mock("@usevantage/tracker", () => ({
  createTracker: () => ({ trackPageview, track: vi.fn() }),
}));

test("pageviews never include the hash (the extension puts the move list there)", async () => {
  vi.stubEnv("NEXT_PUBLIC_VANTAGE_ENDPOINT", "https://collector.test/api/event");
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  history.replaceState(null, "", "/review/1?u=Ann#pgn=1.%20e4%20e5");
  const { pageview } = await import("@/lib/analytics");
  pageview();
  await vi.waitFor(() => expect(trackPageview).toHaveBeenCalledTimes(1));
  pageview();
  expect(trackPageview).toHaveBeenCalledTimes(2);
  for (const [url] of trackPageview.mock.calls)
    expect(url).toBe(`${location.origin}/review/1?u=Ann`);
});
