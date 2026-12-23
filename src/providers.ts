/**
 * Unified streaming layer over AI providers.
 *
 * TensorPass's AI Engineer role owns "how TensorPass talks to the AI
 * providers" — each account answering well "with its models, its streaming
 * and its tools". This module is a small, tested slice of that job: it
 * normalises the two dominant streaming wire formats (OpenAI-style SSE
 * chunks and Anthropic-style events) into one event stream, and accumulates
 * streamed tool-call argument fragments into complete tool calls.
 */

export type StreamEvent =
  | { type: "text"; delta: string }
  | { type: "tool_call"; id: string; name: string; args: Record<string, unknown> }
  | { type: "done"; stopReason: string | null };

/** Parse one Server-Sent Events line into its JSON payload, or null. */
export function parseSseLine(line: string): unknown | null {
  const trimmed = line.trim();
  if (!trimmed.startsWith("data:")) return null;
  const payload = trimmed.slice("data:".length).trim();
  if (!payload || payload === "[DONE]") return null;
  try {
    return JSON.parse(payload);
  } catch {
    return null;
  }
}

interface PendingToolCall {
  id: string;
  name: string;
  argsJson: string;
}

/**
 * Normalise an OpenAI-style chat-completions stream.
 * Tool calls arrive as fragments: id/name first, then argument JSON in
 * pieces that must be concatenated before parsing.
 */
export function* normaliseOpenAiStream(chunks: Iterable<any>): Generator<StreamEvent> {
  const pending = new Map<number, PendingToolCall>();
  for (const chunk of chunks) {
    const choice = chunk?.choices?.[0];
    if (!choice) continue;
    const delta = choice.delta ?? {};
    if (typeof delta.content === "string" && delta.content) {
      yield { type: "text", delta: delta.content };
    }
    for (const call of delta.tool_calls ?? []) {
      const index = call.index ?? 0;
      const entry = pending.get(index) ?? { id: "", name: "", argsJson: "" };
      if (call.id) entry.id = call.id;
      if (call.function?.name) entry.name += call.function.name;
      if (call.function?.arguments) entry.argsJson += call.function.arguments;
      pending.set(index, entry);
    }
    if (choice.finish_reason) {
      for (const entry of pending.values()) {
        yield {
          type: "tool_call",
          id: entry.id,
          name: entry.name,
          args: entry.argsJson ? JSON.parse(entry.argsJson) : {},
        };
      }
      pending.clear();
      yield { type: "done", stopReason: choice.finish_reason };
    }
  }
}

/**
 * Normalise an Anthropic-style messages stream.
 * Text arrives as content_block_delta/text_delta; tool use arrives as a
 * content_block_start (tool_use) followed by input_json_delta fragments.
 */
export function* normaliseAnthropicStream(events: Iterable<any>): Generator<StreamEvent> {
  const pending = new Map<number, PendingToolCall>();
  for (const event of events) {
    if (event?.type === "content_block_start" && event.content_block?.type === "tool_use") {
      pending.set(event.index ?? 0, {
        id: event.content_block.id ?? "",
        name: event.content_block.name ?? "",
        argsJson: "",
      });
    } else if (event?.type === "content_block_delta") {
      const delta = event.delta ?? {};
      if (delta.type === "text_delta" && delta.text) {
        yield { type: "text", delta: delta.text };
      } else if (delta.type === "input_json_delta") {
        const entry = pending.get(event.index ?? 0);
        if (entry) entry.argsJson += delta.partial_json ?? "";
      }
    } else if (event?.type === "content_block_stop") {
      const entry = pending.get(event.index ?? 0);
      if (entry) {
        yield {
          type: "tool_call",
          id: entry.id,
          name: entry.name,
          args: entry.argsJson ? JSON.parse(entry.argsJson) : {},
        };
        pending.delete(event.index ?? 0);
      }
    } else if (event?.type === "message_stop") {
      yield { type: "done", stopReason: "end_turn" };
    }
  }
}
