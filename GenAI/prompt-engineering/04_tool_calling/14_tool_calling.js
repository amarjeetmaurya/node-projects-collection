/**
 * Lesson 14: Tool Calling
 * Concept: Connect a declared function to a model request and send the result back.
 * Run from newExperiment: node 04_tool_calling/14_tool_calling.js
 * Source: 04_tool_calling/14_tool_calling.py
 */
import { GoogleGenAI } from "@google/genai";
import "dotenv/config";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
const MODEL = "gemini-3.5-flash-lite";

async function before() {
  return ai.interactions.create({
    model: MODEL,
    input: "What is the weather in Mumbai right now?",
    generation_config: { max_output_tokens: 250 },
  });
}
const TOOLS = [
  {
    type: "function",
    name: "get_weather",
    description:
      "Read synthetic weather for a city. This demo does not fetch live weather.",
    parameters: {
      type: "object",
      properties: {
        city: { type: "string" },
        unit: { type: "string", enum: ["celsius", "fahrenheit"] },
      },
      required: ["city"],
      additionalProperties: false,
    },
  },
];
// Mock implementation: the tool call is real JavaScript, the weather is a fixture.
function get_weather(city, unit = "celsius") {
  const data = {
    Mumbai: { temp: 31, condition: "Humid", humidity: 78 },
    London: { temp: 14, condition: "Overcast", humidity: 85 },
  }[city];
  if (!data) return { error: "No fixture for this city" };
  return {
    city,
    temperature: unit === "celsius" ? data.temp : (data.temp * 9) / 5 + 32,
    unit,
    condition: data.condition,
    humidity: data.humidity,
    source: "synthetic fixture",
  };
}
function run_tool(name, inputs) {
  if (name !== "get_weather") return { error: "Unknown tool" };
  if (
    typeof inputs.city !== "string" ||
    (inputs.unit && !["celsius", "fahrenheit"].includes(inputs.unit))
  )
    return { error: "Invalid arguments" };
  return get_weather(inputs.city, inputs.unit);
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
  return agent_loop(
    "What is the weather in Mumbai? State whether the tool data is live or synthetic.",
  );
}
console.log("-------- BEFORE — No weather tool --------");
console.log((await before()).output_text);
console.log("-------- AFTER — JavaScript tool execution --------");
await after();

// ── WHAT CHANGED ─────────────────────────────────────────────
// 1. Gemini returns function_call steps with a name, ID and arguments.
// 2. Your code invokes the local handler; the model has not executed it itself.
// 3. Send function_result with the matching call_id and preserve provider history.
// 4. Continue so the model can use the returned evidence.
// One tool often needs two model requests, but multi-step workflows can need more.
