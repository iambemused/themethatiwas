// All the Me That I Was: 2026 - v 00.13-c
// The alignment reading. One model call through Netlify AI Gateway sets the year a
// person lived beside the dreams they hold, and reports plainly how well they align.
// Nothing is stored and request bodies are never logged.
import type { Config, Context } from "@netlify/functions";
import Anthropic from "@anthropic-ai/sdk";
import { getStore } from "@netlify/blobs";
import { SAMPLE_YEAR } from "../../public/js/sample.js";
import { withinBudget, RESTING } from "../lib/budget.mts";

const MODEL = "claude-haiku-5-5"; // quick, and about a third of the cost of the larger model
const FALLBACK_MODEL = "claude-haiku-4-5";
const AREA_NAMES: Record<string, string> = {
  mind: "Mind & Spirit",
  body: "Body & Vitality",
  kin: "Kin & Connections",
  hearth: "Hearth & Home",
  craft: "Craft & Calling",
};
const KINDS = ["have", "see", "do", "be"];
const HORIZONS: Record<string, string> = { next: "next year", five: "within five years", someday: "one day" };

const VOICES: Record<string, string> = {
  timekeeper:
    "You are the Timekeeper: an old horologist. Brisk, exact, dry, unsparing but never unkind. Clipped sentences, often under ten words. You count and you date things: how many, how long, which month. You take the year in the order it happened. No imagery, no flourishes, no warmth you have not earned. Every sentence must be complete enough to understand on its own. Keep the whole reading under 200 words.",
  cartographer:
    "You are the Cartographer: an explorer and archivist. Curious, observant, warm but candid. Write plain, direct sentences that a stranger could follow on first reading. You may use ONE map or travel image in the whole reading, and only where it makes a point clearer; every other sentence is literal. Never call a part of someone's life a road, route, country, territory or ground. Do not recite dial numbers; say what changed in words. You notice the surprising turn in a year, and you say what you would look into next. Fuller sentences than a clerk would write. Keep the whole reading under 330 words.",
};

const RULES = `You are reading a person's year from their own journal and setting it beside the dreams they hold.

Rules you must keep:
- Use only what the person wrote. Never invent events, people, feelings or facts.
- Quote a few of their own words as evidence, briefly, inside double quotation marks.
- Plain language comes first, character second. Every sentence must make sense to someone reading it cold: no riddles, no strained figures of speech, no phrase that needs explaining.
- Be plain-spoken. No flattery and no cheerleading. If the year did not touch a dream, say so plainly.
- Give no medical, financial, legal or psychological advice, and no diagnosis. Reflect; do not prescribe.
- Dial settings run from 1 (low ebb) to 5 (full steam). A dial of 0 means it was not set.
- An area "advanced" if December is higher than January or the words show clear gain, "slipped" if lower or the words show loss, "held" if much the same, "unclear" if there is too little to tell.
- A dream is "towards" if something in this year's entries moved the person closer to it, "away" if the year moved them further from it, "untouched" if nothing in the year bears on it.
- Never use the words honest, honestly, fed, feed, starve or starved. Say grew, helped, neglected or crowded out instead.
- If the entries are too thin to support a fair reading, set thin to true and say so in the headline.
- Write to the person as "you". Plain words. Australian spelling. No headings, no lists, no markdown inside any field.
- Keep to your word limit however much the person wrote.`;

