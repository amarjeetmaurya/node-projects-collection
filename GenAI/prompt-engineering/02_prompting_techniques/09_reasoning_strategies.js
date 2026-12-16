import { GoogleGenAI } from "@google/genai";
import "dotenv/config";

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
});

const MODEL = "gemini-3.5-flash-lite";

const PROBLEM = `
A SaaS company has:
- 500 customers at $99/month (monthly plan)
- 200 customers at $79/month (annual plan, billed monthly)
- 15% monthly churn on monthly plan, 5% annual churn on annual plan
- CAC of $250 per customer

What is the net new MRR if they acquire 80 new monthly customers next month?
`;

async function before() {
  const answer = await ai.interactions.create({
    model: MODEL,
    input: `Answer: ${PROBLEM}`,
    generation_config: {
      max_output_tokens: 150,
    },
  });
  return answer;
}

// ======================================================

// Keep the source's function name, but request a brief, checkable explanation
// rather than the model's private chain-of-thought.
async function after_cot() {
  const answer = await ai.interactions.create({
    model: MODEL,
    input: `${PROBLEM}
State your assumptions, show a brief calculation, and give the final answer.
Distinguish net new MRR from total ending MRR.
Explain how you convert annual churn to a monthly rate and whether CAC belongs in MRR.
`,
    generation_config: {
      max_output_tokens: 600,
    },
  });
  return answer;
}

async function after_scratchpad() {
  const answer = await ai.interactions.create({
    model: MODEL,
    input: PROBLEM,
    system_instruction: `
Provide a concise, checkable calculation summary inside <calculation> tags.
State the time-period assumptions, formulas and arithmetic, not private internal reasoning.
Distinguish net new MRR from total ending MRR. Account for the annual churn period.
Put only the final answer inside <answer> tags.
`,
    generation_config: {
      max_output_tokens: 800,
    },
  });
  return answer;
}

// This demonstrates a ReAct-shaped text format only.
// No calculator or external tool is registered or executed in this file.
async function after_react() {
  const REACT_SYSTEM = `
Present a compact calculation using this format:
Plan: <one sentence describing the calculation to perform>
Action: <the formula or ordinary arithmetic calculation>
Observation: <the computed result and its units>
Answer: <the final net new MRR, with total ending MRR separately labelled>

State assumptions needed to align monthly and annual churn.
Do not describe a calculation as an external tool call; no tools are available.
Keep explanations concise and checkable. Do not provide private internal reasoning.
`;

  const answer = await ai.interactions.create({
    model: MODEL,
    input: PROBLEM,
    system_instruction: REACT_SYSTEM,
    generation_config: {
      max_output_tokens: 800,
    },
  });
  return answer;
}

const result1 = await before();
console.log("-------- before - Direct answer -------");
console.log(result1.output_text);

const result2 = await after_cot();
console.log("-------- after - Brief calculation and assumptions -------");
console.log(result2.output_text);

const result3 = await after_scratchpad();
console.log("-------- after - Separate calculation and answer sections -------");
console.log(result3.output_text);

// These tags label visible output. They do not expose a private scratchpad.
const calculation = result3.output_text?.match(/<calculation>([\s\S]*?)<\/calculation>/);
const final_answer = result3.output_text?.match(/<answer>([\s\S]*?)<\/answer>/);

console.log("-------- extracted calculation summary -------");
console.log(calculation?.[1].trim() ?? "Not found");

console.log("-------- extracted final answer -------");
console.log(final_answer?.[1].trim() ?? "Not found");

const result4 = await after_react();
console.log("-------- after - ReAct-style text format (no tools) -------");
console.log(result4.output_text);
