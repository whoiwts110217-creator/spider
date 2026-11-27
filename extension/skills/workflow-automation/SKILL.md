---
name: workflow-automation
description: Design and build an automation workflow, a trigger followed by steps across apps (like Pave or Zapier: a new request updates the CRM, notifies Slack, sends an email, creates a project, records the invoice, files the documents), in the user's automation tool or as a Spider schedule.
category: Build & grow
uses: email-calendar-assistant, connect-ais-and-tools
---

# Build an automation workflow

1. Write the flow before building: the trigger (form, email, new row, a time), each step per app (for example
   Salesforce update, Slack message, Gmail email, Asana project, NetSuite record, Google Drive file), the data
   passed between steps (field by field), branches, what happens on errors, and who approves what.
2. Pick where it runs: the user's automation platform (Pave, Zapier, Make, n8n, Power Automate), built in the
   browser by Spider; or, for simple ones, a Spider schedule plus Python.
3. Build it step by step. Test with test data first; switch it on only after a dry run. Log each run.
4. Steps that send email, post, or move money keep a human approval step at first.
5. Credentials stay inside the automation tool, never in a skill or a chat. Logins: ask_user.
6. Hand over: the flow as a short diagram in text, the connections used, how to pause it.