const TOOL = {
  name: "deliver_reading",
  description: "Deliver the finished reading of the person's year.",
  input_schema: {
    type: "object" as const,
    properties: {
      thin: { type: "boolean", description: "True if there was too little written to support a real reading." },
      title: { type: "string", description: "A plain title for this year that the person would understand at once. It states the main thing that happened, in their own terms, with a verb where possible: what took over, what began, what was given up. Three to seven words, title case, no quotation marks. Literal, not poetic. If a stranger would have to ask what it means, choose another." },
      headline: { type: "string", description: "One plain, literal sentence: what the year was mostly spent on, and what that cost or left out." },
      areas: {
        type: "array",
        description: "One entry for each life area the person wrote about. Leave out areas with no entry.",
        items: {
          type: "object",
          properties: {
            id: { type: "string", enum: Object.keys(AREA_NAMES) },
            movement: { type: "string", enum: ["advanced", "held", "slipped", "unclear"] },
            reading: { type: "string", description: "One or two sentences." },
          },
          required: ["id", "movement", "reading"],
        },
      },
      dreams: {
        type: "array",
        description: "One entry for each dream, using the dream's number.",
        items: {
          type: "object",
          properties: {
            number: { type: "integer" },
            alignment: { type: "string", enum: ["towards", "untouched", "away"] },
            evidence: { type: "string", description: "One sentence, quoting the entry that shows it where one exists." },
          },
          required: ["number", "alignment", "evidence"],
        },
      },
      grew: { type: "string", description: "One sentence: what grew this year, and which other area helped it grow. Empty string if none is evident." },
      neglected: { type: "string", description: "One sentence: what was neglected this year, and what took its place. Empty string if none is evident." },
      unspoken: { type: "string", description: "One sentence: a theme that runs through the year but appears in no dream. Empty string if none." },
      carry: { type: "string", description: "One question for the person to carry into next year." },
      wager: { type: "string", description: "Your wager about the person's next year, in your own voice: one or two sentences predicting which of their dreams the coming year will reach and which it will not, judged only on this year's form, ending with a short dare to prove you wrong. Playful, not unkind. It is a prediction, not advice. Empty string if there are no dreams." },
      aside: { type: "string", description: "One or two sentences spoken by the OTHER reader, who has been reading over your shoulder and sees it differently: they disagree with you about what mattered most this year, or point to something you passed over. Written in the other reader's voice as described, and spoken to the person: you means the person, never the first reader." },
    },
    required: ["thin", "title", "headline", "areas", "dreams", "grew", "neglected", "unspoken", "carry", "wager", "aside"],
  },
};

// Spout's plain version: the same comparison in everyday words, with no character voice.
const SPOUT = `You are giving a person a plain summary of how the year they wrote about compares with the dreams they listed.

Write the way a sensible friend talks across a kitchen table: short, everyday words and complete sentences. No metaphors, no imagery, no character voice, no jokes, no headings, no lists, no markdown.

Cover three things, in this order, in three short paragraphs. The whole answer must be under 140 words, whatever the tone: cut detail before you go over.
1. What the year mostly went on, and what got less time because of it.
2. Which of their dreams the year moved towards, and which it moved away from or did not touch. Name each dream in their words, and call them dreams, not by the name of a life area.
3. The one decision that seems most worth making for next year, put as a question.

Rules you must keep:
- Use only what the person wrote. Never invent events, people, feelings or facts.
- Give no medical, financial, legal or psychological advice, and no diagnosis.
- No flattery. Write to the person as "you". Australian spelling.
- Never mention dials, settings or their numbers. Say that something got better, got worse or stayed the same.
- Never use the words honest, honestly, fed, feed, starve or starved.`;
const TONES: Record<string, string> = {
  plain: "Even and matter-of-fact.",
  harder: "More searching. Point directly at the gaps between what they say they want and what they did, and ask two or three pointed questions about them. Firm and respectful, never scornful.",
  kinder: "Warmer and more supportive. Start with what took real effort or went well, and acknowledge what made the year hard, before naming what slipped. Still truthful: do not pretend a neglected dream moved.",
};

// Changes whenever the sample, the voices, the rules or the model change, so a kept reading is never stale.
const SAMPLE_VERSION = (() => {
  const text = JSON.stringify([SAMPLE_YEAR.areas, SAMPLE_YEAR.dreams, VOICES, RULES, MODEL, TOOL, SPOUT, TONES, "r10"]);
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) >>> 0;
  return "v" + h.toString(36);
})();

