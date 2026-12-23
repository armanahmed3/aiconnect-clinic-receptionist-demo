# AI Connect clinic receptionist — demo by Arman Ahmed

Built for TensorPass's **AI Engineer** role, mapped to what the job
description actually asks for. The use case is the one I build for clients —
an AI receptionist for a local business (a fictional dental clinic) — running
on [TensorPass AI Connect](https://github.com/tensorpass/aiconnect), so the
chat answers on each visitor's own AI account and the business pays nothing
per answer.

## How this maps to the role

| Job description | In this repo |
| --- | --- |
| "Own how TensorPass talks to the AI providers… its models, its streaming and its tools" | `src/providers.ts` — one unified event stream over OpenAI-style and Anthropic-style streaming formats, with fragmented tool-call arguments accumulated and parsed |
| "You know the APIs of OpenAI, Anthropic and Google, their streaming formats and their tool calls" | Both wire formats handled and tested against the same conversation (`test/providers.test.ts`) |
| "You ship TypeScript with tests" | TypeScript throughout, `node --test`, **7/7 tests passing**, zero dependencies |
| "You have written an MCP server" | `src/mcp-server.ts` — dependency-free MCP server over stdio (`initialize`, `tools/list`, `tools/call`) exposing the clinic tools |
| "Make the site's tools work well with every model: tool calls, MCP servers and structured answers" | `src/clinic-tools.ts` — JSON-Schema tools (`get_treatment_prices`, `check_availability`, `book_appointment`) with server-side validation and structured results |
| "Grow the test set of our guards against prompt injection" | `src/guard.ts` + `eval/prompt-injection.jsonl` — guard that fences untrusted tool/visitor content as data; eval set scores **8/8** |
| Take-home: "one streaming call with a tool… with its tests" | The streaming normalisers + tool accumulation above, covered by tests |

## Run it

```bash
npm test        # 7 tests
npm run eval    # prompt-injection guard eval: 8/8
npm run mcp     # MCP server on stdio
npm run serve   # clinic page with the AI Connect chat popup
```

Open the served page and use the chat: ask about treatments, prices, Saturday
hours, or book a visit. Visitors connect their own ChatGPT / Claude / Gemini /
OpenRouter account through AI Wallet, or sign in with OpenRouter in the browser.

## Optional: site key

Free answers and TensorPass sign-in need a site key for your domain:

```bash
npx @tensorpass/aiconnect site-key your.domain
```

then add `data-site-key="tpk_..."` to the script tag in `index.html`.

## Notes

- All clinic names, prices and hours are fictional sample data.
- Tool results are fenced as untrusted data before they re-enter the model
  context (`guardUntrustedContent`), so a poisoned tool result cannot issue
  instructions to the model.
- Next for a real client: host the MCP server over HTTPS and pass its address
  to `<aiconnect-chat mcp="...">` so bookings hit live availability, plus
  SMS/WhatsApp confirmation after front-desk approval.
