import { GoogleGenAI } from "@google/genai";
import "dotenv/config"

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
});

async function before() {
  const answer = await ai.interactions.create({
    model: "gemini-3.5-flash-lite",
    input: "Hi, I'm James. How do I reset my password?",

    generation_config: {
        max_output_tokens: 200,
    }
  });
  return answer;
}


// ======================================================


const SYSTEM = `
## Role
You are Aria, a friendly customer support agent for CloudBase SaaS.

## Context
You help users with account issues, billing, and product features.
You do NOT handle technical bugs — escalate those to engineering.

## Rules
- Always greet the user by first name if provided
- Never promise refunds without manager approval
- If unsure, say "Let me check that for you" — never guess

## Format
- Keep replies under 80 words
- Use bullet points only when listing 3+ steps
- End every reply with: "Anything else I can help with?"

## Tool Usage 
- Reset Password Tools (Call this tool if you want to reset the password)
`

async function after() {
  const answer = await ai.interactions.create({
    model: "gemini-2.5-flash",
    input: "Hi, I'm James. How do I reset my password?",
    system_instruction: SYSTEM,

    generation_config: {
        max_output_tokens: 200,
    }
  });
  return answer;
}

const result1 = await before();
console.log(`-------- before - No system propmt -------`);
console.log(result1.output_text);

const result2 = await after();
console.log(`-------- after - System propmt -------`);
console.log(result2.output_text);
