import OpenAI from "openai";
import { z } from "zod";

const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

const RequestSchema = z.object({
  text: z.string().min(1).max(80_000),
  sourceUrl: z.string().url().optional()
});

const ResponseSchema = z.object({
  listName: z.string().min(1).max(80),
  cards: z
    .array(
      z.object({
        title: z.string().min(1).max(80),
        description: z.string().min(1).max(1500)
      })
    )
    .max(40) // guardrail
});

export async function POST(req) {
  try {
    const body = await req.json();
    const { text, sourceUrl } = RequestSchema.parse(body);

    // JSON Schema for Structured Outputs
    const schema = {
      name: "trello_extraction",
      strict: true,
      schema: {
        type: "object",
        additionalProperties: false,
        properties: {
          listName: { type: "string" },
          cards: {
            type: "array",
            items: {
              type: "object",
              additionalProperties: false,
              properties: {
                title: { type: "string" },
                description: { type: "string" }
              },
              required: ["title", "description"]
            }
          }
        },
        required: ["listName", "cards"]
      }
    };

    const system = `
You are a project manager converting any content into executable Trello cards.

Rules:
- Extract ONLY actionable items (tasks, exercises, steps, deliverables). Ignore intros, profiling, explanations unless useful for a card description.
- Titles must be short (2–8 words), imperative when possible, and Trello-friendly.
- Descriptions must include the concrete instructions, timebox/frequency if present, and any "definition of done" or checklist steps.
- If there are zero actionable items, return cards: [] and listName: "ChatGPT – Needs Structure".
- Max 40 cards.
- Output MUST match the provided JSON schema exactly.
`.trim();

    const user = `
SOURCE_URL: ${sourceUrl || "N/A"}

CONTENT:
${text}
`.trim();

    // Use Structured Outputs (json_schema)
    const resp = await client.responses.create({
      model: "gpt-4.1-mini",
      input: [
        { role: "system", content: system },
        { role: "user", content: user }
      ],
      text: {
        format: {
          type: "json_schema",
          json_schema: schema
        }
      }
    });

    // Responses API returns content in output_text for text.format cases
    const jsonText = resp.output_text;
    const parsed = JSON.parse(jsonText);

    const data = ResponseSchema.parse(parsed);

    return new Response(JSON.stringify(data), {
      status: 200,
      headers: { "content-type": "application/json" }
    });
  } catch (err) {
    const msg = err?.message || String(err);
    return new Response(JSON.stringify({ error: msg }), {
      status: 400,
      headers: { "content-type": "application/json" }
    });
  }
}
