import { GoogleGenAI } from "@google/genai";
import "dotenv/config";

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
});

const MODEL = "gemini-3.5-flash-lite";
const TARGET =
  "I've been a customer for 5 years and my account was locked for no reason. This is unacceptable.";

async function before() {
  const answer = await ai.interactions.create({
    model: MODEL,
    input: `Tag this complaint with priority and team: ${TARGET}`,
    generation_config: {
      max_output_tokens: 80,
    },
  });
  return answer;
}

// ======================================================

// Gemini Interactions represents example turns with user_input / model_output.
// These are demonstrations, not actual previous messages from this customer.
const EXAMPLES = [
  {
    type: "user_input",
    content: [{ type: "text", text: "App crashes every time I open the checkout page." }],
  },
  {
    type: "model_output",
    content: [{ type: "text", text: "P1 | Engineering | checkout-crash" }],
  },
  {
    type: "user_input",
    content: [{ type: "text", text: "I was charged twice this month." }],
  },
  {
    type: "model_output",
    content: [{ type: "text", text: "P1 | Billing | duplicate-charge" }],
  },
  {
    type: "user_input",
    content: [{ type: "text", text: "The packaging was a bit dented but product is fine." }],
  },
  {
    type: "model_output",
    content: [{ type: "text", text: "P3 | Logistics | packaging-minor" }],
  },
];

const SYSTEM =
  "Tag customer complaints with: Priority (P1/P2/P3) | Team | slug. " +
  "Use the example labels as this experiment's sample priority convention.";

async function after() {
  const answer = await ai.interactions.create({
    model: MODEL,
    input: [
      ...EXAMPLES,
      { type: "user_input", content: [{ type: "text", text: TARGET }] },
    ],
    system_instruction: SYSTEM,
    generation_config: {
      max_output_tokens: 40,
    },
  });
  return answer;
}

// ======================================================

const EXAMPLE_BANK = {
  billing: ["I was overcharged last month.", "P1 | Billing | overcharge"],
  technical: ["Login button is broken on mobile.", "P1 | Engineering | login-mobile"],
  shipping: ["My order hasn't arrived in 3 weeks.", "P2 | Logistics | late-delivery"],
  account: ["My account was locked without warning.", "P1 | Trust | account-lock"],
};

// A small keyword selector, not embedding similarity or a trained retriever.
function select_examples(user_input, n = 2) {
  const keywords = {
    bill: "billing",
    charge: "billing",
    lock: "account",
    login: "technical",
    crash: "technical",
    ship: "shipping",
    arriv: "shipping",
  };

  const matched = new Set();
  for (const [word, category] of Object.entries(keywords)) {
    if (user_input.toLowerCase().includes(word)) {
      matched.add(category);
    }
  }

  const selected = matched.size
    ? [...matched].slice(0, n)
    : Object.keys(EXAMPLE_BANK).slice(0, n);

  const shots = [];
  for (const category of selected) {
    const [input, output] = EXAMPLE_BANK[category];
    shots.push(
      { type: "user_input", content: [{ type: "text", text: input }] },
      { type: "model_output", content: [{ type: "text", text: output }] },
    );
  }
  return shots;
}

async function after_dynamic() {
  const answer = await ai.interactions.create({
    model: MODEL,
    input: [
      ...select_examples(TARGET),
      { type: "user_input", content: [{ type: "text", text: TARGET }] },
    ],
    system_instruction: SYSTEM,
    generation_config: {
      max_output_tokens: 40,
    },
  });
  return answer;
}

const result1 = await before();
console.log("-------- before - No examples -------");
console.log(result1.output_text);

const result2 = await after();
console.log("-------- after - Static few-shot examples -------");
console.log(result2.output_text);

const result3 = await after_dynamic();
console.log("-------- after - Dynamically selected examples -------");
console.log(result3.output_text);
