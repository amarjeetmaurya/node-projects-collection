/**
 * Lesson 18: Tool Errors And Retries
 * Concept: Handle tool failures without hiding them or retrying forever.
 * Run from newExperiment: node 04_tool_calling/18_tool_errors_and_retries.js
 * Source: 04_tool_calling/18_tool_errors_and_retries.py
 */
import { GoogleGenAI } from "@google/genai";
import "dotenv/config";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
const MODEL = "gemini-3.5-flash-lite";

let call_count = 0;
// Simulated flaky tool: a timeout is transient, an invalid ticker is not.
function flaky_get_stock_price(ticker) {
  call_count++;
  if (ticker !== "AAPL")
    return { ok: false, error: "Invalid ticker", retryable: false };
  if (call_count < 3)
    throw Object.assign(new Error("Upstream timeout"), { retryable: true });
  return {
    ok: true,
    ticker,
    price: 189.5,
    currency: "USD",
    source: "synthetic fixture",
  };
}
const TOOLS = [
  {
    type: "function",
    name: "get_stock_price",
    description: "Read a synthetic AAPL quote. Not live market data.",
    parameters: {
      type: "object",
      properties: { ticker: { type: "string" } },
      required: ["ticker"],
      additionalProperties: false,
    },
  },
];
async function before() {
  call_count = 0;
  return flaky_get_stock_price("AAPL");
}
async function run_tool(name, inputs) {
  if (name !== "get_stock_price" || typeof inputs.ticker !== "string")
    return {
      ok: false,
      error: "Unknown tool or invalid arguments",
      retryable: false,
    };
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      return flaky_get_stock_price(inputs.ticker);
    } catch (error) {
      console.log(`Attempt ${attempt}:`, error.message);
      if (!error.retryable || attempt === 3)
        return { ok: false, error: error.message, retryable: false };
      await new Promise((resolve) =>
        setTimeout(resolve, 50 * 2 ** (attempt - 1)),
      );
    }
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

async function after() {
  call_count = 0;
  return agent_loop(
    "What is the synthetic AAPL stock quote? Report errors honestly; do not keep retrying a non-retryable result.",
  );
}
console.log("-------- BEFORE — Unhandled timeout --------");
try {
  console.log(await before());
} catch (error) {
  console.log("Failed:", error.message);
}
console.log("-------- AFTER — Bounded transient retry and feedback --------");
await after();

// ── WHAT CHANGED ─────────────────────────────────────────────
// try/catch turns exhausted tool failures into structured function_result data.
// Only transient errors get bounded backoff. Invalid input needs correction, not blind retry.
// After a successful tool call, continue the model loop so it can produce its final answer.
// SDK retries are disabled in the loop to avoid multiplying hidden retry layers.
