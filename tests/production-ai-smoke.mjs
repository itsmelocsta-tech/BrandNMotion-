import { pathToFileURL } from "node:url";

const PRODUCTION_ENDPOINT = "https://brandnmotion-studio.vercel.app/api/session";

export async function runSmoke(mode, {env = process.env, fetchImpl = fetch, pause = ms => new Promise(resolve => setTimeout(resolve, ms))} = {}) {
  if (mode === "wait") {
    const { GITHUB_REPOSITORY, GITHUB_SHA, GH_TOKEN } = env;
    if (!/^[\w.-]+\/[\w.-]+$/.test(GITHUB_REPOSITORY || "") || !/^[a-f0-9]{40}$/.test(GITHUB_SHA || "") || !GH_TOKEN) {
      throw new Error("Missing GitHub deployment-status context");
    }
    const url = `https://api.github.com/repos/${GITHUB_REPOSITORY}/commits/${GITHUB_SHA}/status`;
    for (let attempt = 0; attempt < 20; attempt++) {
      const response = await fetchImpl(url, { headers: { Authorization: `Bearer ${GH_TOKEN}`, Accept: "application/vnd.github+json" }, signal: AbortSignal.timeout(10000) });
      if (response.ok) {
        const result = await response.json();
        const deployment = result.statuses?.find(status => status.context === "Vercel");
        if (deployment?.state === "success") return "Matching commit Vercel status is successful";
        if (["failure", "error"].includes(deployment?.state)) throw new Error("Matching commit Vercel deployment failed");
      }
      if (attempt < 19) await pause(10000);
    }
    throw new Error("Matching commit Vercel deployment was not confirmed");
  }

  if (mode === "safe") {
    const response = await fetchImpl(PRODUCTION_ENDPOINT, { method: "GET", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(15000) });
    if (!response.ok) throw new Error(`Production metadata returned HTTP ${response.status}`);
    const data = await response.json();
    if (data.authenticated !== false || typeof data.configured !== "boolean") {
      throw new Error("Production owner metadata was invalid");
    }
    return "Production metadata PASS; no provider generation was requested";
  }

  if (mode !== "live") throw new Error("Unknown smoke mode");
  throw new Error("Live generation blocked: zero-spend mode prohibits all provider generation.");

}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    console.log(await runSmoke(process.argv[2]));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
