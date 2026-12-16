import { GoogleGenAI } from "@google/genai";
import "dotenv/config";

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
});

const MODEL = "gemini-3.5-flash-lite";
const INPUT =
  "The noise-cancelling headphones work great but the ear cushions wore out after 6 months.";

async function before() {
  const answer = await ai.interactions.create({
    model: MODEL,
    input: `Analyse this review: ${INPUT}`,
    generation_config: {
      max_output_tokens: 100,
    },
  });
  return answer;
}

// ======================================================

const SYSTEM = `
Classify product reviews. Return exactly this format:
Sentiment : <Positive|Negative|Mixed>
Score     : <1-5>
Aspect    : <what the review is mainly about, max 4 words>

Score is your estimated review sentiment score, not a rating supplied by the reviewer.
`;

async function after() {
  const answer = await ai.interactions.create({
    model: MODEL,
    input: INPUT,
    system_instruction: SYSTEM,
    generation_config: {
      max_output_tokens: 80,
    },
  });
  return answer;
}

// Both variants are zero-shot: neither supplies example input/output pairs.
const result1 = await before();
console.log("-------- before - Vague analysis request -------");
console.log(result1.output_text);

const result2 = await after();
console.log("-------- after - Explicit task and format, no examples -------");
console.log(result2.output_text);
