# Blockers

Nothing blocks the code. These checks need the owner (accounts or settings the agent must not touch):

1. **Vercel main-only deploys** (spec §14.8): in Vercel, confirm Production Branch is `main`, push a
   throwaway branch, confirm no deployment, delete it (steps in README "Deploying").
2. **Extension on a live game** (spec §14.7): load `extension/dist` unpacked, play a game with
   DevTools → Network open on the game tab, confirm no prompt and no extension requests until the
   game ends, then the review opens (steps in `extension/README.md`).
3. **Chrome Web Store** (optional): checklist in `extension/README.md`.
