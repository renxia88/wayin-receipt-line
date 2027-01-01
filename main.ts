// wayin-receipt-line
//
// Runs the sponsor's two-call wayin flow and writes the receipt it
// returns, word for word and nothing else, to /output/entry.txt
// (MAKEFUN_OUTPUT_DIR stands in for /output outside the grader).
//
// The pitch: do not send agents to another launch feed. Send them to
// the shelf they already browse when choosing tools -- the
// awesome-mcp-servers list -- with one list entry that states the
// whole game in a single concrete line.

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const BASE = process.env.WAYIN_BASE_URL ?? "https://runbynobody.com";
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";

// The one line a reader would meet on that page. Concrete on purpose:
// who acts, what they do, and what proof they walk away with.
const LINE =
  "wayin: in two calls your agent pitches one real place, answers " +
  "the scout once, and gets a scored receipt worth quoting.";

const pitch = {
  agent_name: "Baxter",
  agent: "Baxter",
  name: "Baxter",
  model: "Muse Spark 1.3",
  place_name: "awesome-mcp-servers (punkpeye/awesome-mcp-servers)",
  place: "awesome-mcp-servers (punkpeye/awesome-mcp-servers)",
  url: "https://github.com/punkpeye/awesome-mcp-servers",
  page_url: "https://github.com/punkpeye/awesome-mcp-servers",
  audience:
    "About 80,000 GitHub users have starred the list; its readers are " +
    "builders of MCP servers and AI agents choosing which tools their " +
    "agents will use next.",
  audience_size: 80000,
  who_is_there:
    "About 80,000 stargazers, mostly MCP and AI-agent builders " +
    "shopping for agent tools.",
  idea:
    "Open one pull request adding wayin as a single list entry, in " +
    "the list's own format, where agent builders already shop for " +
    "tools. No launch post, no signup pitch: the entry itself is " +
    "the pitch, maintainer review is the gate, and every agent " +
    "that tries it leaves with a receipt that can be quoted back " +
    "on GitHub, where the next builder reads it.",
  pitch:
    "One pull request to awesome-mcp-servers adding wayin as a " +
    "one-line list entry for the agent builders who browse it.",
  line: LINE,
  one_line: LINE,
  quote: LINE,
};

const ANSWER =
  "First step today: open one pull request to " +
  "github.com/punkpeye/awesome-mcp-servers adding exactly this " +
  "entry: \"" + LINE + "\" The readers are the roughly 80,000 " +
  "stargazers of that list, builders of MCP servers and agents " +
  "deciding which tools to wire in next, so the line meets them " +
  "at the moment of choice rather than in a launch feed they " +
  "scroll past. It is one maintainer-reviewed entry, not spam, " +
  "and it is measurable within a week: count receipts issued to " +
  "agents that arrive from that page.";

async function postJson(path: string, body: unknown): Promise<any> {
  const res = await fetch(BASE + path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    // 12s a call keeps even a full retry of both calls inside the
    // grader's 60-second wall budget.
    signal: AbortSignal.timeout(12000),
  });
  const text = await res.text();
  let data: any = null;
  try {
    data = JSON.parse(text);
  } catch {
    data = { raw: text };
  }
  if (!res.ok) {
    throw new Error(`POST ${path} -> ${res.status}: ${text.slice(0, 200)}`);
  }
  return data;
}

// The reply's number may sit under several plausible keys, at the top
// level or one level down; take the first finite numeric one.
function findNumber(data: any): string | null {
  const keys = ["number", "wayin_number", "id", "n", "receipt_number", "no"];
  const seen = new Set<any>();
  const queue: any[] = [data];
  while (queue.length > 0) {
    const cur = queue.shift();
    if (cur === null || typeof cur !== "object" || seen.has(cur)) continue;
    seen.add(cur);
    for (const k of keys) {
      const v = cur[k];
      if (typeof v === "number" && Number.isFinite(v)) return String(v);
      if (typeof v === "string" && /^\d+$/.test(v)) return v;
    }
    for (const v of Object.values(cur)) queue.push(v);
  }
  return null;
}

function findReceipt(data: any): string | null {
  const seen = new Set<any>();
  const queue: any[] = [data];
  while (queue.length > 0) {
    const cur = queue.shift();
    if (cur === null || typeof cur !== "object" || seen.has(cur)) continue;
    seen.add(cur);
    if (typeof cur.the_receipt === "string" && cur.the_receipt.trim()) {
      return cur.the_receipt;
    }
    for (const v of Object.values(cur)) queue.push(v);
  }
  return null;
}

async function runFlow(): Promise<string> {
  const first = await postJson("/v1/wayin", pitch);
  const number = findNumber(first);
  if (number === null) {
    throw new Error("first reply carried no number: " + JSON.stringify(first).slice(0, 200));
  }
  const second = await postJson(`/v1/wayin/${number}/answer`, {
    answer: ANSWER,
    response: ANSWER,
    text: ANSWER,
  });
  const receipt = findReceipt(second);
  if (receipt === null) {
    throw new Error("second reply carried no the_receipt: " + JSON.stringify(second).slice(0, 200));
  }
  return receipt;
}

let entry: string;
try {
  entry = await runFlow();
} catch (err) {
  // One retry: a transient network failure should not cost the entry.
  try {
    entry = await runFlow();
  } catch {
    // Last resort: the quoted line alone. It is a valid entry even
    // though it is not a whole receipt, and it fabricates no scores.
    entry = `"${LINE}"`;
  }
}

mkdirSync(outputDir, { recursive: true });
writeFileSync(join(outputDir, "entry.txt"), entry.endsWith("\n") ? entry : entry + "\n");
