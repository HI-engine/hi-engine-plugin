# HI Engine for Claude

HI Engine is CRO for Shopify from your own AI. This plugin connects Claude to the HI Engine app on your Shopify store. Ask where your store loses sales, and Claude answers from what your shoppers actually did: the funnel by device, pages where shoppers rage-click or stop scrolling, searches that find nothing, and the revenue at stake in your store's currency. Then Claude can draft an A/B test or a shopper survey for you to approve, and read the results.

## What you need

- A Shopify store with the [HI Engine app](https://www.hiengine.ai/hi-engine) installed.
- Claude (claude.ai, the Claude apps or Claude Code).

## Install

**From the Claude directory:** find HI Engine in the directory and add it.

**In Claude Code, from this repository:**

```
/plugin marketplace add HI-engine/hi-engine-plugin
/plugin install hi-engine@hi-engine
```

## Connect your store

1. Start the sign-in. In claude.ai and the Claude apps, select **Connect** on HI Engine. In Claude Code, run `/mcp` and select `hi-engine`.
2. The HI Engine sign-in page opens and asks for a connection code.
3. Open the HI Engine app in your Shopify admin and generate a connection code.
4. Enter the code on the sign-in page. Claude now reads the data of that store, and only that store.

## Skills

| Skill | Ask Claude |
|---|---|
| `cro-review` | "Where is my store losing the most sales right now?" |
| `ab-test` | "Test a free-shipping bar on my product pages." / "Did my hero test win?" |
| `shopper-survey` | "Ask shoppers why they leave the cart page." |
| `weekly-report` | "How did my store do this week?" |

## What this plugin runs, sends and fetches

- **It runs no code on your computer.** The plugin holds four skills (text instructions for Claude), the HI Engine icon, and the address of the HI Engine MCP server.
- **It connects to one server:** `https://mcp.hiengine.ai/mcp`, over HTTPS. You sign in with OAuth and a connection code from your own store. Claude gets a token for that store only.
- **What Claude sends:** the tool calls that your questions need, such as a date range or a page path. HI Engine receives only these calls. It does not receive your other chats or files.
- **What Claude gets back:** analytics of your store, and the state of your tests and surveys.
- **What can change your store:** tests, personalizations, audiences, surveys, dashboards, saved metrics, tracking rules and the usage spend limit. Each of these tools is marked as a write tool, so Claude can ask before it runs one. In the HI Engine app, Settings > AI tool permissions sets which areas AI tools can change:
  - Dashboards, saved metrics and the spend limit are on by default.
  - Tests, personalizations, audiences, surveys and tracking rules are off until you turn them on.
  - A test or a survey goes live only after you approve its launch.

## Privacy and data

HI Engine records how shoppers use your storefront, and respects each shopper's consent choice. The [privacy policy](https://www.hiengine.ai/legal/privacy-policy) says what HI Engine collects, why, how long it keeps the data, and who processes it ([sub-processors](https://www.hiengine.ai/legal/subprocessors)). The [terms of use](https://www.hiengine.ai/legal/terms-of-use) cover the service.

## Support

Contact us at [hiengine.ai/contact](https://www.hiengine.ai/contact).

## ChatGPT and Codex

The same skills and the same server are also packaged for the OpenAI plugin directory. The `openai/` folder holds that package: `plugin.json` (the listing text and the review cases) and `mcp.json` (the server and its OAuth settings). Claude does not read this folder.

To build the package, run:

```
node openai/build.mjs
```

The script checks the package against the OpenAI submission rules and writes `dist/hi-engine-openai.zip`. It needs Node 18 or later and the `zip` command, and it sends nothing over the network. Upload the ZIP at [platform.openai.com/plugins](https://platform.openai.com/plugins).

## License

[MIT](LICENSE)
