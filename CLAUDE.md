# Music YouTube — Claude development notes

The live frontend is in `music/` in this repository and is served by GitHub Pages at https://checkfile2568-ops.github.io/rta-tuning/music/. The search/account backend is the separate ChatGPT Site `pop-music-search-gateway` at https://pop-music-search-gateway.chaninposri.chatgpt.site. Its source and D1 database are **not** in this GitHub repository. Ask for the current backend source archive before reviewing or editing server behavior; a GitHub frontend change does not deploy the backend.

## Scope and safety

- Read current `main` before editing. Work on a branch and propose a PR for review.
- Keep existing songs, Playlists, PIN credentials, account isolation, D1 records and device entitlements intact. Do not run a data reset or migration without an explicit request.
- Do not modify `music/car.html` or other YouTube Car files unless the task explicitly includes them.
- Never put real PINs, bearer tokens, device tokens, `ACCOUNT_PEPPER`, `RESERVED_OWNER_PIN`, YouTube API keys, D1 exports or production credentials in code, chat, logs or PRs.
- Preserve the YouTube IFrame playback path, volume, continuous playback, Shuffle/Repeat, responsive mobile/tablet layouts and existing API response formats.
- Backend changes must be tested with fixtures, synced into the current Site source and deployed through the Site's publishing workflow. Report simulated tests separately from real-device checks.
