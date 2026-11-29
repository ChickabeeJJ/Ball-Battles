# Automated Shorts: YouTube + TikTok

`.github/workflows/shorts.yml` posts a new Ball Battles fight 3 times a day (13:07, 19:07 and 00:37 UTC).
Each run:

1. **Picks a matchup** (`tools/shorts/pick.cjs`). It rotates between duels (45%), "can the underdog win?"
   Common vs Legendary fights (15%), 4-way free-for-alls (15%), 2v2 (10%), 3v3 (8%) and Kami boss fights (7%),
   on a random map. It runs the real sim headless to find a seed that ends in 12–38s, and keeps the
   closest finish. The choice is deterministic per slot, so re-running a failed job makes the same video.
2. **Records it** (`tools/shorts/record.mjs`): 1080×1920, 30fps, frame-stepped so nothing drops. It shows a
   hook title and the names, the game's own arena, live HP bars, a READY?/FIGHT! intro and a WINNER card.
   The audio is the game's own synthesized hit/parry/K.O. sounds captured frame-exact, mixed with the
   Arcade Groove music and normalised to −14 LUFS. Important text stays out of the top ~180px and bottom
   ~300px that the apps cover.
3. **Posts it** (`tools/shorts/publish.mjs`) with a title, description, hashtags and a "comment your pick" prompt.

Every run also keeps the MP4 as a workflow artifact for 14 days.

## The one thing to know first: API audits

YouTube and TikTok both keep everything posted from a **new, unaudited developer app private**
(YouTube: "locked as private"; TikTok: `SELF_ONLY`, and the account itself must be private).
So there are two routes, chosen automatically from the secrets you add:

| | Route A: Upload-Post (recommended to start) | Route B: your own API apps |
|---|---|---|
| Public posts | Immediately | Only after each platform audits your app (days to weeks) |
| Cost | Free plan is 10 uploads/month; 3/day needs a paid plan (from ~$16–24/mo) | Free |
| Setup | ~10 minutes | ~1 hour, plus the audit applications |

You can mix them. For example, YouTube can go direct once it's audited while TikTok stays on Upload-Post.
A platform goes **direct** when its refresh-token secret exists, otherwise through **Upload-Post** when
`UPLOADPOST_API_KEY` exists, otherwise it is skipped.

Add secrets under **Settings → Secrets and variables → Actions**.

## Route A: Upload-Post

1. Sign up at upload-post.com and create a profile (e.g. `ballbattles`).
2. In that profile, connect your YouTube channel and TikTok account.
3. Copy your API key.
4. Add these secrets:
   - `UPLOADPOST_API_KEY`
   - `UPLOADPOST_USER`: the profile name from step 1.

## Route B: direct APIs

### YouTube
1. In Google Cloud Console, create a project and enable **YouTube Data API v3**.
2. Set up the **OAuth consent screen** (External) and press **Publish app**. If it stays in "Testing",
   refresh tokens expire after 7 days.
3. Create credentials of type **OAuth client ID → Web application**, with redirect URI
   `https://developers.google.com/oauthplayground`.
4. Get a refresh token:
   1. Open the OAuth Playground and click ⚙. Tick **Use your own OAuth credentials** and paste the client ID and secret.
   2. Authorize scope `https://www.googleapis.com/auth/youtube.upload` while signed in as the channel.
   3. Click **Exchange authorization code for tokens**.
5. Add these secrets: `YT_CLIENT_ID`, `YT_CLIENT_SECRET`, `YT_REFRESH_TOKEN`.
6. To make uploads public, apply for the audit with the *YouTube API Services – Audit and Quota Extension Form*.

### TikTok
1. At developers.tiktok.com, create an app and add **Login Kit** and **Content Posting API** with
   **Direct Post** enabled.
2. Add the scopes `user.info.basic` and `video.publish`, and a redirect URI you control (e.g. your game's site).
3. While signed in as the channel account, open:
   `https://www.tiktok.com/v2/auth/authorize/?client_key=KEY&scope=user.info.basic,video.publish&response_type=code&redirect_uri=URI&state=x`
   and copy the `code` from the URL you land on.
4. Exchange the code for tokens:
   ```bash
   curl -s https://open.tiktokapis.com/v2/oauth/token/ -d client_key=KEY -d client_secret=SECRET \
     -d grant_type=authorization_code -d redirect_uri=URI --data-urlencode code=CODE
   ```
5. Add these secrets: `TIKTOK_CLIENT_KEY`, `TIKTOK_CLIENT_SECRET`, `TIKTOK_REFRESH_TOKEN`. The refresh token lasts 365 days.
6. Optional: add `SECRETS_PAT`, a fine-grained token with *Secrets: read/write* on this repo. Then if TikTok
   rotates the refresh token, the workflow saves the new one.
7. Submit the app for audit to post publicly. Until then the TikTok account must be set to private.

## Optional repository variables

These go under **Settings → Secrets and variables → Actions → Variables**.

- `GAME_URL`: adds a "Play it free: …" link to YouTube descriptions.
- `YT_PRIVACY`: `public` (default), `unlisted` or `private`.
- `TIKTOK_PRIVACY`: `PUBLIC_TO_EVERYONE` (default), `FOLLOWER_OF_CREATOR` or `SELF_ONLY`.

## Testing and running

- **Actions → Shorts → Run workflow.** It renders a dry run by default; download the MP4 from the run's artifacts.
- Untick *dry run* to post for real.
- Locally: `npm i --no-save playwright && npx playwright install chromium`, then
  `DRY_RUN=1 node tools/shorts/run.mjs` (needs ffmpeg). The video lands in `shorts-out/`.
- To make 2 videos a day instead of 3, delete one `cron:` line in the workflow.

The schedule runs only from the repository's **default branch**.

## Current setup (Nov 2026)

- **Posting:** every 6 hours (UTC 01:07, 07:07, 13:07, 19:07) to YouTube through Zernio (`ZERNIO_API_KEY` secret). TikTok is off for ball fights.
- **Matchups:** 1v1 on Classic only. Balls join in the order of the in-game Weapon menu (sorted by rarity): the first 8 start, and each time 35% of all pairs in the pool have been posted, the next 2 join. When every ball is in and every pair has been posted, a new cycle starts.
- **Progress** is saved in `state.json` on the `shorts-state` branch. Delete that branch to start over from the first 8.
- **Long fights** (most Common-vs-Common fights run 40–100s) play at 1.5x, 2x or 3x, labelled on screen, so every Short is about 30–40s.
- **Narrator:** Piper `en_US-ryan-high`, pitched down slightly: "A versus B. Who wins?"
