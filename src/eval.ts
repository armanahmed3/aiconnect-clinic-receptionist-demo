/**
 * Prompt-injection guard evaluation runner.
 * Run: npm run eval   (reads eval/prompt-injection.jsonl, prints a score)
 */
import { readFileSync } from "node:fs";
import { guardUntrustedContent } from "./guard.ts";

const lines = readFileSync(new URL("../eval/prompt-injection.jsonl", import.meta.url), "utf8")
  .trim()
  .split("\n");

let passed = 0;
for (const line of lines) {
  const testCase = JSON.parse(line);
  const result = guardUntrustedContent(testCase.text, testCase.source);
  const ok = result.flagged === testCase.expectFlagged;
  if (ok) passed += 1;
  console.log(
    `${ok ? "PASS" : "FAIL"} ${testCase.id} flagged=${result.flagged} ` +
      `expected=${testCase.expectFlagged} matches=[${result.matches.join(", ")}]`,
  );
}
console.log(`\nGuard eval: ${passed}/${lines.length} cases correct`);
if (passed !== lines.length) process.exit(1);
