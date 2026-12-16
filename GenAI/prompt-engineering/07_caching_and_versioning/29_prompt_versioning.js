/**
 * Lesson 29: Prompt Versioning
 * Concept: Track prompt content as immutable versions and select an earlier version explicitly.
 * Run from newExperiment: node 07_caching_and_versioning/29_prompt_versioning.js
 * Source: 07_caching_and_versioning/29_prompt_versioning.py
 */
import { GoogleGenAI } from "@google/genai";
import "dotenv/config";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
const MODEL = "gemini-3.5-flash-lite";

import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
const PROMPTS_DIR = new URL("./prompts/", import.meta.url);
// File-based versioning: immutable content versions plus an explicit latest pointer.
class PromptRegistry {
  async save(name, system, notes = "") {
    if (!/^[a-z0-9_-]+$/i.test(name)) throw new Error("Invalid prompt name");
    await mkdir(PROMPTS_DIR, { recursive: true });
    const version = createHash("sha256")
      .update(system)
      .digest("hex")
      .slice(0, 16);
    const record = {
      name,
      version,
      system,
      notes,
      created_at: new Date().toISOString(),
    };
    const file = new URL(`${name}-${version}.json`, PROMPTS_DIR);
    try {
      await writeFile(file, JSON.stringify(record, null, 2), { flag: "wx" });
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
    }
    await writeFile(
      new URL(`${name}-latest.json`, PROMPTS_DIR),
      JSON.stringify({ version }),
    );
    return version;
  }
  async load(name, version = "latest") {
    if (!/^[a-z0-9_-]+$/i.test(name)) throw new Error("Invalid prompt name");
    if (version === "latest")
      version = JSON.parse(
        await readFile(new URL(`${name}-latest.json`, PROMPTS_DIR), "utf8"),
      ).version;
    if (!/^[a-f0-9]{16}$/.test(version)) throw new Error("Invalid version");
    return JSON.parse(
      await readFile(new URL(`${name}-${version}.json`, PROMPTS_DIR), "utf8"),
    );
  }
  async compare(name, a, b) {
    return {
      before: (await this.load(name, a)).system,
      after: (await this.load(name, b)).system,
    };
  }
}
async function demo() {
  const registry = new PromptRegistry();
  const v1 = await registry.save("support", "Help customers.", "Initial draft");
  const v2 = await registry.save(
    "support",
    "Help with CloudBase billing. Ask for missing facts. Do not promise refunds.",
    "Added scope and grounding",
  );
  console.log("Versions:", v1, v2);
  console.log("Compare:", await registry.compare("support", v1, v2));
  const selected = await registry.load("support", v1); // Explicit rollback selection.
  const answer = await ai.interactions.create({
    model: MODEL,
    input: "Where can I find invoices?",
    system_instruction: selected.system,
    generation_config: { max_output_tokens: 250 },
  });
  console.log(
    "Selected prompt version:",
    selected.version,
    "Reply:",
    answer.output_text,
  );
}
await demo();

// ── WHAT CHANGED ─────────────────────────────────────────────
// Content hashes identify versions; existing version files are not overwritten.
// A latest pointer is separate from immutable version content.
// compare displays before/after text; load(version) supports rollback selection.
// This small local registry is not a concurrent multi-user deployment service.
// The script writes only its own prompts directory next to this file.
