import { GoogleGenAI } from "@google/genai";
import "dotenv/config";

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
});

const MODEL = "gemini-3.5-flash-lite";
const QUERY =
  "My subscription was cancelled but I'm still being charged. Fix this immediately.";

const NEGATIVE_SYSTEM = `
Customer support agent rules:
- Don't be rude or dismissive
- Don't promise refunds
- Don't mention competitors
- Don't give long answers
- Don't use jargon
`;

async function before() {
  const answer = await ai.interactions.create({
    model: MODEL,
    input: QUERY,
    system_instruction: NEGATIVE_SYSTEM,
    generation_config: {
      max_output_tokens: 200,
    },
  });
  return answer;
}

// ======================================================

const POSITIVE_SYSTEM = `
You are a calm, professional customer support agent for CloudBase.

Tone  : Empathetic and solution-focused — acknowledge frustration, then help
Length: 3-4 sentences maximum
Scope : Account and billing issues only

When a customer reports a billing error:
1. Acknowledge the issue with empathy
2. Explain that the charge needs to be investigated
3. Give a specific next step, such as asking for the disputed invoice reference

There are no account-management tools in this experiment.
Describe next steps without claiming you have changed the account or opened a ticket.
`;

async function after() {
  const answer = await ai.interactions.create({
    model: MODEL,
    input: QUERY,
    system_instruction: POSITIVE_SYSTEM,
    generation_config: {
      max_output_tokens: 200,
    },
  });
  return answer;
}

const HYBRID_SYSTEM = `${POSITIVE_SYSTEM}
Hard limits (never cross):
- Never promise a refund amount without manager approval
- Never share another customer's account details
`;

async function after_hybrid() {
  const answer = await ai.interactions.create({
    model: MODEL,
    input: QUERY,
    system_instruction: HYBRID_SYSTEM,
    generation_config: {
      max_output_tokens: 200,
    },
  });
  return answer;
}

const result1 = await before();
console.log("-------- before - Negative instructions -------");
console.log(result1.output_text);

const result2 = await after();
console.log("-------- after - Positive instructions -------");
console.log(result2.output_text);

const result3 = await after_hybrid();
console.log("-------- after - Positive guidance with hard limits -------");
console.log(result3.output_text);
