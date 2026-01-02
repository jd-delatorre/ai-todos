import OpenAI from "openai";
import { z } from "zod";
import { zodTextFormat } from "openai/helpers/zod";

const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

const RequestSchema = z.object({
  text: z.string().min(1).max(80_000),
  sourceUrl: z.string().url().optional()
});

const TrelloExtract = z.object({
  listName: z.string().min(1).max(80),
  cards: z.array(
    z.object({
      title: z.string().min(1).max(80),
      description: z.string().min(1).max(1500)
    })
  ).max(40)
});

export async function POST(req) {
  try {
    const body = await req.json();
    const { text, sourceUrl } = RequestSchema.parse(body);

    const system = `
You are a project manager converting any content into executable Trello cards.

Rules:
- Extract ONLY actionable items (tasks, exercises, steps, deliverables).
- Ignore intros/profiles/fluff unless needed for the card description.
- Title: short Trello-friendly phrase (2–8 words).
- Description: concrete steps + timebox/frequency + definition of done if present.
- If no actionable items, return cards: [] and listName: "ChatGPT – Needs Structure".
- Max 40 cards.
`.trim();

    const user = `SOURCE_URL: ${sourceUrl || "N/A"}\n\nCONTENT:\n${text}`;

    const response = await client.responses.parse({
      // Use a model that supports Structured Outputs
      model: "gpt-4o-mini",
      input: [
        { role: "system", content: system },
        { role: "user", content: user }
      ],
      text: {
        // This sets the required format name automatically (e.g. "trello_extraction")
        format: zodTextFormat(TrelloExtract, "trello_extraction")
      }
    });

    const data = response.output_parsed; // already validated against schema
    return Response.json(data);
  } catch (err) {
    return Response.json({ error: err?.message || String(err) }, { status: 400 });
  }
}
