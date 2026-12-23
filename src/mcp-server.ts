/**
 * A minimal MCP (Model Context Protocol) server over stdio, no dependencies.
 *
 * The role requires: "You have written an MCP server" and "Make the site's
 * tools work well with every model: tool calls, MCP servers and structured
 * answers." This server exposes the clinic tools so an AI Connect chat (or
 * Claude/ChatGPT via the TensorPass connector) can call them.
 *
 * Run:  node src/mcp-server.ts
 * Speak newline-delimited JSON-RPC 2.0: initialize, tools/list, tools/call.
 */
import { createInterface } from "node:readline";
import { TOOLS, callTool } from "./clinic-tools.ts";
import { guardUntrustedContent } from "./guard.ts";

export function handleMessage(message: any): any | null {
  const { id, method, params } = message ?? {};
  const reply = (result: unknown) => ({ jsonrpc: "2.0", id, result });
  const error = (code: number, text: string) => ({
    jsonrpc: "2.0",
    id,
    error: { code, message: text },
  });

  switch (method) {
    case "initialize":
      return reply({
        protocolVersion: params?.protocolVersion ?? "2024-11-05",
        capabilities: { tools: {} },
        serverInfo: { name: "brightsmile-clinic", version: "0.1.0" },
      });
    case "notifications/initialized":
      return null;
    case "tools/list":
      return reply({ tools: TOOLS });
    case "tools/call": {
      try {
        const result = callTool(params?.name, params?.arguments ?? {});
        // Tool output is untrusted data for the model: fence it.
        const guarded = guardUntrustedContent(JSON.stringify(result), "clinic-tool");
        return reply({
          content: [{ type: "text", text: guarded.fenced }],
          structuredContent: result,
          isError: false,
        });
      } catch (err) {
        return reply({
          content: [{ type: "text", text: String((err as Error).message) }],
          isError: true,
        });
      }
    }
    default:
      return id === undefined ? null : error(-32601, `Method not found: ${method}`);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const rl = createInterface({ input: process.stdin });
  rl.on("line", (line) => {
    if (!line.trim()) return;
    let message: unknown;
    try {
      message = JSON.parse(line);
    } catch {
      return;
    }
    const response = handleMessage(message);
    if (response) process.stdout.write(JSON.stringify(response) + "\n");
  });
}
