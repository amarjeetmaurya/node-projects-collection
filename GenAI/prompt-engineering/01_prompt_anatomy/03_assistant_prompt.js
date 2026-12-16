import { GoogleGenAI } from "@google/genai";
import "dotenv/config";

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
});

const MODEL = "gemini-3.5-flash-lite";
const TASK = "Analyse the risks of deploying AI in healthcare.";

async function before() {
  const answer = await ai.interactions.create({
    model: MODEL,
    input: TASK,
    generation_config: {
      max_output_tokens: 300,
    },
  });
  return answer;
}

// ======================================================

// This is output steering through instructions, not assistant prefilling.
// Asking for JSON does not guarantee schema-valid output.
async function after_force_json() {
  const answer = await ai.interactions.create({
    model: MODEL,
    input:
      'List the top 3 risks of deploying AI in healthcare. ' +
      'Format: {"risks": [{"name": "...", "description": "..."}]}',
    system_instruction:
      "Return ONLY a raw JSON object. Start with { and end with }. " +
      "No markdown, no explanation.",
    generation_config: {
      max_output_tokens: 400,
    },
  });
  return answer;
}

async function after_skip_preamble() {
  const answer = await ai.interactions.create({
    model: MODEL,
    input: `${TASK}\n\nFormat: numbered list starting with '1.'`,
    system_instruction:
      "Start your response directly with the content. " +
      "No introduction, no preamble, no 'Certainly!'",
    generation_config: {
      max_output_tokens: 300,
    },
  });
  return answer;
}

async function after_frame_tone() {
  const answer = await ai.interactions.create({
    model: MODEL,
    input: TASK,
    system_instruction:
      "You analyse software deployment risks from a regulatory compliance perspective. " +
      "Frame the analysis around regulatory and legal risks. " +
      "Begin directly with that framing rather than a general overview.",
    generation_config: {
      max_output_tokens: 300,
    },
  });
  return answer;
}

const result1 = await before();
console.log("-------- before - No output steering -------");
console.log(result1.output_text);

const result2 = await after_force_json();
console.log("-------- after - JSON output instructions -------");
console.log(result2.output_text);

const result3 = await after_skip_preamble();
console.log("-------- after - Skip preamble -------");
console.log(result3.output_text);

const result4 = await after_frame_tone();
console.log("-------- after - Regulatory framing -------");
console.log(result4.output_text);
