# BrandNMotion private zero-spend studio

Owner email: itsmelocsta@gmail.com. The production app is deliberately fail-closed: before deploying this branch, configure Google Sign-In. Auth verifies Google-signed RS256 ID tokens, issuer, audience, expiration, verified Gmail address and login nonce on the server. The session is a Secure, HttpOnly, SameSite=Strict cookie lasting no longer than the ID token. No provider secret is sent to the browser.

## One-time configuration (no billable APIs needed)

1. Open https://console.cloud.google.com/auth/clients in the owner's Google account. Select or create a BrandNMotion Cloud project without enabling billing or paid APIs. Configure the Google Auth Platform branding and external audience, and add the owner's email to test users if required. Create an OAuth client of type **Web application**.
2. Add authorized JavaScript origin `https://brandnmotion-studio.vercel.app`. For the Google Identity Services popup callback used here, no redirect URI or client secret is needed. For preview testing, separately add the exact preview origin; do not wildcard it.
3. In the Vercel project `brandnmotion-studio`, set `GOOGLE_OAUTH_CLIENT_ID` to the OAuth web client ID for production (and preview only if using a configured preview origin). Keep `ENABLE_PAID_VIDEO_GENERATION=false`. No billing, Google Maps key, video provider key, or Gemini key is needed for this mode.
4. Deploy, open the production URL, sign in with the owner account, and confirm the workspace appears. Test a different account to confirm rejection. Sign out and verify the workspace is locked. This real Google account sign-in is required before claiming production readiness.

## Zero-spend guarantees and boundaries

- Every deployed video, text-generation, maps and cinematic-download API route is blocked even if external provider keys and paid flags exist. The legacy Express generation route is also blocked. The only external auth request is Google public signing-key retrieval; Google Maps website navigation is optional and user-initiated.
- The studio has local shot planning, editable direction, a downloadable JSON shot board, manually verified locations, reference-photo motion previews, local clip sequencing, original clip sound + uploaded soundtrack, crossfades, aspect conversion and native MP4/WebM downloads depending on browser capability.
- No fake model-generated media is shown. Live cinematic generation, semantic AI music/lyrics analysis, character recasting, lip sync, and automated multi-camera editing are not provided by the local algorithms. Paid integrations can be restored only in a separately approved future change (Git history retains the old adapters). Local device media stays in the browser. No guarantee can be made about a hosting account's own plan or usage charges; no paid API requests are made by this release.
- Existing production checkpoints remain downloadable; importing old provider clips requires their local files. The Android archive in project files is an earlier separate version and is not modified by this web release.

## Verification

`npm ci --prefix frontend`; `npm run build --prefix frontend`; `node --test frontend/*.test.mjs backend/*.test.mjs production/*.test.mjs`.
Start Vite, then `node tests/live-integration-browser.cjs` and `node tests/local-media-browser.cjs` (both use a mocked session only for browser QA, while owner.test.mjs verifies signed-token checks and zero outbound paid requests). No real production login or provider generation is simulated as a successful live test.

## Director workflow (offline)
- Supply an idea or short TXT script/lyrics, optional reference photo, style, identity lock, CTA and manual location. An uploaded audio file is decoded on-device for duration and relative energy only; no lyric recognition, genre inference or semantic AI service is used.
- Choose one of three contextual, rule-based creative directions. Approve the timed storyboard after editing each shot. Fifteen-second commercials use a 3/4/5/3-second structure with a closing CTA. Changing inputs or shot instructions requires reapproval; original media must be reattached after reload.
- Render the approved full storyboard or selected shot as timestamped visual planning cards with the actual edited instructions and reference photo. These are motion previews, not AI-generated scenes. A copy-ready Kling package is downloadable; external providers stay blocked.
- Add a full storyboard preview or individual rendered shots to the local editor, optionally use the analyzed source audio as soundtrack, order clips, blend and export. The final edit runtime depends on actual clip lengths and blend settings. The user must review output before using it as a commercial. No paid services were activated.
