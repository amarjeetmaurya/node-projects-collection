/**
 * Lesson 17: Tool Selection
 * Concept: Guide tool selection through distinct names and descriptions.
 * Run from newExperiment: node 04_tool_calling/17_tool_selection.js
 * Source: 04_tool_calling/17_tool_selection.py
 */
import { GoogleGenAI } from "@google/genai";
import "dotenv/config";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
const MODEL = "gemini-3.5-flash-lite";

import * as z from "zod";

const CURRENT_EMAIL = "priya@startup.io"; // Server-authenticated fixture, not a model claim.
const TOOL_MAP = new Map();
const TOOLS = [];
function register(name, description, schema, handler) {
  const parameters = z.toJSONSchema(schema);
  delete parameters.$schema;
  TOOLS.push({ type: "function", name, description, parameters });
  TOOL_MAP.set(name, { schema, handler });
}
register(
  "search_knowledge_base",
  "Use FIRST for product documentation and policy, not private account status.",
  z.object({ query: z.string().min(1) }).strict(),
  () => ({
    source: "mock policy",
    results: [
      {
        title: "Password Reset Guide",
        steps: "Login page → Forgot password → registered email",
      },
    ],
  }),
);
register(
  "lookup_customer_account",
  "Read the current authenticated customer's plan and account status.",
  z.object({}).strict(),
  () => ({ email: CURRENT_EMAIL, plan: "Pro", status: "active", mocked: true }),
);
register(
  "create_support_ticket",
  "Use ONLY when an issue could not be resolved with available information; not for informational questions.",
  z
    .object({
      issue_summary: z.string().min(1),
      priority: z.enum(["low", "medium", "high", "critical"]),
    })
    .strict(),
  (args) => ({
    ticket_id: "TKT-5521",
    email: CURRENT_EMAIL,
    ...args,
    mocked: true,
  }),
);
function run_tool(name, inputs) {
  const entry = TOOL_MAP.get(name);
  if (!entry) return { error: "Unknown tool" };
  const args = entry.schema.safeParse(inputs);
  if (!args.success)
    return { error: "Invalid arguments", issues: args.error.issues };
  return entry.handler(args.data);
}

// The model proposes calls; this JavaScript loop executes local handlers.
// Keep provider steps unchanged, return a result for each call ID, then continue.
async function agent_loop(
  user_message,
  tools = TOOLS,
  handler = run_tool,
  system = "Use the declared tools when needed. Report tool errors honestly. Mock data is not live data.",
  context = {},
) {
  const messages = [
    { type: "user_input", content: [{ type: "text", text: user_message }] },
  ];
  let tool_calls = 0;
  for (let round = 1; round <= 6; round++) {
    const answer = await ai.interactions.create(
      {
        model: MODEL,
        input: messages,
        system_instruction: system,
        tools,
        store: false,
        generation_config: { max_output_tokens: 700 },
      },
      { timeout_ms: 45000, retries: { strategy: "none" } },
    );
    if (!["completed", "requires_action"].includes(answer.status))
      throw new Error(`Model did not complete: ${answer.status}`);
    const calls = (answer.steps || []).filter(
      (step) => step.type === "function_call",
    );
    messages.push(...(answer.steps || []));
    if (!calls.length) {
      if (answer.status !== "completed")
        throw new Error("Unsupported pending action");
      console.log("Final answer:", answer.output_text);
      return answer;
    }
    for (const call of calls) {
      if (++tool_calls > 12) throw new Error("Tool-call budget exhausted");
      console.log(`→ ${call.name}`, call.arguments);
      const result = await handler(call.name, call.arguments, context);
      console.log("←", result);
      messages.push({
        type: "function_result",
        name: call.name,
        call_id: call.id,
        result: [{ type: "text", text: JSON.stringify(result) }],
      });
    }
  }
  throw new Error("Model-turn budget exhausted; task is incomplete");
}

for (const question of [
  "How do I reset my password?",
  "What plan am I on?",
  "My account has been locked for 3 days. Please investigate and open a ticket if needed.",
]) {
  console.log("-------- USER --------", question);
  await agent_loop(
    question,
    TOOLS,
    run_tool,
    "You are a CloudBase support agent. Use the declared tools, respect their scope, and describe mock results as mock results.",
  );
}

// ── WHAT CHANGED ─────────────────────────────────────────────
// Use FIRST supplies ordering guidance; do NOT use for X clarifies exclusions.
// Use ONLY after attempting Y defines a workflow preference, not an authorization gate.
// Inspect selected tools and arguments instead of assuming the final answer proves correct routing.
// Identity is supplied by the application; all handlers return synthetic data.
