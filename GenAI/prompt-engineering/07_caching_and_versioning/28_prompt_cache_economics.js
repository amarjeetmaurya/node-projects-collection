/**
 * Lesson 28: Prompt Cache Economics
 * Concept: Model cache costs using writes, reads, dynamic input, output, and storage.
 * Run from newExperiment: node 07_caching_and_versioning/28_prompt_cache_economics.js
 * Source: 07_caching_and_versioning/28_prompt_cache_economics.py
 */
// Hypothetical prices, not current Gemini or Claude price quotes.
const INPUT_PRICE_PER_M = 1;
const CACHE_WRITE_PER_M = 1.25;
const CACHE_READ_PER_M = 0.1;
const OUTPUT_PRICE_PER_M = 4;
const cost = (tokens, rate) => (tokens / 1_000_000) * rate;
function analyse_caching_scenario({
  stable_tokens,
  variable_tokens,
  output_tokens,
  calls,
  writes = 1,
  storage_cost = 0,
}) {
  if (calls < 1 || writes < 1 || writes > calls)
    throw new Error("Invalid request/write counts");
  const reads = calls - writes;
  const uncached =
    calls *
    (cost(stable_tokens + variable_tokens, INPUT_PRICE_PER_M) +
      cost(output_tokens, OUTPUT_PRICE_PER_M));
  const cached =
    writes * cost(stable_tokens, CACHE_WRITE_PER_M) +
    reads * cost(stable_tokens, CACHE_READ_PER_M) +
    calls *
      (cost(variable_tokens, INPUT_PRICE_PER_M) +
        cost(output_tokens, OUTPUT_PRICE_PER_M)) +
    storage_cost;
  return { uncached, cached, savings: uncached - cached, reads, writes };
}
function is_caching_worth_it({
  stable_tokens,
  reads_per_write,
  storage_cost = 0,
}) {
  const write_premium = cost(
    stable_tokens,
    CACHE_WRITE_PER_M - INPUT_PRICE_PER_M,
  );
  const saving_per_read = cost(
    stable_tokens,
    INPUT_PRICE_PER_M - CACHE_READ_PER_M,
  );
  return reads_per_write * saving_per_read > write_premium + storage_cost;
}
console.log("-------- Hypothetical costs, one cache lifetime --------");
for (const calls of [1, 2, 20])
  console.log({
    calls,
    ...analyse_caching_scenario({
      stable_tokens: 8000,
      variable_tokens: 1000,
      output_tokens: 500,
      calls,
    }),
  });
console.log(
  "Break-even passed:",
  is_caching_worth_it({ stable_tokens: 8000, reads_per_write: 19 }),
);

// ── WHAT CHANGED ─────────────────────────────────────────────
// Daily traffic alone does not determine cache hits; use observed reads and writes.
// Cached totals still include changing input and generated output.
// A 90% read discount does not mean 90% savings on the full request.
// This script is local arithmetic and needs no Gemini key or model call.
