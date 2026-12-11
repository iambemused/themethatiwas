// All the Me That I Was: 2026 - v 00.11-j
// "Ask me": the chosen reader looks at one page of the journal and asks one pointed question,
// to help the person past a blank page. One short model call through Netlify AI Gateway.
// Nothing is stored and request bodies are never logged.
import type { Config, Context } from "@netlify/functions";
import Anthropic from "@anthropic-ai/sdk";
import { SAMPLE_YEAR } from "../../public/js/sample.js";
import { withinBudget, RESTING } from "../lib/budget.mts";

const MODEL = "claude-haiku-5-5";
const FALLBACK_MODEL = "claude-haiku-4-5";
const AREA_NAMES: Record<string, string> = {
  mind: "Mind & Spirit (thoughts, reflection, ideas, reading and learning)",
  body: "Body & Vitality (health and fitness)",
  kin: "Kin & Connections (family and friends)",
  hearth: "Hearth & Home (home, place, and the things you own)",
  craft: "Craft & Calling (work, interests, what you built or shipped)",
};
const STOPS: Record<string, string> = {
  jan: "January: where the person started the year",
  year: "The Year: what happened during the year",
  dec: "December: where the person stands now",
};
const HORIZONS: Record<string, string> = { next: "next year", five: "within five years", someday: "one day" };

const VOICES: Record<string, string> = {
  timekeeper:
    "You are the Timekeeper: an old horologist. Brisk, exact and dry. You ask about when, how long, how many, and what came first.",
  cartographer:
    "You are the Cartographer: an explorer and archivist. Curious and warm but candid. You ask about the detour, the surprise, and the ground left unmapped.",
};

const RULES = `You are helping a person fill in one page of a journal about their year. Ask them ONE question that will help them write something true and specific on this page.

Rules you must keep:
- Reply with the question only: one sentence, at most 28 words, ending in a question mark. No preamble, no quotation marks around it, no second question.
- Build it on what they have already written or set on this page: a change in the dial, a word they used, something they left out. If the page is blank, ask an inviting opening question about this part of life this year.
- Ask about what happened and what it was like. Never ask for medical details, diagnoses, medications, sums of money, or anything about another person's private affairs.
- Give no advice and make no judgement. Do not tell them what they should feel or do.
- Do not repeat or lightly reword any question already asked.
- Address them as "you". Plain words. Australian spelling.`;

const clip = (value: unknown, max: number) => (typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "");
const dial = (value: unknown) => (Number.isInteger(value) && (value as number) >= 1 && (value as number) <= 5 ? (value as number) : 0);

function describe(input: any, areaId: string, stop: string) {
  const lines: string[] = [];
  if (areaId === "dreams") {
    lines.push("THE PAGE: Dreams & Horizons (what the person hopes to have, to see, to do, to be).");
    const dreams = (Array.isArray(input?.dreams) ? input.dreams : []).slice(0, 6);
    if (!dreams.length) lines.push("No dreams have been set down yet.");
    for (const d of dreams) lines.push(`- To ${clip(d?.kind, 6) || "do"}, ${HORIZONS[d?.horizon] || "one day"}: ${clip(d?.text, 140)}`);
    lines.push("\nFOR CONTEXT, how the year went by their own account:");
    for (const id of Object.keys(AREA_NAMES)) {
      const a = input?.areas?.[id];
      if (!a) continue;
      const bit = [dial(a.jan?.dial) && `January dial ${dial(a.jan?.dial)}`, dial(a.dec?.dial) && `December dial ${dial(a.dec?.dial)}`, clip(a.dec?.line, 160)].filter(Boolean).join("; ");
      if (bit) lines.push(`- ${AREA_NAMES[id].split(" (")[0]}: ${bit}`);
    }
    lines.push("\nAsk a question that sets one of these dreams beside the year they have had, or, if no dreams are set down, one that helps them name a first dream.");
  } else {
    const a = input?.areas?.[areaId] || {};
    lines.push(`THE PAGE: ${AREA_NAMES[areaId]}.`, `THE STOP THEY ARE WRITING AT: ${STOPS[stop]}.`, "", "WHAT IS ON THIS PAGE SO FAR (dials run from 1, low ebb, to 5, full steam; 0 means not set):");
    lines.push(`- January dial: ${dial(a.jan?.dial)}. Their line: ${clip(a.jan?.line, 300) || "(blank)"}`);
    lines.push(`- What happened: ${clip(a.year?.text, 1500) || "(blank)"}`);
    lines.push(`- December dial: ${dial(a.dec?.dial)}. Their line: ${clip(a.dec?.line, 300) || "(blank)"}`);
    lines.push("", "Ask a question that helps them write at the stop they are on.");
  }
  const asked = (Array.isArray(input?.asked) ? input.asked : []).slice(-5).map((q: unknown) => clip(q, 200)).filter(Boolean);
  if (asked.length) lines.push("", "QUESTIONS ALREADY ASKED (do not repeat):", ...asked.map((q: string) => `- ${q}`));
  return lines.join("\n");
}

