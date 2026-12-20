// @vitest-environment jsdom
// Spec §9.2: while a game is in progress the content script imports nothing beyond the
// detector — the post-game module is loaded only after ≥ 2 game-over signals agree.
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { ClockWatch, isConfirmed, readSignals } from "../../extension/src/content/detector";
import { loaders, main } from "../../extension/src/content/index";
import { players, scrapePgn } from "../../extension/src/content/after-game";

const html = (name: string) => readFileSync(`tests/fixtures/dom/${name}.html`, "utf8");
const sent: unknown[] = [];

beforeEach(() => {
  vi.useFakeTimers();
  sent.length = 0;
  vi.stubGlobal("chrome", {
    runtime: { id: "test", sendMessage: (m: unknown) => (sent.push(m), Promise.resolve()) },
    storage: { sync: { get: async () => ({ mode: "auto" }) } },
  });
  history.replaceState(null, "", "/");
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  document.body.innerHTML = "";
});

function onGamePage(id = "190175188928", kind = "live") {
  // jsdom can't change origin, so give the detector a chess.com URL through location.href.
  vi.spyOn(window, "location", "get").mockReturnValue({
    href: `https://www.chess.com/game/${kind}/${id}`,
  } as Location);
}

describe("fair play", () => {
  test("in-progress game: post-game module never imported, nothing sent (clocks ticking)", async () => {
    onGamePage();
    document.body.innerHTML = html("in-progress");
    const spy = vi.spyOn(loaders, "afterGame");
    const stop = main(document);
    const clock = document.querySelector(".clock-white .clock-time-monospace")!;
    for (let s = 0; s < 30; s++) {
      clock.textContent = `1:${String(46 - (s % 40)).padStart(2, "0")}`; // ticking
      await vi.advanceTimersByTimeAsync(1000);
    }
    stop();
    expect(spy).not.toHaveBeenCalled();
    expect(sent).toEqual([]);
  });

  test("in-progress game with only one signal (result text but clocks running): still nothing", async () => {
    onGamePage();
    document.body.innerHTML = html("in-progress");
    document
      .querySelector("wc-simple-move-list")!
      .insertAdjacentHTML(
        "beforeend",
        '<div class="move-list-row result-row"><span class="game-result">1-0</span></div>',
      );
    const spy = vi.spyOn(loaders, "afterGame");
    const stop = main(document);
    const clock = document.querySelector(".clock-white .clock-time-monospace")!;
    for (let s = 0; s < 10; s++) {
      clock.textContent = `0:${String(50 - s).padStart(2, "0")}`;
      await vi.advanceTimersByTimeAsync(1000);
    }
    stop();
    expect(spy).not.toHaveBeenCalled();
  });

  test("daily game (static clock text) + one stray signal: nothing, and no network at all", async () => {
    onGamePage();
    document.body.innerHTML = html("in-progress");
    for (const c of document.querySelectorAll(".clock-time-monospace")) c.textContent = "3 days";
    document
      .querySelector("wc-simple-move-list")!
      .insertAdjacentHTML(
        "beforeend",
        '<div class="move-list-row result-row"><span class="game-result">1-0</span></div>',
      );
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const xhr = vi.fn();
    vi.stubGlobal("XMLHttpRequest", xhr);
    const spy = vi.spyOn(loaders, "afterGame");
    const stop = main(document);
    await vi.advanceTimersByTimeAsync(30_000);
    stop();
    expect(spy).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(xhr).not.toHaveBeenCalled();
    expect(sent).toEqual([]);
  });

  test("not a game page: nothing, even with a finished-looking DOM", async () => {
    vi.spyOn(window, "location", "get").mockReturnValue({
      href: "https://www.chess.com/home",
    } as Location);
    document.body.innerHTML = html("finished");
    const spy = vi.spyOn(loaders, "afterGame");
    const stop = main(document);
    await vi.advanceTimersByTimeAsync(5000);
    stop();
    expect(spy).not.toHaveBeenCalled();
  });

  test("finished game: confirmed once, message carries id, players and a PGN fallback", async () => {
    onGamePage();
    document.body.innerHTML = html("finished");
    const spy = vi.spyOn(loaders, "afterGame");
    const stop = main(document);
    await vi.advanceTimersByTimeAsync(5000);
    stop();
    vi.useRealTimers(); // the post-game modules load via real dynamic imports
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    expect(spy).toHaveBeenCalledTimes(1);
    expect(sent[0]).toMatchObject({
      type: "open-review",
      gameId: "190175188928",
      players: ["WhitePlayer", "BlackPlayer"],
    });
    expect((sent[0] as { pgn: string }).pgn).toContain("1. e4 e5 2. Qh5 Nc6 0-1");
  });
});

