import { GoogleGenAI } from "@google/genai";
import "dotenv/config";

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
});

const SYSTEM =
  "You are a senior Python developer. Give direct, accurate answers.";

async function before() {
  const answer = await ai.interactions.create({
    model: "gemini-3.5-flash-lite",
    input: "How do I handle errors in Python?",

    generation_config: {
      max_output_tokens: 500,
    },
    system_instruction: SYSTEM,
  });
  return answer;
}

// ======================================================

async function after() {
  const user_prompt = ` 
Task: Show me how to handle HTTP timeout errors when calling an external API.

Context:
- I'm using the "requests" library
- The API sometimes takes >10 seconds to respond
- This runs in a FastAPI background task — exceptions must be caught, not raised

Constraints:
- Use try/except (not contextlib.suppress)
- Log the error with the "logging" module
- Return a fallback value of None on timeout

Output format: Runnable Python code snippet with inline comments explaining each step.
`;

  const answer = await ai.interactions.create({
    model: "gemini-3.5-flash-lite",
    input: user_prompt,
    system_instruction: SYSTEM,

    generation_config: {
      max_output_tokens: 500,
    },
  });
  return answer;
}

const result1 = await before();
console.log(`-------- before - No system propmt -------`);
console.log(result1.output_text);

const result2 = await after();
console.log(`-------- after - System propmt -------`);
console.log(result2.output_text);
