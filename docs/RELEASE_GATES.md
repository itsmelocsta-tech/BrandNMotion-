# BrandNMotion release policy — owner-only, zero spend
A release is not approved merely because Vercel builds it.

Required GitHub checks on the exact candidate SHA:
- Build verification / frontend.
- Live integration regression / production-flow.
- iOS Safari-engine regression / ios-webkit.
- BrandNMotion release readiness / owner-zero-spend-release.

Enforce these check names in the main branch ruleset, require pull requests, require branches to be up to date, disallow force push/deletion, and prevent administrator bypass where supported. Do not turn on paid GitHub features; if enforcement is unavailable, leave promotion blocked. These steps are administrative; a workflow file alone is not enforcement.

Owner verification on a protected candidate:
1. Unauthorized and non-owner accounts stay locked, and signing out removes access.
2. Authorized owner signs in with Google, creates a synthetic N2 It shot plan, edits and reloads it; check export and logout.
3. Record a short spoken sentence; stop, confirm the audio can be analyzed locally and microphone stops. Deny and retry permission.
4. Read a short brief aloud with an installed local English voice. Confirm audibility, quality, stop action, and no external TTS or recognition calls.
5. On the actual Android and iPhone: install/add to home screen, open from icon, sign in, repeat steps 2–4 and export. A simulator is not physical-device evidence.
6. Verify zero paid API calls and test rejection of all protected provider endpoints. No new paid services, preview secrets or billing changes.

Web installation uses an online-only manifest; no service-worker cache or offline auth bypass. Device-local plan saving is not cloud sync. Microphone records an audio file; it does not transcribe speech. Device voice quality depends on installed OS voices.

Native release gates: authenticate owner against server, deny non-owner, independently verify existing signing identity and package/bundle ID, compile release, verify signature and package, test exact artifact on physical device. Never publish unsigned/unverified or bypass safety.

Post-deploy monitor: run scripts/monitor-release.mjs after promotion and daily via the workflow on main. On failure stop further releases, inspect Vercel/GitHub logs (no secrets), and restore the known-good release only after owner authorization. GitHub Actions email notifications should be enabled by owner. A schedule on a candidate branch is not active monitoring.
