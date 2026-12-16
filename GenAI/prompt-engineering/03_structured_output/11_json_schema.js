/**
 * Lesson 11: Json Schema
 * Concept: Describe expected JSON keys, types, enums, and required fields.
 * Run from newExperiment: node 03_structured_output/11_json_schema.js
 * Source: 03_structured_output/11_json_schema.py
 */
import { GoogleGenAI } from "@google/genai";
import "dotenv/config";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
const MODEL = "gemini-3.5-flash-lite";

const JOB_POSTING =
  "\nSenior ML Engineer at DataFlow Inc. Remote. $160k-$200k.\nRequirements: 5+ years Python, experience with PyTorch or TensorFlow,\nMLOps experience preferred. Must have strong communication skills.\nApply by Sept 30, 2025.\n";

const SCHEMA = {
  type: "object",
  properties: {
    title: { type: "string" },
    company: { type: "string" },
    location: { type: "string", enum: ["remote", "hybrid", "onsite"] },
    salary_min: { type: ["integer", "null"] },
    salary_max: { type: ["integer", "null"] },
    required_skills: { type: "array", items: { type: "string" } },
    nice_to_have: { type: "array", items: { type: "string" } },
    deadline: {
      type: ["string", "null"],
      description: "ISO date if supplied, otherwise null",
    },
  },
  required: [
    "title",
    "company",
    "location",
    "salary_min",
    "salary_max",
    "required_skills",
    "nice_to_have",
    "deadline",
  ],
  additionalProperties: false,
};
async function before() {
  return ai.interactions.create({
    model: MODEL,
    input: `Extract job details as JSON: ${JOB_POSTING}`,
    generation_config: { max_output_tokens: 500 },
  });
}
async function after() {
  const answer = await ai.interactions.create({
    model: MODEL,
    input: `Extract the job posting. Use null for missing dates or salary; do not invent values.\n${JOB_POSTING}`,
    response_format: {
      type: "text",
      mime_type: "application/json",
      schema: SCHEMA,
    },
    generation_config: { max_output_tokens: 600 },
  });
  if (answer.status !== "completed")
    throw new Error(`Incomplete response: ${answer.status}`);
  const data = JSON.parse(answer.output_text);
  const missing = SCHEMA.required.filter((key) => !(key in data));
  console.log("Missing required fields:", missing);
  return data;
}
console.log("-------- BEFORE — No fixed contract --------");
console.log((await before()).output_text);
console.log("-------- AFTER — Schema-driven extraction --------");
console.log(await after());

// ── WHAT CHANGED ─────────────────────────────────────────────
// BEFORE: the model may choose pay_range, salary, or another key.
// AFTER: a JSON Schema defines the field names and is sent through response_format.
// Required does not mean the source contains a value; missing evidence can be null.
// Checking required keys alone is not full validation; the next lesson adds Zod.
