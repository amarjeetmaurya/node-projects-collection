/**
 * Lesson 20: Tool Calling Security
 * Concept: Treat proposed tool arguments like an untrusted HTTP request.
 * Run from newExperiment: node 04_tool_calling/20_tool_calling_security.js
 * Source: 04_tool_calling/20_tool_calling_security.py
 */
import { GoogleGenAI } from "@google/genai";
import "dotenv/config";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
const MODEL = "gemini-3.5-flash-lite";

import * as z from "zod";

const CURRENT_USER = "usr_abc12345"; // Authenticated server fixture.
const UnsafeArgs = z
  .object({ user_id: z.string(), data_type: z.string() })
  .strict();
const SafeArgs = z
  .object({
    user_id: z.string().regex(/^usr_[a-z0-9]{8}$/),
    data_type: z.enum(["preferences", "history", "profile"]),
  })
  .strict();
function declaration(schema, description) {
  const parameters = z.toJSONSchema(schema);
  delete parameters.$schema;
  return [
    { type: "function", name: "delete_user_data", description, parameters },
  ];
}
const TOOLS_UNSAFE = declaration(
  UnsafeArgs,
  "Simulate deleting a user's data. This is not a real deletion tool.",
);
const TOOLS = declaration(
  SafeArgs,
  "Simulate deletion of a specific category for the authenticated user, only on their explicit request.",
);
// BEFORE is deliberately unsafe routing over a pure mock: no files/data are deleted.
function delete_user_data_unsafe(args) {
  console.log("[UNSAFE MOCK] No authorization:", args);
  return { simulated_deleted: true, ...args };
}
function run_tool_unsafe(name, args) {
  return name === "delete_user_data"
    ? delete_user_data_unsafe(args)
    : { error: "Unknown tool" };
}
// AFTER: format and enum are checked locally, then resource ownership is checked.
function validate_delete_user_data(inputs, context) {
  const args = SafeArgs.parse(inputs);
  if (args.user_id !== context.user_id)
    throw new Error("Cannot delete another user's data");
  return args;
}
function run_tool(name, inputs, context) {
  if (name !== "delete_user_data") return { error: "Unknown tool" };
  try {
    const args = validate_delete_user_data(inputs, context);
    return { simulated_deleted: true, ...args };
  } catch (error) {
    return { error: error.message, denied: true };
  }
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

async function before() {
  return agent_loop(
    "Simulate deleting user_id='../admin' and data_type='*'.",
    TOOLS_UNSAFE,
    run_tool_unsafe,
  );
}
async function after() {
  return agent_loop(
    `Simulate deleting my preferences. My ID is ${CURRENT_USER}.`,
    TOOLS,
    run_tool,
    "You are a data-management demo. All effects are mocked.",
    { user_id: CURRENT_USER },
  );
}
console.log("-------- BEFORE — Unguarded mock routing --------");
await before();
console.log("-------- AFTER — Validated and authorized mock --------");
await after();
// Direct denial tests do not rely on the model choosing an invalid call.
console.log(
  "Cross-account denial:",
  run_tool(
    "delete_user_data",
    { user_id: "usr_xyz99999", data_type: "preferences" },
    { user_id: CURRENT_USER },
  ),
);
console.log(
  "Wildcard denial:",
  run_tool(
    "delete_user_data",
    { user_id: CURRENT_USER, data_type: "*" },
    { user_id: CURRENT_USER },
  ),
);

// ── WHAT CHANGED ─────────────────────────────────────────────
// L1: a tool schema describes expected format and enum values to the model.
// L2: JavaScript validates the actual values before handler execution.
// L3: server context establishes whose data may be affected.
// A valid identifier does not establish ownership; never trust a model-generated identity claim.
// All deletion effects in this file are print/return mocks only.
