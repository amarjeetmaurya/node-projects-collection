/**
 * Lesson 22: Task Decomposition
 * Concept: Have the model propose subtasks, validate dependencies, then execute them.
 * Run from newExperiment: node 05_advanced_prompting/22_task_decomposition.js
 * Source: 05_advanced_prompting/22_task_decomposition.py
 */
import { GoogleGenAI } from "@google/genai";
import "dotenv/config";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
const MODEL = "gemini-3.5-flash-lite";

import * as z from "zod";

const REQUEST =
  "\nWe're launching a new SaaS product for restaurant inventory management.\nCreate a complete go-to-market plan: target audience, positioning, pricing,\nlaunch channels, and 30-day action plan.\n";

const Task = z
  .object({
    id: z.number().int().positive(),
    title: z.string(),
    instruction: z.string(),
    depends_on: z.array(z.number().int().positive()),
  })
  .strict();
const Plan = z.object({ tasks: z.array(Task).min(4).max(6) }).strict();
async function before() {
  return ai.interactions.create({
    model: MODEL,
    input: REQUEST,
    generation_config: { max_output_tokens: 900 },
  });
}
async function decompose(request) {
  const schema = z.toJSONSchema(Plan);
  delete schema.$schema;
  const answer = await ai.interactions.create({
    model: MODEL,
    input: `Plan this task as 4-6 ordered subtasks. Dependencies must refer only to earlier task IDs.\n${request}`,
    response_format: { type: "text", mime_type: "application/json", schema },
    generation_config: { max_output_tokens: 900 },
  });
  if (answer.status !== "completed") throw new Error("Incomplete plan");
  const { tasks } = Plan.parse(JSON.parse(answer.output_text));
  const seen = new Set();
  for (const task of tasks) {
    if (seen.has(task.id) || task.depends_on.some((id) => !seen.has(id)))
      throw new Error("Duplicate ID, forward dependency or cycle");
    seen.add(task.id);
  }
  return tasks;
}
async function execute_subtask(subtask, context) {
  const answer = await ai.interactions.create({
    model: MODEL,
    input: `Work only on this text-planning objective. No external actions.\nTask: ${JSON.stringify(subtask)}\nDependencies: ${JSON.stringify(context)}`,
    generation_config: { max_output_tokens: 700 },
  });
  if (answer.status !== "completed") throw new Error("Incomplete subtask");
  return answer.output_text;
}
async function after() {
  const tasks = await decompose(REQUEST);
  console.log("Plan:", tasks);
  const results = {};
  for (const task of tasks) {
    const context = Object.fromEntries(
      task.depends_on.map((id) => [id, results[id]]),
    );
    results[task.id] = await execute_subtask(task, context);
    console.log(`Task ${task.id} — ${task.title}:`, results[task.id]);
  }
  const answer = await ai.interactions.create({
    model: MODEL,
    input: `Synthesize a coherent go-to-market plan from these draft sections. Label assumptions.\n${JSON.stringify(results)}`,
    generation_config: { max_output_tokens: 1200 },
  });
  return answer;
}
console.log("-------- BEFORE — One-shot plan --------");
console.log((await before()).output_text);
console.log("-------- AFTER — Plan, execute dependencies, synthesize --------");
console.log((await after()).output_text);

// ── WHAT CHANGED ─────────────────────────────────────────────
// The generated plan is itself untrusted output that needs validation.
// Each subtask gets the results it depends on; synthesis combines the sections.
// The loop is bounded to six text-only tasks; a plan cannot invent new tool permissions.
// Decomposition is not automatically dynamic programming or guaranteed better planning.
