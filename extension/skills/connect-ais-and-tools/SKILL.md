---
name: connect-ais-and-tools
description: Connect your AIs (ChatGPT, Claude, Gemini) and coding tools (Cursor, Windsurf, VS Code, Claude Code, Cline, Continue, Zed, Warp, Antigravity) to one shared memory or MCP server, such as SeKondBrain / Kemory: one at a time, tell each to remember, bring history across, and check the connection status page.
category: AIs & tools
---

# Connect your AIs and coding tools to one shared memory

Use when the user wants their AIs "on the same page" (what you tell one AI, the others can use), or wants a
coding tool connected to an MCP server. Memory apps like SeKondBrain / Kemory show an "Advanced Connections &
Status" page, a "Set up an AI" wizard and a "Custom MCP Client" setup.

## First: where things stand
Open the app's connections page. Read the status line (for example "1 of 6 connected, 5 not set up") and list
every AI and tool: connected, not set up, coming soon. Report it before changing anything. "Coming soon"
items (like a concept-graph bridge) cannot be connected yet: say so, no workarounds.

## AIs (one at a time, the most used first)
1. Connect: in the app, use "Set up an AI", "Connect AI" or "Magic Click". Magic Click opens each AI's own
   settings and only works in a desktop browser; Spider runs in one, so use it.
   - Claude (claude.ai): Settings, Connectors: add a custom connector with the app's MCP server address.
   - ChatGPT: Settings, Connectors or Apps (custom connectors may need developer mode).
   - AIs without connectors: put the app's instructions into custom instructions / saved info.
   Menus move often: use find and read instead of guessing a path; look when the page is unclear.
2. Tell it to remember: a new chat with the app's "remember" message (or: "From now on, save important facts
   and decisions to <app>, and check it before you answer").
3. Bring history across with the app's import. Exports arrive by email (ChatGPT: Settings, Data controls,
   Export); the user downloads the file, then Spider uploads it on the app's import page. Never upload chat
   history anywhere the user did not choose.
4. Test: tell AI 1 "my test word is pineapple-42", ask AI 2 for the test word.

## Coding tools (MCP settings; check the tool's docs if a place moved)
- Cursor: ~/.cursor/mcp.json or .cursor/mcp.json: {"mcpServers": {"name": {"url": "https://..."}}}
  (or "command" and "args" for a local server). Windsurf: ~/.codeium/windsurf/mcp_config.json, same shape.
- VS Code: .vscode/mcp.json: {"servers": {"name": {"type": "http", "url": "https://..."}}}, or the Command
  Palette "MCP: Add Server". Claude Code: claude mcp add --transport http NAME URL; check: claude mcp list.
- Cline: MCP Servers panel, Configure (cline_mcp_settings.json). Continue: config.yaml, mcpServers.
  Zed: settings.json, "context_servers". Warp: Settings, AI, MCP servers. Antigravity: agent panel menu,
  MCP servers, raw config (mcp_config.json).
- Ollama runs models but is not an MCP client: connect through a client that is (Continue, Cline).
- Edit config files with Python (the user approves the code): back up the file, merge the new server without
  removing others, write it, print it with tokens shown as ***. On Windows ~ is C:\Users\<name>.
- Restart the tool and check its MCP list shows the server connected.
- Tokens are secrets: never in a chat or a skill; ask_user to paste them, or use an environment variable.
- Webhook instead? Note the URL; send a harmless test only if the user agrees.

## Finish
A table: AI or tool | how it is connected | status | what is left. Logins and codes: ask_user.