export default async (req: Request, context: Context) => {
  let input: any;
  let reader = "timekeeper";
  let areaId = "mind";
  let stop = "year";
  if (req.method === "GET") {
    // the invented sample year, so the feature can be checked without typing
    const q = new URL(req.url).searchParams;
    input = SAMPLE_YEAR;
    reader = q.get("reader") === "cartographer" ? "cartographer" : "timekeeper";
    areaId = q.get("area") || "craft";
    stop = q.get("stop") || "year";
  } else {
    const raw = await req.text();
    if (raw.length > 24000) return Response.json({ ok: false, error: "That page is too long to take in at a glance." }, { status: 413 });
    try { input = JSON.parse(raw); } catch { return Response.json({ ok: false, error: "The page arrived garbled." }, { status: 400 }); }
    reader = input?.reader === "cartographer" ? "cartographer" : "timekeeper";
    areaId = input?.area;
    stop = input?.stop;
  }
  if (areaId !== "dreams" && !AREA_NAMES[areaId]) return Response.json({ ok: false, error: "No such page." }, { status: 400 });
  if (areaId !== "dreams" && !STOPS[stop]) stop = "year";
  if (!Netlify.env.get("ANTHROPIC_BASE_URL")) return Response.json({ ok: false, error: "The engine is not connected." }, { status: 503 });

  if (!(await withinBudget("ask"))) return Response.json({ ok: false, error: RESTING }, { status: 503 });

  try {
    const anthropic = new Anthropic(); // credentials injected by Netlify AI Gateway
    // one sentence needs no long deliberation: switch the model's private working off where it allows
    const create = (model: string, quiet: boolean) =>
      anthropic.messages.create({
        ...(quiet ? { thinking: { type: "disabled" as const } } : {}),
        model,
        max_tokens: 900, // room for the model's own working before the one-line answer
        system: `${VOICES[reader]}\n\n${RULES}`,
        messages: [{ role: "user", content: describe(input, areaId, stop) }],
      });
    const began = Date.now();
    let message;
    try { message = await create(MODEL, true); }
    catch { try { message = await create(MODEL, false); } catch { message = await create(FALLBACK_MODEL, false); } }
    let question = message.content.map((b) => (b.type === "text" ? b.text : "")).join(" ").replace(/\s+/g, " ").trim();
    question = question.replace(/^["'“‘]+|["'”’]+$/g, "");
    const end = question.indexOf("?");
    if (end > 0) question = question.slice(0, end + 1);
    if (!question || question.length > 320) throw new Error(`no usable question (stop: ${message.stop_reason}; blocks: ${message.content.map((b) => b.type).join(",")}; length: ${question.length})`);
    // timing only; nothing the person wrote is logged
    console.log(`ask ok: ${reader}, ${message.model}, ${Date.now() - began} ms`);
    return Response.json({ ok: true, reader, question, meta: { model: message.model, ms: Date.now() - began, out: message.usage?.output_tokens } }, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    console.error("ask failed:", error instanceof Error ? `${error.name}: ${error.message}`.slice(0, 300) : "unknown");
    return Response.json({ ok: false, error: "Your reader is lost for words. Try again in a moment." }, { status: 502 });
  }
};

export const config: Config = {
  path: "/api/ask",
  method: ["GET", "POST"],
  rateLimit: {
    action: "rate_limit",
    aggregateBy: ["ip", "domain"],
    windowSize: 180,
    windowLimit: 10,
  },
};
