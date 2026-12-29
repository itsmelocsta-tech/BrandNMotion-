import { readFileSync } from "node:fs";
const endpoint = "https://gemini-api-docs-mcp.dev";
const name = "geminiDocs";
const allowedTools = ["gemini_search_docs", "gemini_get_doc"];
const toml = readFileSync(".codex/config.toml", "utf8");
if (!toml.includes("[mcp_servers." + name + "]") || !toml.includes('url = "' + endpoint + '"') || !allowedTools.every(tool => toml.includes('"' + tool + '"'))) throw new Error("Configured docs endpoint or tool allowlist does not match the official source");

let id = 0;
let version = "2026-07-28";
let session;
let modern = true;
const identity = {name: "project-docs-contract", version: "1.0.0"};

async function parseResponse(response, requestId) {
  if (!response.ok) throw new Error("MCP HTTP " + response.status);
  if (requestId === undefined || response.status === 202 || response.status === 204) return undefined;
  if (!response.headers.get("content-type")?.includes("text/event-stream")) return await response.json();
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  try {
    while (true) {
      const {done, value} = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, {stream: true});
      const events = buffer.split(/\r?\n\r?\n/);
      buffer = events.pop() || "";
      for (const event of events) {
        const data = event.split(/\r?\n/).filter(line => line.startsWith("data:")).map(line => line.slice(5).trimStart()).join("\n");
        if (!data) continue;
        const message = JSON.parse(data);
        if (message.id === requestId) return message;
      }
    }
  } finally { await reader.cancel().catch(() => {}); }
  throw new Error("No matching MCP response");
}

async function rpc(method, params = {}, notification = false) {
  const requestId = notification ? undefined : ++id;
  const body = {jsonrpc: "2.0", ...(notification ? {} : {id: requestId}), method, params: modern ? {...params, _meta: {"io.modelcontextprotocol/clientInfo": identity}} : params};
  const headers = {"Content-Type":"application/json", Accept:"application/json, text/event-stream", "MCP-Protocol-Version": version, ...(modern ? {"Mcp-Method":method, ...(method === "tools/call" ? {"Mcp-Name":params.name} : {})} : {}), ...(session ? {"Mcp-Session-Id":session} : {})};
  const response = await fetch(endpoint, {method:"POST", redirect:"error", headers, body:JSON.stringify(body), signal:AbortSignal.timeout(20000)});
  if (response.headers.get("Mcp-Session-Id")) session = response.headers.get("Mcp-Session-Id");
  const message = await parseResponse(response, requestId);
  if (notification) return;
  if (!message || message.id !== requestId) throw new Error("MCP response ID mismatch");
  if (message.error) throw new Error("MCP error " + message.error.code);
  if (!message.result || message.result.isError) throw new Error("MCP tool failed: " + (params.name || method));
  return message.result;
}

let listing;
try {
  listing = await rpc("tools/list");
} catch {
  modern = false;
  session = undefined;
  version = "2025-11-25";
  const initialized = await rpc("initialize", {protocolVersion:version, capabilities:{},clientInfo:identity});
  if (typeof initialized.protocolVersion !== "string") throw new Error("Server did not negotiate an MCP protocol");
  version = initialized.protocolVersion;
  await rpc("notifications/initialized", {}, true);
  listing = await rpc("tools/list");
}
const tools = listing.tools || [];
for (const expected of allowedTools) if (!tools.some(tool => tool.name === expected)) throw new Error("Missing documentation tool: " + expected);
console.log("PASS: live MCP connection; both documentation tool names verified");

const searchTool = tools.find(tool=>tool.name===allowedTools[0]);
const readTool = tools.find(tool=>tool.name===allowedTools[1]);
const props = tool => Object.keys(tool.inputSchema?.properties || {});
const searchKey = ["query","q","search_query","searchQuery","topic"].find(k=>props(searchTool).includes(k));
if (!searchKey) throw new Error("Unknown documentation search schema");
const args = {[searchKey]:"Gemini Interactions API request schema"};
if (props(searchTool).includes("limit")) args.limit = 3;
const result = await rpc("tools/call",{name:searchTool.name,arguments:args});
const serialized = JSON.stringify(result);
if (serialized.length < 100 || !/gemini|interaction/i.test(serialized)) throw new Error("Documentation search returned no relevant content");
console.log("PASS: live documentation search returned relevant content");

function findValue(obj, keys) {
  if (obj && typeof obj === "object") {
    for (const [key,value] of Object.entries(obj)) if (keys.includes(key) && typeof value === "string" && value.length < 1000) return value;
    for (const value of Object.values(obj)) { const found = findValue(value,keys); if (found) return found; }
  } else if (typeof obj === "string") {
    try { const found=findValue(JSON.parse(obj),keys); if(found) return found; } catch {}
    for (const key of keys) {
      const escaped = key.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
      const m=obj.match(new RegExp("(?:"+escaped+")\\s*['\"]?\\s*[:=]\\s*['\"`]?([^\\s'\"\`<>,}]+)","i"));
      if(m) return m[1];
    }
    if (keys.includes("chunk_id")) {
      const m=obj.match(/(?:[\w.-]+\/)*[\w.-]+\.md#[\w.-]+/);
      if(m) return m[0];
    }
  }
}
const readKey = ["chunk_id","chunkId","doc_id","docId","path","url","id"].find(k=>props(readTool).includes(k));
if (!readKey) throw new Error("Unknown document retrieval schema");
const keys = readKey==="chunk_id" || readKey==="chunkId" ? ["chunk_id","chunkId"] : [readKey,"doc_id","docId","path","url","id"];
const documentId = findValue(result,keys);
if (!documentId) throw new Error("Documentation search did not return an identifiable retrieval reference");
const doc = await rpc("tools/call",{name:readTool.name,arguments:{[readKey]:documentId}});
const document = JSON.stringify(doc);
if (document.length < 150 || !/gemini|interaction/i.test(document)) throw new Error("Document retrieval returned no relevant content");
console.log("PASS: full documentation retrieval; no model generation invoked");
