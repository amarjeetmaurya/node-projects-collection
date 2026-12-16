/**
 * Lesson 12: Pydantic
 * Concept: Use typed runtime contracts; Pydantic becomes Zod in JavaScript.
 * Run from newExperiment: node 03_structured_output/12_pydantic.js
 * Source: 03_structured_output/12_pydantic.py
 */
import { GoogleGenAI } from "@google/genai";
import "dotenv/config";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
const MODEL = "gemini-3.5-flash-lite";

import * as z from "zod";

const JOB_TEXT =
  "\nSenior ML Engineer at DataFlow Inc. Remote. $160k-$200k.\nRequirements: 5+ years Python, PyTorch or TensorFlow, MLOps.\nNice to have: Rust, distributed systems experience.\nApply by 2025-09-30.\n";

// Python BaseModel / Field / enum become a Zod object with runtime checks.
const JobShape = z
  .object({
    title: z.string().min(1),
    company: z.string().min(1),
    location: z.enum(["remote", "hybrid", "onsite"]),
    salary_min: z.number().int().positive().nullable(),
    salary_max: z.number().int().positive().nullable(),
    required_skills: z.array(z.string()),
    nice_to_have: z.array(z.string()),
    deadline: z.string().nullable(),
  })
  .strict();
// This relationship is checked locally; not every refinement converts to JSON Schema.
const JobPosting = JobShape.refine(
  (job) =>
    job.salary_min === null ||
    job.salary_max === null ||
    job.salary_max >= job.salary_min,
  { path: ["salary_max"], message: "salary_max must be >= salary_min" },
);
const SCHEMA_HINT = z.toJSONSchema(JobShape);
delete SCHEMA_HINT.$schema;
async function before() {
  const answer = await ai.interactions.create({
    model: MODEL,
    input: `Extract job fields as JSON: ${JOB_TEXT}`,
    system_instruction: "Return only raw JSON.",
    generation_config: { max_output_tokens: 500 },
  });
  console.log(answer.output_text);
}
async function after() {
  const answer = await ai.interactions.create({
    model: MODEL,
    input: `Extract the job. Missing salary or deadline is null.\n${JOB_TEXT}`,
    response_format: {
      type: "text",
      mime_type: "application/json",
      schema: SCHEMA_HINT,
    },
    generation_config: { max_output_tokens: 600 },
  });
  if (answer.status !== "completed")
    throw new Error(`Incomplete response: ${answer.status}`);
  const result = JobPosting.safeParse(JSON.parse(answer.output_text));
  if (!result.success) {
    console.log("Validation errors:", result.error.issues);
    return null;
  }
  console.log("Validated job:", result.data);
  return result.data;
}
console.log("-------- BEFORE — Unvalidated fields --------");
await before();
console.log("-------- AFTER — Zod (Pydantic equivalent) --------");
await after();

// ── WHAT CHANGED ─────────────────────────────────────────────
// A structural model generates JSON Schema with z.toJSONSchema().
// safeParse validates actual values, not just static TypeScript annotations.
// An enum prevents location spelling drift; a refinement checks salary order.
// Validation establishes accepted structure and constraints, not factual truth.
