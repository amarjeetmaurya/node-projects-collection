/**
 * Lesson 10: Structured Output
 * Concept: Compare plain text, JSON instructions, wrappers, and native structured output.
 * Run from newExperiment: node 03_structured_output/10_structured_output.js
 * Source: 03_structured_output/10_structured_output.py
 */
import { GoogleGenAI } from "@google/genai";
import "dotenv/config";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
const MODEL = "gemini-3.5-flash-lite";

const REVIEW =
  "The laptop is fast and lightweight. Battery lasts 12 hours. Screen is dim in sunlight. Worth the price.";

async function before() {
  return ai.interactions.create({
    model: MODEL,
    input: `Extract pros, cons, and a 1-5 sentiment score from: ${REVIEW}`,
    generation_config: { max_output_tokens: 300 },
  });
}

// L1: Instructions request JSON, but the response is still ordinary text.
async function after_l1() {
  const answer = await ai.interactions.create({
    model: MODEL,
    input: `Return pros (array), cons (array), and rating (estimated sentiment score 1-5) for: ${REVIEW}`,
    system_instruction: "Return only raw JSON. No markdown or explanation.",
    generation_config: { max_output_tokens: 300 },
  });
  return JSON.parse(answer.output_text);
}

// L2: A named wrapper labels a section; parsing can still fail.
async function after_l2() {
  const answer = await ai.interactions.create({
    model: MODEL,
    input: `Return JSON with pros, cons and an estimated sentiment rating 1-5 for: ${REVIEW}`,
    system_instruction: "Wrap the JSON in <output></output> tags.",
    generation_config: { max_output_tokens: 300 },
  });
  const match = answer.output_text?.match(/<output>([\s\S]*?)<\/output>/);
  if (!match) throw new Error("Missing <output> section");
  return JSON.parse(match[1]);
}

// L3: Gemini's native schema is a separate API field, not assistant prefilling.
async function after_l3() {
  const answer = await ai.interactions.create({
    model: MODEL,
    input: `Extract pros and cons and estimate a sentiment rating from 1 to 5: ${REVIEW}`,
    response_format: {
      type: "text",
      mime_type: "application/json",
      schema: {
        type: "object",
        properties: {
          pros: { type: "array", items: { type: "string" } },
          cons: { type: "array", items: { type: "string" } },
          rating: { type: "integer", minimum: 1, maximum: 5 },
        },
        required: ["pros", "cons", "rating"],
        additionalProperties: false,
      },
    },
    generation_config: { max_output_tokens: 300 },
  });
  if (answer.status !== "completed")
    throw new Error(`Incomplete response: ${answer.status}`);
  return JSON.parse(answer.output_text);
}

console.log("-------- BEFORE — Unstructured answer --------");
console.log((await before()).output_text);
for (const [label, run] of [
  ["L1 — JSON instruction", after_l1],
  ["L2 — XML wrapper", after_l2],
  ["L3 — Native schema", after_l3],
]) {
  console.log(`-------- ${label} --------`);
  try {
    console.log(await run());
  } catch (error) {
    console.log("Could not parse output:", error.message);
  }
}

// ── WHAT CHANGED ─────────────────────────────────────────────
// L1 requests a format; L2 labels a section; L3 configures a generation schema.
// JSON.parse checks syntax, not factual correctness or every business constraint.
// The rating is an estimate, not a numeric rating extracted from the source.
// The Python reliability percentages are not measured guarantees and are not carried over.
