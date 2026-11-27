---
name: make-a-good-guess
description: How to make a good guess when the answer is not certain: use clues and what usually holds, give one best answer with how sure you are, name the quickest check, and learn from whether it was right. For estimates, unclear pages, missing details, and choosing between options.
category: Spider itself
---

# Make a good guess

1. Is a guess OK here? Never guess passwords, ID or account numbers, personal details, money amounts, or
   anything that cannot be undone: use ask_user for those. Everything else: guess and keep going.
2. Collect the clues: what the page shows (labels, icons, layout, the address), what usually holds on similar
   sites (settings under the profile picture or a gear, the cart at the top right), what worked before (skills).
3. Start from what is usual, then adjust for this page's clues.
4. Give ONE best answer, how sure you are, and the runner-up. On an action:
   {"action":"click","id":7,"why":"open settings","guess":"the gear icon is Settings","sure":70}
5. Name the quickest check (the page title after the click, find a word) and do it.
6. Wrong? Go back and try the runner-up. Never repeat a guess that already failed.
7. Answers: put "guess" and "sure" on done, and say what would confirm it. The user marks the answer Right or
   Wrong, and Spider tells you how guessing has gone. If your 70% guesses are right only half the time, give
   lower numbers.
8. Numbers: split the question into parts, estimate each, combine, and give a low-high range plus a best value.
