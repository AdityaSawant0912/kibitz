// Loaded only after game over is confirmed (dynamic import from index.ts). Builds the fallback
// PGN from the finished move list. Still no engine: the review itself runs in the web app.
import { q, qa } from "./selectors";

/** SAN of one move-list node: figurine piece letter + text (`<span data-figurine="R">` + "ec1"). */
function sanOf(node: Element): string {
  const text = (q(node, "plyText") ?? node).textContent?.replace(/\s+/g, "") ?? "";
  const fig = q(node, "figurine")?.getAttribute("data-figurine") ?? "";
  return /^[KQRBN]$/.test(fig) && !text.startsWith(fig) ? fig + text : text;
}

const NAME = /^[A-Za-z0-9_-]{1,32}$/;

/** [white, black], from the title first, then from the board sides (top clock tells colour). */
export function players(root: Document | ParentNode): [string, string] | null {
  const title = "title" in root ? (root as Document).title : "";
  const m = title.match(/^Chess: ([A-Za-z0-9_-]{1,32}) vs ([A-Za-z0-9_-]{1,32}) - /);
  if (m) return [m[1], m[2]];
  const top = q(root, "topName")?.textContent?.trim() ?? "";
  const bottom = q(root, "bottomName")?.textContent?.trim() ?? "";
  const clock = q(root, "topClock")?.classList;
  if (!NAME.test(top) || !NAME.test(bottom) || !clock) return null;
  if (clock.contains("clock-black")) return [bottom, top];
  if (clock.contains("clock-white")) return [top, bottom];
  return null; // side unknown: don't guess
}

export function scrapePgn(root: Document | ParentNode, result: string | null): string | null {
  const sans = qa(root, "plies").map(sanOf).filter(Boolean);
  if (!sans.length) return null;
  const [white, black] = players(root) ?? ["?", "?"];
  const res = result === "½-½" ? "1/2-1/2" : (result ?? "*");
  const moves = sans.map((s, i) => (i % 2 ? s : `${i / 2 + 1}. ${s}`)).join(" ");
  return `[White "${white}"]\n[Black "${black}"]\n[Result "${res}"]\n\n${moves} ${res}\n`;
}
