---
name: ag-ui-protocol
description: Work with AG-UI, the open event-based protocol that connects AI agents to user-facing apps (web, mobile, Slack, terminal): its event types, how a run streams, shared state, human in the loop, and how to build or test a simple AG-UI endpoint.
category: AIs & tools
uses: connect-ais-and-tools
---

# AG-UI: agents to apps

## What it is
One two-way stream of typed events between an agent and the app showing it, whatever framework built the
agent (LangGraph, CrewAI, Mastra, Google ADK, Microsoft Agent Framework, Pydantic AI...). It sits next to MCP
(agent to tools) and A2A (agent to agent). Docs: https://docs.ag-ui.com

## How a run flows
The app POSTs a run input (thread id, run id, messages, tools, state, context) to the agent's endpoint; the
agent streams events back, usually as server-sent events.

## Events
- Lifecycle: RUN_STARTED, RUN_FINISHED, RUN_ERROR, STEP_STARTED, STEP_FINISHED
- Text: TEXT_MESSAGE_START, TEXT_MESSAGE_CONTENT (a "delta" of text), TEXT_MESSAGE_END
- Tools: TOOL_CALL_START, TOOL_CALL_ARGS (argument deltas), TOOL_CALL_END, TOOL_CALL_RESULT
- State: STATE_SNAPSHOT, STATE_DELTA (JSON Patch), MESSAGES_SNAPSHOT
- Also activity events, RAW and CUSTOM.
A minimal answer: RUN_STARTED, TEXT_MESSAGE_START, TEXT_MESSAGE_CONTENT (repeated), TEXT_MESSAGE_END,
RUN_FINISHED.

## Patterns
Frontend tools (the app runs a tool the agent asks for), human in the loop (the agent pauses for approval),
shared state, generative UI, sub-agents.

## Build or test
SDKs exist for TypeScript and Python (see the docs for package names). To test an endpoint, Python can POST a
run input and print each event as it streams. Spider's own approval cards are the same idea as human in the loop.
