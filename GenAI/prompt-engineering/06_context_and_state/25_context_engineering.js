/**
 * Lesson 25: Context Engineering
 * Concept: Select what enters the context and make the budget observable.
 * Run from newExperiment: node 06_context_and_state/25_context_engineering.js
 * Source: 06_context_and_state/25_context_engineering.py
 */
import { GoogleGenAI } from "@google/genai";
import "dotenv/config";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
const MODEL = "gemini-3.5-flash-lite";

const LONG_DOC =
  '\nCloudBase Platform Documentation\n\nSection 1: Introduction\nCloudBase is an enterprise SaaS platform for inventory management. Founded in 2019.\nAvailable in 40 countries. SOC 2 Type II certified.\n\nSection 2: Getting Started\nTo create an account, visit app.cloudbase.io and click "Sign Up".\nEnter your business email and choose a plan. Free trial for 14 days.\n\nSection 3: Integrations\nCloudBase integrates with Shopify, WooCommerce, Amazon Seller Central, and 50+ platforms.\nAPI documentation available at docs.cloudbase.io.\n\nSection 4: Billing & Pricing\nStarter: $49/month (up to 3 users, 1,000 SKUs)\nPro: $149/month (up to 10 users, 10,000 SKUs)\nEnterprise: Custom pricing, unlimited users and SKUs.\nAnnual plans: 20% discount.\n\nSection 5: Support\nEmail: support@cloudbase.io | Response time: 24h (Starter), 4h (Pro), 1h (Enterprise)\nLive chat available for Pro and Enterprise customers.\n\nSection 6: Security\nData encrypted at rest (AES-256) and in transit (TLS 1.3).\nGDPR compliant. Data residency options: US, EU, APAC.\n';

async function before(question) {
  return ai.interactions.create({
    model: MODEL,
    input: `${LONG_DOC}\nQuestion: ${question}`,
    generation_config: { max_output_tokens: 300 },
  });
}
// A small keyword retriever, not an embedding search or production RAG service.
function retrieve_relevant_section(question, doc) {
  const sections = doc.split(/(?=Section \d+:)/);
  const words = question
    .toLowerCase()
    .split(/\W+/)
    .filter((word) => word.length > 3);
  return (
    sections
      .map((text) => ({
        text,
        score: words.filter((word) => text.toLowerCase().includes(word)).length,
      }))
      .sort((a, b) => b.score - a.score)[0]?.text ||
    "No relevant section found."
  );
}
async function after(question) {
  const context = retrieve_relevant_section(question, LONG_DOC);
  console.log("Selected context:", context);
  return ai.interactions.create({
    model: MODEL,
    input: `Use this fictional source to answer.\n<context>${context}</context>\nQuestion: ${question}`,
    system_instruction:
      "Answer only from the supplied documentation; report missing facts.",
    generation_config: { max_output_tokens: 300 },
  });
}
async function after_with_budget(question, max_context_chars = 600) {
  const context = retrieve_relevant_section(question, LONG_DOC);
  // Characters are an explicit teaching budget, not exact token accounting.
  if (context.length > max_context_chars)
    throw new Error(
      "Relevant section exceeds character budget; refine retrieval instead of silently cutting policy.",
    );
  console.log("Context characters:", context.length);
  return ai.interactions.create({
    model: MODEL,
    input: `Context: ${context}\nQuestion: ${question}`,
    system_instruction: "Use only the supplied fictional documentation.",
    generation_config: { max_output_tokens: 300 },
  });
}
const Q = "How much does the Pro plan cost annually?";
console.log("-------- BEFORE — Full document --------");
console.log((await before(Q)).output_text);
console.log("-------- AFTER — Relevant section --------");
console.log((await after(Q)).output_text);
console.log("-------- AFTER — Context budget --------");
console.log((await after_with_budget(Q)).output_text);

// ── WHAT CHANGED ─────────────────────────────────────────────
// BEFORE includes the whole document, even unrelated sections.
// AFTER selects a relevant section and separates evidence from the question.
// The budget prevents oversized context but does not silently truncate an important exception.
// Context position can affect performance; test it rather than assume a universal primacy/recency law.
