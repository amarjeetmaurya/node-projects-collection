/**
 * Lesson 21: Prompt Chaining
 * Concept: Pass a validated result between small, inspectable steps.
 * Run from newExperiment: node 05_advanced_prompting/21_prompt_chaining.js
 * Source: 05_advanced_prompting/21_prompt_chaining.py
 */
import { GoogleGenAI } from "@google/genai";
import "dotenv/config";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
const MODEL = "gemini-3.5-flash-lite";

import * as z from "zod";

const ARTICLE =
  "\nOpenAI and Google both announced major LLM updates this week. OpenAI released GPT-5 with\nimproved reasoning, while Google unveiled Gemini Ultra 2 with native multimodal capabilities.\nMeanwhile, Anthropic published safety research on Constitutional AI. The AI investment market\nhit $50B in Q2 2025, up 200% YoY. Regulatory pressure is mounting in the EU with the AI Act\nentering enforcement phase.\n";

// Source article is a fixed teaching fixture, not verified current news.
async function before() {
  return ai.interactions.create({
    model: MODEL,
    input: `Extract claims, group them by topic, write a CEO summary and suggest 3 questions:\n${ARTICLE}`,
    generation_config: { max_output_tokens: 900 },
  });
}
// Each step owns its contract; parse/validation failure stops the chain.
async function step1_extract_facts(article) {
  const schema = {
    type: "object",
    properties: { facts: { type: "array", items: { type: "string" } } },
    required: ["facts"],
  };
  const answer = await ai.interactions.create({
    model: MODEL,
    input: `Extract only claims stated in this source, not external facts:\n${article}`,
    response_format: { type: "text", mime_type: "application/json", schema },
    generation_config: { max_output_tokens: 500 },
  });
  if (answer.status !== "completed") throw new Error("Incomplete extraction");
  return z
    .object({ facts: z.array(z.string()) })
    .parse(JSON.parse(answer.output_text)).facts;
}
async function step2_group_by_topic(facts) {
  const Groups = z
    .object({
      technology: z.array(z.string()),
      business: z.array(z.string()),
      regulation: z.array(z.string()),
    })
    .strict();
  const schema = z.toJSONSchema(Groups);
  delete schema.$schema;
  const answer = await ai.interactions.create({
    model: MODEL,
    input: `Group only these source claims:\n${JSON.stringify(facts)}`,
    response_format: { type: "text", mime_type: "application/json", schema },
    generation_config: { max_output_tokens: 600 },
  });
  if (answer.status !== "completed") throw new Error("Incomplete grouping");
  return Groups.parse(JSON.parse(answer.output_text));
}
async function step3_write_summary(grouped) {
  const answer = await ai.interactions.create({
    model: MODEL,
    input: `Write a 3-sentence CEO summary of these source claims. Do not assert independent verification:\n${JSON.stringify(grouped)}`,
    generation_config: { max_output_tokens: 400 },
  });
  if (answer.status !== "completed") throw new Error("Incomplete summary");
  return answer.output_text;
}
async function step4_suggest_questions(summary, grouped) {
  const answer = await ai.interactions.create({
    model: MODEL,
    input: `Suggest three follow-up questions.\nSummary: ${summary}\nSource claims: ${JSON.stringify(grouped)}`,
    generation_config: { max_output_tokens: 400 },
  });
  if (answer.status !== "completed") throw new Error("Incomplete questions");
  return answer.output_text;
}
async function after() {
  const facts = await step1_extract_facts(ARTICLE);
  console.log("Step 1 — Claims:", facts);
  const grouped = await step2_group_by_topic(facts);
  console.log("Step 2 — Groups:", grouped);
  const summary = await step3_write_summary(grouped);
  console.log("Step 3 — Summary:", summary);
  console.log(
    "Step 4 — Questions:",
    await step4_suggest_questions(summary, grouped),
  );
}
console.log("-------- BEFORE — One large request --------");
console.log((await before()).output_text);
console.log("-------- AFTER — Four explicit stages --------");
await after();

// ── WHAT CHANGED ─────────────────────────────────────────────
// Each stage has one job and can have its own token budget.
// Intermediate values make a failure easier to locate or retry separately.
// More model calls add latency and failure opportunities; chaining is not always better.
// Source claims are not independently verified facts just because extraction succeeds.