test("game started on /play/online (SPA): detector picks up the /game/<id> URL once paired", async () => {
  let href = "https://www.chess.com/play/online";
  vi.spyOn(window, "location", "get").mockImplementation(() => ({ href }) as Location);
  document.body.innerHTML = html("in-progress");
  const spy = vi.spyOn(loaders, "afterGame");
  const stop = main(document);
  await vi.advanceTimersByTimeAsync(3000);
  href = "https://www.chess.com/game/190175188928"; // pushState after pairing, no page load
  document.body.innerHTML = html("finished");
  await vi.advanceTimersByTimeAsync(3000);
  stop();
  vi.useRealTimers();
  await vi.waitFor(() => expect(sent).toHaveLength(1));
  expect(spy).toHaveBeenCalledTimes(1);
  expect(sent[0]).toMatchObject({ gameId: "190175188928" });
});

test("finished daily game: message uses the app's daily- id", async () => {
  onGamePage("777", "daily");
  document.body.innerHTML = html("finished");
  const stop = main(document);
  await vi.advanceTimersByTimeAsync(3000);
  stop();
  vi.useRealTimers();
  await vi.waitFor(() => expect(sent).toHaveLength(1));
  expect(sent[0]).toMatchObject({ gameId: "daily-777" });
});

describe("detector pieces", () => {
  test("clock idle only after timed clocks were seen ticking", () => {
    let t = 0;
    const w = new ClockWatch(() => t);
    document.body.innerHTML = html("in-progress");
    const clock = document.querySelector(".clock-white .clock-time-monospace")!;
    for (; t <= 10_000; t += 1000) expect(w.sample(document)).toBe(false); // static from the start
    clock.textContent = "1:45";
    expect(w.sample(document)).toBe(false); // ticked
    t += 3000;
    expect(w.sample(document)).toBe(true); // then stopped for 3 s
    const daily = new ClockWatch(() => t);
    for (const c of document.querySelectorAll(".clock-time-monospace")) c.textContent = "2 days";
    daily.sample(document);
    for (const c of document.querySelectorAll(".clock-time-monospace")) c.textContent = "1 day";
    daily.sample(document);
    t += 10_000;
    expect(daily.sample(document)).toBe(false); // not a running time
  });

  test("two signals needed", () => {
    expect(isConfirmed({ modal: true, result: null, clocksIdle: false })).toBe(false);
    expect(isConfirmed({ modal: true, result: "0-1", clocksIdle: false })).toBe(true);
    expect(isConfirmed({ modal: false, result: "½-½", clocksIdle: true })).toBe(true);
  });
  test("reads signals and scrapes from the finished fixture", () => {
    document.body.innerHTML = html("finished");
    expect(readSignals(document)).toEqual({ modal: true, result: "0-1" });
    expect(players(document)).toEqual(["WhitePlayer", "BlackPlayer"]);
    // Board flipped (viewer is Black): top clock is white → sides swap.
    document.querySelector(".clock-top")!.className = "clock-component clock-top clock-white";
    expect(players(document)).toEqual(["BlackPlayer", "WhitePlayer"]);
    // Side unknown or odd names: no guess.
    document.querySelector(".clock-top")!.className = "clock-component clock-top";
    expect(players(document)).toBeNull();
    document.querySelector(".clock-top")!.className = "clock-component clock-top clock-black";
    // The page title wins when present.
    document.title = "Chess: Ann vs Bob - 1 - Chess.com";
    expect(players(document)).toEqual(["Ann", "Bob"]);
    document.title = "";
    expect(scrapePgn(document, "0-1")).toMatch(
      /\[White "WhitePlayer"\][\s\S]*1\. e4 e5 2\. Qh5 Nc6 0-1/,
    );
  });
});
