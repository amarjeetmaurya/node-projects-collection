/**
 * Lesson 27: Prompt Cache
 * Concept: Measure actual prefix-cache usage rather than assume a saving.
 * Run from newExperiment: node 07_caching_and_versioning/27_prompt_cache.js
 * Source: 07_caching_and_versioning/27_prompt_cache.py
 */
import { GoogleGenAI } from "@google/genai";
import "dotenv/config";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
const MODEL = "gemini-3.5-flash-lite";

// Stable fixture, repeated to make input reuse visible on eligible models.
// This file sends longer requests than early lessons. Cache hits depend on the model.
const MANUAL =
  `CloudBase fictional documentation. Password reset uses the login page. Refunds require review. Pro API limit is 1000 requests/minute. `.repeat(
    250,
  );
async function before(question) {
  const start = performance.now();
  const answer = await ai.interactions.create({
    model: MODEL,
    input: `${MANUAL}\nQuestion: ${question}`,
    cache_control: "off",
    generation_config: { max_output_tokens: 300 },
  });
  console.log(
    "Cache disabled — milliseconds:",
    Math.round(performance.now() - start),
    "Usage:",
    answer.usage,
  );
  return answer;
}
async function after(question) {
  const start = performance.now();
  // Gemini implicit caching reuses eligible matching input without Anthropic cache_control blocks.
  const answer = await ai.interactions.create({
    model: MODEL,
    input: `${MANUAL}\nQuestion: ${question}`,
    generation_config: { max_output_tokens: 300 },
  });
  console.log(
    "Implicit cache eligible — milliseconds:",
    Math.round(performance.now() - start),
    "Cached tokens:",
    answer.usage?.total_cached_tokens ?? "not reported",
    "Full usage:",
    answer.usage,
  );
  return answer;
}
const QUESTIONS = ["What is the refund policy?", "How do I reset a password?"];
console.log("-------- BEFORE — Cache disabled --------");
for (const question of QUESTIONS)
  console.log((await before(question)).output_text);
console.log("-------- AFTER — Repeated stable prefix --------");
for (const question of QUESTIONS)
  console.log((await after(question)).output_text);

// ── WHAT CHANGED ─────────────────────────────────────────────
// Stable shared content comes first; the changing question follows it.
// Gemini implicit caching differs from Anthropic's explicit content-block cache controls.
// cache_control: off and implicit caching support depend on the selected model/API.
// Thresholds, expiration, discounts, and latency improvements are not universal constants.
// Read usage metadata. Cached input is discounted work, not free output generation.
