/**
 * Lesson 13: Validation And Repair
 * Concept: Validate model output and give recoverable errors a bounded repair loop.
 * Run from newExperiment: node 03_structured_output/13_validation_and_repair.js
 * Source: 03_structured_output/13_validation_and_repair.py
 */
import { GoogleGenAI } from "@google/genai";
import "dotenv/config";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
const MODEL = "gemini-3.5-flash-lite";

import * as z from "zod";

const REVIEW =
  "The BlastX Pro headphones sound amazing and the ANC is top-notch. Comfort drops after 2 hours though. Battery life of 30 hours is industry-leading.";

const ProductReview = z
  .object({
    product_name: z.string(),
    sentiment: z.enum(["positive", "negative", "mixed"]),
    score: z.number().int().min(1).max(5),
    key_points: z.array(z.string()),
  })
  .strict();
const SCHEMA = z.toJSONSchema(ProductReview);
delete SCHEMA.$schema;
async function before() {
  const answer = await ai.interactions.create({
    model: MODEL,
    input: `Extract product_name, sentiment, an estimated score 1-5 and key_points: ${REVIEW}`,
    system_instruction: "Return raw JSON only.",
    generation_config: { max_output_tokens: 400 },
  });
  return JSON.parse(answer.output_text); // One bad response can throw here.
}
async function after(max_attempts = 3) {
  const history = [
    {
      type: "user_input",
      content: [
        {
          type: "text",
          text: `Extract review data. Score means estimated sentiment, not a supplied rating.\n${REVIEW}`,
        },
      ],
    },
  ];
  for (let attempt = 1; attempt <= max_attempts; attempt++) {
    // API failures/refusals are not caught as JSON defects and blindly repaired.
    const answer = await ai.interactions.create({
      model: MODEL,
      input: history,
      store: false,
      system_instruction: `Return raw JSON matching this schema: ${JSON.stringify(SCHEMA)}`,
      generation_config: { max_output_tokens: 500 },
    });
    if (answer.status !== "completed")
      throw new Error(`Incomplete response: ${answer.status}`);
    if (
      (answer.steps || []).some(
        (step) =>
          step.type === "refusal" ||
          step.content?.some?.((part) => part.type === "refusal"),
      )
    )
      throw new Error(
        "Provider refusal; stop rather than attempting JSON repair",
      );
    console.log(`Attempt ${attempt}:`, answer.output_text);
    try {
      const review = ProductReview.parse(JSON.parse(answer.output_text));
      console.log("Validated:", review);
      return review;
    } catch (error) {
      console.log("Validation failed:", error.message);
      // Preserve the full provider response, then append specific repair feedback.
      history.push(...(answer.steps || []));
      history.push({
        type: "user_input",
        content: [
          {
            type: "text",
            text: `Your response failed validation: ${error.message}. Correct it using the original review. Return JSON only.`,
          },
        ],
      });
    }
  }
  console.log("Attempt budget exhausted; no accepted result.");
  return null;
}
console.log("-------- BEFORE — One unvalidated attempt --------");
try {
  console.log(await before());
} catch (error) {
  console.log("Parse failed:", error.message);
}
console.log("-------- AFTER — Validate and repair --------");
await after();

// ── WHAT CHANGED ─────────────────────────────────────────────
// BEFORE: a single formatting deviation can break parsing.
// AFTER: parse JSON, validate values, send precise failure feedback, then revalidate.
// max_attempts counts the original attempt as well as repairs.
// Repeated repairs are evidence to improve the prompt or schema, not allow endless retries.
