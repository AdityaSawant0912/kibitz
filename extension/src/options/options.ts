import { DEFAULT_PREFS, loadPrefs, validAppUrl } from "../prefs";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const form = $<HTMLFormElement>("f");
const status = $<HTMLParagraphElement>("status");

async function fill() {
  const p = await loadPrefs();
  $<HTMLInputElement>("username").value = p.username;
  $<HTMLInputElement>("appUrl").value = p.appUrl;
  form
    .querySelectorAll<HTMLInputElement>('input[name="mode"]')
    .forEach((r) => (r.checked = r.value === p.mode));
}

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const appUrl = validAppUrl($<HTMLInputElement>("appUrl").value.trim());
  if (!appUrl) {
    status.textContent = "App address must be https:// (or http://localhost).";
    return;
  }
  const username = $<HTMLInputElement>("username").value.trim();
  if (username && !/^[A-Za-z0-9_-]{1,32}$/.test(username)) {
    status.textContent = "Usernames use letters, numbers, _ and - only.";
    return;
  }
  const mode =
    form.querySelector<HTMLInputElement>('input[name="mode"]:checked')?.value === "auto"
      ? "auto"
      : "toast";
  await chrome.storage.sync.set({ username, mode, appUrl });
  status.textContent = "Saved.";
});

$<HTMLButtonElement>("clear").addEventListener("click", async () => {
  await chrome.storage.sync.clear();
  await fill();
  status.textContent = `Cleared. App address reset to ${DEFAULT_PREFS.appUrl}.`;
});

void fill();
