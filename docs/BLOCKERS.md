# Blockers

Nothing blocks the code. These checks need the owner (accounts or settings the agent must not touch):

1. **Vercel main-only deploys** (spec §14.8): in Vercel, confirm Production Branch is `main`, push a
   throwaway branch, confirm no deployment, delete it (steps in README "Deploying").
2. ~~**Extension on a live game**~~: done by the owner, 2026-12-20.
3. **Chrome Web Store**: submitted for review by the owner, 2026-12-20. When it is live, add the store link to README and `extension/README.md`.
