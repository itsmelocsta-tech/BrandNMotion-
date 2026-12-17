# AI Studio and Gemini coding-agent workflow

## Google AI Studio and live Gemini documentation

Use [AI Studio Build](https://aistudio.google.com/apps) for isolated prototypes and the existing GitHub repository as the source of truth for releases. Pull current changes before editing, review the AI Studio GitHub diff before pushing, and resolve conflicts file by file. Never overwrite a working project with a remix.

Trusted Codex checkouts have a project-scoped documentation-only Gemini MCP configuration in `.codex/config.toml`. Confirm `geminiDocs` is listed with `codex mcp list`, then test a documentation-only search and retrieval before relying on it. No Gemini generation entitlement is conferred. If unavailable, use the [documentation index](https://aistudio.google.com/llms.txt), [coding-agent guide](https://aistudio.google.com/docs/coding-agents.md) and [setup guide](https://aistudio.google.com/docs/agent-setup-prompt.md).

Before any new Gemini integration or model change, verify the current model ID, supported capabilities, request schema, retirement schedule, SDK compatibility and [pricing](https://aistudio.google.com/docs/pricing.md). Use the existing official `@google/genai` SDK in JavaScript/TypeScript rather than installing legacy SDKs. Do not switch API surfaces merely because a new one is advertised. Retain server-only secrets, established auth, access controls, rate limits and charge approvals. Test with fixtures first. Free AI Studio prototyping is not proof of free API usage, deployed hosting, or media generation. Do not enable billing, share private projects publicly, or call paid models without approval.

### BrandNMotion / Director Pro

- Use text and reference-image understanding for treatments, commercial scripts, shot lists, continuity and prompt refinement. Test the planner with fictional briefs and fixture responses; do not confuse storyboards or local browser animations with actual provider-generated video.
- Keep Kling as primary, with Veo and Runway as approved alternatives; do not replace the existing rendering path or enable Omni, image generation, or additional media providers without checking capability availability, rights, price, and explicit owner approval.
- Use mobile and desktop preview for upload, editing and MP4 playback/export tests. Keep credentials and provider calls server-side and preserve the existing video generation release gate.
- Current source inspection: backend/package.json already uses @google/genai. backend/gemini.js selects gemini-2.0-flash-lite, which [Google's deprecation table](https://aistudio.google.com/docs/deprecations.md#gemini-2.0-deprecated-models) records as shut down June 1, 2026. Google's listed successor is gemini-3.1-flash-lite; verify its current availability and free allowance before any live use. The legacy backend/server.js /generate route does not itself enforce authentication or spending controls. Do not reactivate it by swapping model IDs alone: first enforce authenticated access and server-side spend policy, then test against a mock provider, and obtain approval for any chargeable probe. This is a release blocker, not proof that the separate deployed production handler uses the same model.
- The owner-only no-cost experience must never silently fall back to a paid model. For unavailable free quota, return a transparent blocked status or offer a non-generative local workflow.

### Production smoke checks

On a main-branch push, the production smoke workflow checks only deployment status and the planner's metadata GET endpoint (no provider generation). The live text-generation probe is separately opt-in: a maintainer must set BNM_ALLOW_LIVE_PROVIDER_SMOKE to true in repository variables and explicitly approve that individual workflow_dispatch input. With either control unset/false, no live generation POST occurs. Never enable that repository variable for a zero-spend-only workflow until entitlement or approved cost is confirmed. The unit test uses mocked network calls and does not incur credits.
