---
name: email-calendar-assistant
description: Help with email and calendar (Gmail inbox, Google Calendar) in the browser: check mail, summarize the inbox, find emails with search operators, draft replies, turn emails into calendar events, and find free time. Sending email and inviting people always wait for the user.
category: AIs & tools
---

# Gmail and Google Calendar helper

## Email (mail.google.com)
- Search with operators: from:, to:, subject:, is:unread, has:attachment, newer_than:7d, older_than:30d,
  label:, in:inbox, and "exact words".
- Inbox summary: for the top unread ones list sender, what they want, any deadline, and a suggested reply.
- Replies: write them and leave them as drafts. Sending is a risky step: it waits for the user's click.
- Never copy email contents into other websites or AIs the user did not choose.

## Calendar (calendar.google.com)
- New event: title, date, start and end time with the time zone, location or video link, description,
  reminders. Adding guests sends them emails: that waits for the user.
- From an email: take the date, time, place and people from the message; ask_user if anything is unclear
  instead of guessing a time.
- Free time: read the week view and list free slots inside working hours; watch for double bookings.

## Logins
Signing in and two-step codes: ask_user.
