// Small shadow-DOM toast after game over. Own styles; never touches chess.com's board or controls.
export function showToast(opts: { label: string; action: string; onAction: () => void }) {
  const host = document.createElement("div");
  host.setAttribute("data-kibitz-toast", "");
  const root = host.attachShadow({ mode: "closed" });
  root.innerHTML = `
    <style>
      .t{position:fixed;right:16px;bottom:16px;z-index:2147483647;display:flex;gap:12px;align-items:center;
        padding:12px 14px;border-radius:12px;background:#11151f;color:#e8ecf4;border:1px solid #2a3142;
        font:14px/1.3 system-ui,sans-serif;box-shadow:0 8px 24px rgb(0 0 0/.35)}
      button{font:inherit;border-radius:8px;border:0;cursor:pointer;padding:6px 12px}
      .go{background:#c2f54a;color:#0a0e15;font-weight:600}
      .x{background:transparent;color:#a3adc2;padding:6px 8px}
      button:focus-visible{outline:2px solid #c2f54a;outline-offset:2px}
    </style>
    <div class="t" role="status"><span></span><button class="go"></button><button class="x" aria-label="Dismiss">✕</button></div>`;
  root.querySelector("span")!.textContent = opts.label;
  const go = root.querySelector<HTMLButtonElement>(".go")!;
  go.textContent = opts.action;
  const close = () => {
    clearTimeout(timer);
    host.remove();
  };
  go.onclick = () => {
    opts.onAction();
    close();
  };
  root.querySelector<HTMLButtonElement>(".x")!.onclick = close;
  const timer = setTimeout(close, 30_000);
  document.documentElement.append(host);
  return close;
}
