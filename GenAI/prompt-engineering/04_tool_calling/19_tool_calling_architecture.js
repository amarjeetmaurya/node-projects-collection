/**
 * Lesson 19: Tool Calling Architecture
 * Concept: Group related tools without mixing provider protocol into handlers.
 * Run from newExperiment: node 04_tool_calling/19_tool_calling_architecture.js
 * Source: 04_tool_calling/19_tool_calling_architecture.py
 */
import { GoogleGenAI } from "@google/genai";
import "dotenv/config";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
const MODEL = "gemini-3.5-flash-lite";

import * as z from "zod";

// Pattern: ToolKit groups related declarations and handlers in one local class.
class ToolKit {
  constructor(name) {
    this.name = name;
    this.tools = [];
    this.handlers = new Map();
  }
  register(name, description, schema, handler) {
    const parameters = z.toJSONSchema(schema);
    delete parameters.$schema;
    this.tools.push({ type: "function", name, description, parameters });
    this.handlers.set(name, { schema, handler });
  }
  run(name, inputs) {
    const entry = this.handlers.get(name);
    if (!entry) return { error: "Tool not in this toolkit" };
    const args = entry.schema.safeParse(inputs);
    if (!args.success)
      return { error: "Invalid arguments", issues: args.error.issues };
    return entry.handler(args.data);
  }
}
const crm = new ToolKit("CRM");
const billing = new ToolKit("Billing");
const email = z.object({ email: z.email() }).strict();
crm.register(
  "get_customer",
  "Retrieve a synthetic customer profile.",
  email,
  ({ email }) => ({ email, name: "Priya", tier: "enterprise", mocked: true }),
);
crm.register(
  "update_customer_tier",
  "Simulate updating a subscription tier; no real account is modified.",
  z
    .object({
      email: z.email(),
      new_tier: z.enum(["starter", "pro", "enterprise"]),
    })
    .strict(),
  (args) => ({ ...args, mocked: true }),
);
billing.register(
  "get_invoices",
  "Read synthetic recent invoices.",
  email,
  () => ({
    invoices: [{ id: "INV-001", amount_usd: 499, status: "paid" }],
    mocked: true,
  }),
);
billing.register(
  "issue_credit",
  "Simulate a credit. This teaching handler does not move real money.",
  z
    .object({ email: z.email(), amount_usd: z.number().min(1).max(50) })
    .strict(),
  (args) => ({ ...args, mocked: true, credit_id: "CREDIT-DEMO" }),
);
const toolkits = [crm, billing];
const TOOLS = toolkits.flatMap((t) => t.tools);
function run_tool(name, inputs) {
  const toolkit = toolkits.find((t) => t.handlers.has(name));
  return toolkit
    ? toolkit.run(name, inputs)
    : { error: "No toolkit owns this tool" };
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

class Agent {
  constructor(system) {
    this.system = system;
  }
  async chat(message) {
    return agent_loop(message, TOOLS, run_tool, this.system);
  }
}
const agent = new Agent(
  "You are a CRM/billing demo assistant. All records and effects are synthetic; never imply real money moved.",
);
await agent.chat(
  "Look up priya@startup.io, check her invoices, and simulate a $50 credit.",
);

// ── WHAT CHANGED ─────────────────────────────────────────────
// CRM and billing toolkits own their declarations and runtime validators.
// The agent combines toolkits and routes each request to its owner.
// This abstraction is useful when grouping aids ownership; five tools is not a universal threshold.
// The credit handler is a mock; real credit issuance also requires authorization, approval and idempotency.
