import { test } from "node:test";
import assert from "node:assert/strict";
import {
  parseSseLine,
  normaliseOpenAiStream,
  normaliseAnthropicStream,
} from "../src/providers.ts";

test("parseSseLine reads data payloads and skips keep-alives", () => {
  assert.deepEqual(parseSseLine('data: {"a":1}'), { a: 1 });
  assert.equal(parseSseLine("data: [DONE]"), null);
  assert.equal(parseSseLine(": keep-alive"), null);
  assert.equal(parseSseLine("data: not-json"), null);
});

test("OpenAI stream: text deltas and fragmented tool-call arguments", () => {
  const chunks = [
    { choices: [{ delta: { content: "Let me check " }, finish_reason: null }] },
    { choices: [{ delta: { content: "Saturday." }, finish_reason: null }] },
    {
      choices: [
        {
          delta: {
            tool_calls: [
              { index: 0, id: "call_1", function: { name: "check_availability", arguments: '{"da' } },
            ],
          },
          finish_reason: null,
        },
      ],
    },
    {
      choices: [
        {
          delta: { tool_calls: [{ index: 0, function: { arguments: 'y":"saturday"}' } }] },
          finish_reason: null,
        },
      ],
    },
    { choices: [{ delta: {}, finish_reason: "tool_calls" }] },
  ];
  assert.deepEqual([...normaliseOpenAiStream(chunks)], [
    { type: "text", delta: "Let me check " },
    { type: "text", delta: "Saturday." },
    {
      type: "tool_call",
      id: "call_1",
      name: "check_availability",
      args: { day: "saturday" },
    },
    { type: "done", stopReason: "tool_calls" },
  ]);
});

test("Anthropic stream: same conversation, same unified events", () => {
  const events = [
    { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "Let me check Saturday." } },
    {
      type: "content_block_start",
      index: 1,
      content_block: { type: "tool_use", id: "toolu_1", name: "check_availability" },
    },
    { type: "content_block_delta", index: 1, delta: { type: "input_json_delta", partial_json: '{"day":' } },
    { type: "content_block_delta", index: 1, delta: { type: "input_json_delta", partial_json: '"saturday"}' } },
    { type: "content_block_stop", index: 1 },
    { type: "message_stop" },
  ];
  assert.deepEqual([...normaliseAnthropicStream(events)], [
    { type: "text", delta: "Let me check Saturday." },
    {
      type: "tool_call",
      id: "toolu_1",
      name: "check_availability",
      args: { day: "saturday" },
    },
    { type: "done", stopReason: "end_turn" },
  ]);
});
