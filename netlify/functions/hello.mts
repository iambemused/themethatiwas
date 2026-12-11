// All the Me That I Was: 2026 - v 00.01-a
// Gateway test: proves the project can reach a model through Netlify AI Gateway.
import type { Config, Context } from "@netlify/functions";
import Anthropic from "@anthropic-ai/sdk";

export default async (req: Request, context: Context) => {
  if (!Netlify.env.get("ANTHROPIC_BASE_URL")) {
    return Response.json(
      { ok: false, error: "AI Gateway is not active on this project yet." },
      { status: 503 }
    );
  }
  try {
    const anthropic = new Anthropic(); // credentials injected by Netlify AI Gateway
    const message = await anthropic.messages.create({
      model: "claude-haiku-4-5",
      max_tokens: 60,
      messages: [
        {
          role: "user",
          content:
            "In one short sentence, greet someone who has just opened a brass-bound journal of their year.",
        },
      ],
    });
    const text = message.content
      .map((block) => (block.type === "text" ? block.text : ""))
      .join("")
      .trim();
    return Response.json({ ok: true, text, model: message.model });
  } catch (error) {
    return Response.json({ ok: false, error: String(error) }, { status: 500 });
  }
};

export const config: Config = {
  path: "/api/hello",
  rateLimit: {
    action: "rate_limit",
    aggregateBy: ["ip", "domain"],
    windowSize: 60,
    windowLimit: 5,
  },
};
