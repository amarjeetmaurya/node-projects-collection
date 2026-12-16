/**
 * Lesson 16: Tool Schemas And Parameters
 * Concept: Design a narrow argument contract with observable validation.
 * Run from newExperiment: node 04_tool_calling/16_tool_schemas_and_parameters.js
 * Source: 04_tool_calling/16_tool_schemas_and_parameters.py
 */
import { GoogleGenAI } from "@google/genai";
import "dotenv/config";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
const MODEL = "gemini-3.5-flash-lite";

import * as z from "zod";

// BEFORE: vague fields leave their meanings up to the model.
const VAGUE_TOOL = [
  {
    type: "function",
    name: "search_orders",
    description: "Search orders.",
    parameters: {
      type: "object",
      properties: {
        query: { type: "string" },
        filter: { type: "string" },
        limit: { type: "number" },
      },
    },
  },
];
// AFTER: types, bounds and enums explain exactly what the handler accepts.
const OrderArgs = z
  .object({
    status_filter: z.enum([
      "all",
      "pending",
      "shipped",
      "delivered",
      "cancelled",
      "refunded",
    ]),
    limit: z.number().int().min(1).max(50),
    order_id: z
      .string()
      .regex(/^ORD-\d+$/)
      .optional(),
  })
  .strict();
const parameters = z.toJSONSchema(OrderArgs);
delete parameters.$schema;
const PRECISE_TOOL = [
  {
    type: "function",
    name: "search_orders",
    description:
      "Search the authenticated customer's orders. Use for order status/history. status_filter is an enum; limit is 1-50. Optional order_id looks like ORD-12345. Identity comes from the server.",
    parameters,
  },
];
async function call_with_schema(tools, query, label) {
  const answer = await ai.interactions.create({
    model: MODEL,
    input: query,
    tools,
    generation_config: { max_output_tokens: 400 },
  });
  console.log(`-------- ${label} --------`);
  for (const call of (answer.steps || []).filter(
    (step) => step.type === "function_call",
  )) {
    console.log("Tool:", call.name, "Arguments:", call.arguments);
    if (tools === PRECISE_TOOL)
      console.log("Runtime validation:", OrderArgs.safeParse(call.arguments));
  }
  if (answer.output_text) console.log(answer.output_text);
  return answer;
}
const QUERY = "Check my shipped orders, at most five.";
await call_with_schema(VAGUE_TOOL, QUERY, "BEFORE — Vague schema");
await call_with_schema(PRECISE_TOOL, QUERY, "AFTER — Precise schema");

// ── WHAT CHANGED ─────────────────────────────────────────────
// Descriptions explain when to call the tool; types and enums constrain fields.
// Runtime validation still checks the actual proposed arguments.
// A required email in a schema does not authenticate an account; this version leaves identity to server context.
// A JSON Schema default does not itself guarantee a value will be inserted.