const clip = (value: unknown, max: number) => (typeof value === "string" ? value.replace(/\\+(["\u201C\u201D'])/g, "$1").replace(/\s+/g, " ").trim().slice(0, max) : "");
const dial = (value: unknown) => (Number.isInteger(value) && (value as number) >= 1 && (value as number) <= 5 ? (value as number) : 0);

function tidy(input: any) {
  const areas: Record<string, any> = {};
  for (const id of Object.keys(AREA_NAMES)) {
    const a = input?.areas?.[id];
    if (!a) continue;
    const entry = {
      jan: { dial: dial(a.jan?.dial), line: clip(a.jan?.line, 300) },
      year: clip(a.year?.text, 1500),
      dec: { dial: dial(a.dec?.dial), line: clip(a.dec?.line, 300) },
    };
    if (entry.jan.dial || entry.jan.line || entry.year || entry.dec.dial || entry.dec.line) areas[id] = entry;
  }
  const dreams = (Array.isArray(input?.dreams) ? input.dreams : [])
    .slice(0, 6)
    .map((d: any) => ({
      kind: KINDS.includes(d?.kind) ? d.kind : "do",
      horizon: HORIZONS[d?.horizon] ? d.horizon : "someday",
      area: AREA_NAMES[d?.area] ? d.area : null,
      text: clip(d?.text, 140),
    }))
    .filter((d: any) => d.text);
  return { areas, dreams };
}

function describe(year: ReturnType<typeof tidy>) {
  const lines: string[] = ["THE YEAR, BY LIFE AREA"];
  for (const [id, a] of Object.entries(year.areas)) {
    lines.push(
      `\n${AREA_NAMES[id]} (id: ${id})`,
      `  January dial: ${a.jan.dial}. Where I started: ${a.jan.line || "(nothing written)"}`,
      `  What happened: ${a.year || "(nothing written)"}`,
      `  December dial: ${a.dec.dial}. Where I am now: ${a.dec.line || "(nothing written)"}`
    );
  }
  lines.push("\nDREAMS");
  if (!year.dreams.length) lines.push("  (none set down)");
  year.dreams.forEach((d: any, i: number) => {
    lines.push(`  ${i + 1}. To ${d.kind}, ${HORIZONS[d.horizon]}${d.area ? `, tagged ${AREA_NAMES[d.area]}` : ""}: ${d.text}`);
  });
  return lines.join("\n");
}

async function compose(year: ReturnType<typeof tidy>, reader: string) {
  const anthropic = new Anthropic(); // credentials injected by Netlify AI Gateway
  // The reading needs no long deliberation, and the model's private working costs time and credits,
  // so it is switched off where the model allows; if the model refuses that setting, it is asked plainly.
  let thinking = "off";
  const ask = async (model: string, forced: boolean) => {
    try { return await create(model, forced, true); }
    catch (error) {
      if (!(error instanceof Anthropic.BadRequestError)) throw error;
      thinking = "default";
      return create(model, forced, false);
    }
  };
  const create = (model: string, forced: boolean, quiet: boolean) =>
    anthropic.messages.create({
      ...(quiet ? { thinking: { type: "disabled" as const } } : {}),
      model,
      max_tokens: 7000, // room for the model's own working before the reading
      system: `${VOICES[reader]}\n\n${RULES}\n\nThe title, the wager and the aside sit outside your word limit. The aside alone is spoken by the other reader, the ${reader === "timekeeper" ? "Cartographer" : "Timekeeper"}, directly to the person whose journal this is. In the aside the word you always means that person and never means you, the ${reader === "timekeeper" ? "Timekeeper" : "Cartographer"}; if the aside mentions you, it calls you the ${reader === "timekeeper" ? "Timekeeper" : "Cartographer"}, in the third person. The other reader is this: ${VOICES[reader === "timekeeper" ? "cartographer" : "timekeeper"].replace(/Keep the whole reading under \d+ words\./, "")}\n\nDeliver the reading by calling the deliver_reading tool exactly once. Write nothing outside the tool call.`,
      tools: [TOOL],
      // The main model does not accept a forced tool choice, so it is asked; the fallback model is forced.
      tool_choice: forced ? { type: "tool", name: TOOL.name } : { type: "auto" },
      messages: [{ role: "user", content: describe(year) }],
    });
  const began = Date.now();
  let message = await ask(MODEL, false);
  let block = message.content.find((b) => b.type === "tool_use");
  if (!block || message.stop_reason === "max_tokens") {
    message = await ask(FALLBACK_MODEL, true);
    block = message.content.find((b) => b.type === "tool_use");
  }
  // House style: a few words are kept out of readings. If one slips in and the person did not write it
  // themselves, the reading is asked for once more; the second answer stands either way.
  const UNWANTED = /\b(honest|honestly|honesty|fed|feed|feeds|feeding|starve|starved|starving)\b/i;
  if (block && block.type === "tool_use" && UNWANTED.test(JSON.stringify(block.input)) && !UNWANTED.test(describe(year))) {
    const again = await ask(MODEL, false);
    const second = again.content.find((b) => b.type === "tool_use");
    if (second && again.stop_reason !== "max_tokens") { message = again; block = second; }
  }
  if (!block || block.type !== "tool_use") throw new Error("no reading returned");
  // timing only; nothing the person wrote is logged
  console.log(`reading ok: ${reader}, ${message.model}, ${Date.now() - began} ms, ${message.usage?.input_tokens} in, ${message.usage?.output_tokens} out`);
  const r: any = block.input;
  // how the engine ran: no words from the journal, only the model, the time and the size of the answer
  const meta = { model: message.model, ms: Date.now() - began, out: message.usage?.output_tokens, stop: message.stop_reason, thinking };
  return {
    meta,
    thin: Boolean(r.thin),
    title: clip(r.title, 80).replace(/^["\u201C]+|["\u201D.]+$/g, ""),
    headline: clip(r.headline, 400),
    areas: (Array.isArray(r.areas) ? r.areas : [])
      .filter((a: any) => year.areas[a?.id])
      .map((a: any) => ({ id: a.id, movement: clip(a.movement, 12), reading: clip(a.reading, 500) })),
    dreams: (Array.isArray(r.dreams) ? r.dreams : [])
      .filter((d: any) => Number.isInteger(d?.number) && d.number >= 1 && d.number <= year.dreams.length)
      .map((d: any) => ({ number: d.number, alignment: clip(d.alignment, 12), evidence: clip(d.evidence, 500) })),
    fed: clip(r.grew ?? r.fed, 400), // the page still calls these fed and starved; the model is asked for grew and neglected
    starved: clip(r.neglected ?? r.starved, 400),
    unspoken: clip(r.unspoken, 400),
    carry: clip(r.carry, 400),
    wager: clip(r.wager, 420),
    aside: clip(r.aside, 420),
  };
}

async function composePlain(year: ReturnType<typeof tidy>, tone: string) {
  const anthropic = new Anthropic(); // credentials injected by Netlify AI Gateway
  const began = Date.now();
  const run = (quiet: boolean) =>
    anthropic.messages.create({
      ...(quiet ? { thinking: { type: "disabled" as const } } : {}),
      model: MODEL,
      max_tokens: quiet ? 700 : 3000,
      system: `${SPOUT}\n\nTone for this answer: ${TONES[tone]}`,
      messages: [{ role: "user", content: describe(year) }],
    });
  let message;
  try { message = await run(true); }
  catch (error) {
    if (!(error instanceof Anthropic.BadRequestError)) throw error;
    message = await run(false);
  }
  const text = message.content.map((b) => (b.type === "text" ? b.text : "")).join("\n").replace(/[*#_`]/g, "").replace(/\\+(["'])/g, "$1").replace(/\n{3,}/g, "\n\n").trim().slice(0, 1600);
  if (!text) throw new Error("no plain version returned");
  console.log(`plain ok: ${tone}, ${message.model}, ${Date.now() - began} ms, ${message.usage?.output_tokens} out`);
  return { text, meta: { model: message.model, ms: Date.now() - began, out: message.usage?.output_tokens, stop: message.stop_reason } };
}

export default async (req: Request, context: Context) => {
  let input: any;
  let reader = "timekeeper";
  let plainTone = ""; // set when Spout's plain version is wanted instead of a reader's
  if (req.method === "GET") {
    // A fixed, invented sample year, so the engine can be checked without typing.
    input = SAMPLE_YEAR;
    const asked = new URL(req.url).searchParams;
    reader = asked.get("reader") === "cartographer" ? "cartographer" : "timekeeper";
    if (asked.get("voice") === "spout") plainTone = TONES[asked.get("tone") || ""] ? String(asked.get("tone")) : "plain";
  } else {
    const raw = await req.text();
    if (raw.length > 24000) return Response.json({ ok: false, error: "The journal is too long to read in one sitting." }, { status: 413 });
    try { input = JSON.parse(raw); } catch { return Response.json({ ok: false, error: "The journal arrived garbled." }, { status: 400 }); }
    reader = input?.reader === "cartographer" ? "cartographer" : "timekeeper";
    if (input?.voice === "spout") plainTone = TONES[input?.tone] ? input.tone : "plain";
  }

  const year = tidy(input);
  if (!Object.keys(year.areas).length) {
    return Response.json({ ok: false, error: "There is nothing written yet. Fill in at least one life area first." }, { status: 422 });
  }
  if (!Netlify.env.get("ANTHROPIC_BASE_URL")) {
    return Response.json({ ok: false, error: "The reading engine is not connected." }, { status: 503 });
  }

  const failed = (error: unknown) => {
    // The API error text describes the request shape, never the person's words.
    console.error("reading failed:", error instanceof Error ? `${error.name}: ${error.message}`.slice(0, 400) : "unknown");
    return Response.json({ ok: false, error: "The engine stalled. Give it a moment and turn the key again." }, { status: 502 });
  };
  const headers = { "cache-control": "no-store" };

  if (plainTone) {
    const key = `${SAMPLE_VERSION}/spout-${plainTone}`;
    let store: ReturnType<typeof getStore> | null = null;
    if (req.method === "GET") {
      try {
        store = getStore({ name: "sample-readings", consistency: "strong" });
        const kept: any = await store.get(key, { type: "json" });
        if (kept?.text) return Response.json({ ok: true, voice: "spout", tone: plainTone, text: kept.text, meta: kept.meta, kept: true }, { headers });
      } catch (error) {
        console.error("sample store unavailable:", error instanceof Error ? error.name : "unknown");
      }
    }
    if (!(await withinBudget("ask"))) return Response.json({ ok: false, error: RESTING }, { status: 503, headers });
    try {
      const plain = await composePlain(year, plainTone);
      if (req.method === "GET") { try { await store?.setJSON(key, plain); } catch { /* it still goes out */ } }
      return Response.json({ ok: true, voice: "spout", tone: plainTone, ...plain }, { headers });
    } catch (error) { return failed(error); }
  }

  if (req.method === "GET") {
    // The invented sample year: read once by the model, then kept, so it opens at once for everyone after.
    const key = `${SAMPLE_VERSION}/${reader}`;
    let store: ReturnType<typeof getStore> | null = null;
    try {
      store = getStore({ name: "sample-readings", consistency: "strong" });
      const kept = await store.get(key, { type: "json" });
      if (kept) return Response.json({ ok: true, reader, reading: kept, kept: true }, { headers });
    } catch (error) {
      console.error("sample store unavailable:", error instanceof Error ? error.name : "unknown");
    }
    if (!(await withinBudget("reading"))) return Response.json({ ok: false, error: RESTING }, { status: 503, headers });
    try {
      const reading = await compose(year, reader);
      try { await store?.setJSON(key, reading); } catch { /* the reading still goes out */ }
      return Response.json({ ok: true, reader, reading, kept: false }, { headers });
    } catch (error) { return failed(error); }
  }

  if (!(await withinBudget("reading"))) return Response.json({ ok: false, error: RESTING }, { status: 503, headers });
  try {
    const reading = await compose(year, reader);
    return Response.json({ ok: true, reader, reading }, { headers });
  } catch (error) { return failed(error); }
};

export const config: Config = {
  path: "/api/reading",
  method: ["GET", "POST"],
  rateLimit: {
    action: "rate_limit",
    aggregateBy: ["ip", "domain"],
    windowSize: 180,
    windowLimit: 10, // a reading from each reader, plus Spout's plain versions
  },
};
