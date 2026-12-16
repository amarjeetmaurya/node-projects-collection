/**
 * Lesson 15: Function Calling
 * Concept: Replace a growing if/else router with a local function registry.
 * Run from newExperiment: node 04_tool_calling/15_function_calling.js
 * Source: 04_tool_calling/15_function_calling.py
 */
import { GoogleGenAI } from "@google/genai";
import "dotenv/config";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
const MODEL = "gemini-3.5-flash-lite";

import * as z from "zod";

// BEFORE: every new tool adds another condition to a router.
function bad_router(name, inputs) {
  if (name === "get_date")
    return { date: new Date().toISOString().slice(0, 10) };
  if (name === "add_days") {
    const date = new Date();
    date.setUTCDate(date.getUTCDate() + inputs.days);
    return { date: date.toISOString().slice(0, 10) };
  }
  return { error: "Unknown tool" };
}
// AFTER: one registration adds a declaration, validator, and implementation.
const TOOL_REGISTRY = new Map();
const TOOLS = [];
function tool(name, description, schema, handler) {
  if (TOOL_REGISTRY.has(name)) throw new Error("Duplicate tool name");
  TOOL_REGISTRY.set(name, { schema, handler });
  const parameters = z.toJSONSchema(schema);
  delete parameters.$schema;
  TOOLS.push({ type: "function", name, description, parameters });
}
tool(
  "get_current_date",
  "Return today's UTC date.",
  z.object({}).strict(),
  () => ({ date: new Date().toISOString().slice(0, 10) }),
);
tool(
  "add_days_to_date",
  "Return N days from today in UTC.",
  z.object({ days: z.number().int().min(-3660).max(3660) }).strict(),
  ({ days }) => {
    const date = new Date();
    date.setUTCDate(date.getUTCDate() + days);
    return { date: date.toISOString().slice(0, 10) };
  },
);
tool(
  "format_date",
  "Format an ISO date as long or short human-readable text.",
  z
    .object({
      date: z.iso.date(),
      format: z.enum(["long", "short"]).optional(),
    })
    .strict(),
  ({ date, format = "long" }) => ({
    formatted: new Intl.DateTimeFormat("en-GB", {
      dateStyle: format,
      timeZone: "UTC",
    }).format(new Date(date + "T00:00:00Z")),
  }),
);
function run_tool(name, inputs) {
  const entry = TOOL_REGISTRY.get(name);
  if (!entry) return { error: "Unknown tool" };
  const parsed = entry.schema.safeParse(inputs);
  if (!parsed.success)
    return { error: "Invalid arguments", issues: parsed.error.issues };
  return entry.handler(parsed.data);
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

console.log("Registered tools:", [...TOOL_REGISTRY.keys()]);
await agent_loop(
  "What day of the week will it be in 45 days? Format it as a long date.",
);

// ── WHAT CHANGED ─────────────────────────────────────────────
// JavaScript register calls replace the Python @tool decorator.
// Schema and implementation are registered together; the loop need not change.
// Call run_tool directly to inspect local date behavior without an API request.
// Keep date arithmetic in UTC so timezone boundaries do not shift the date.
