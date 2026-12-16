/**
 * Lesson 23: Prompt Templates
 * Concept: Separate reusable prompt structure from runtime values.
 * Run from newExperiment: node 05_advanced_prompting/23_prompt_templates.js
 * Source: 05_advanced_prompting/23_prompt_templates.py
 */
import { GoogleGenAI } from "@google/genai";
import "dotenv/config";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
const MODEL = "gemini-3.5-flash-lite";

// BEFORE: conditional business text is buried inside the request function.
async function before(customer_name, product, issue, tier) {
  const sla = tier === "enterprise" ? "4 business hours" : "2 business days";
  return ai.interactions.create({
    model: MODEL,
    input: `Draft a support email to ${customer_name} about ${product}: ${issue}. Fictional SLA: ${sla}.`,
    generation_config: { max_output_tokens: 400 },
  });
}
// AFTER: template literals and functions replace Python's Jinja2 dependency.
function build_support_email_prompt({
  customer_name,
  product,
  issue,
  tier,
  compensation = null,
  agent_name = "Aria",
  department = "Support",
}) {
  if (!customer_name || !product || !issue)
    throw new Error("Missing template input");
  if (!["enterprise", "pro", "starter"].includes(tier))
    throw new Error("Unknown tier");
  return `Draft a support email using these fictional details:\n${JSON.stringify({ customer_name, product, issue, tier, compensation, agent_name, department })}\nTone: ${tier === "enterprise" ? "formal and priority-focused" : "friendly and helpful"}.\nFictional response SLA: ${tier === "enterprise" ? "4 business hours" : "2 business days"}.\nLength: 3-4 sentences and a sign-off. Do not claim you executed an account action.`;
}
const PROMPT_LIBRARY = {
  support_email: build_support_email_prompt,
  feature_request: ({
    customer_name,
    product,
    feature_description,
    on_roadmap,
  }) =>
    `Draft a reply to ${customer_name} about ${product}: ${feature_description}. This fictional feature is ${on_roadmap ? "on the roadmap, with no promised date" : "not yet on the roadmap"}.`,
};
function render_prompt(template_name, variables) {
  const template = PROMPT_LIBRARY[template_name];
  if (!template) throw new Error("Unknown prompt template");
  return template(variables);
}
async function after() {
  const prompt = render_prompt("support_email", {
    customer_name: "Amit",
    product: "CloudBase Pro",
    issue: "billing page not loading",
    tier: "enterprise",
  });
  console.log("Rendered prompt:", prompt);
  return ai.interactions.create({
    model: MODEL,
    input: prompt,
    generation_config: { max_output_tokens: 400 },
  });
}
console.log("-------- BEFORE — Inline strings --------");
console.log(
  (
    await before(
      "Amit",
      "CloudBase Pro",
      "billing page not loading",
      "enterprise",
    )
  ).output_text,
);
console.log("-------- AFTER — Named template --------");
console.log((await after()).output_text);
console.log("-------- Render only — No extra API call --------");
console.log(
  render_prompt("feature_request", {
    customer_name: "Sara",
    product: "DataSync",
    feature_description: "CSV export",
    on_roadmap: true,
  }),
);

// ── WHAT CHANGED ─────────────────────────────────────────────
// Template functions replace Jinja2 conditionals and variable substitution.
// A local prompt library gives each template a name; render_prompt is easy to inspect without an API call.
// Validate inputs before rendering. Serialization does not make untrusted text instruction-proof.
// SLA and compensation are fictional fixture values, not real product promises.
