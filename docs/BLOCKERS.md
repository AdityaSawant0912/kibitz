# Blockers

Nothing blocks the code. These checks need the owner (accounts or settings the agent must not touch):

1. **Vercel main-only deploys** (spec §14.8): in Vercel, confirm Production Branch is `main`, push a
   throwaway branch, confirm no deployment, delete it (steps in README "Deploying").
2. ~~**Extension on a live game**~~: done by the owner, 2026-12-20.
3. **Chrome Web Store** (optional): checklist in `extension/README.md`.
