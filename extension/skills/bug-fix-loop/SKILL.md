---
name: bug-fix-loop
description: Debug a code project and fix its bugs, errors and crashes automatically: run the tests, linters and the program, read the errors, fix the code in small steps, and repeat until it passes, with each Python run shown to the user first and a backup of every file changed.
category: Build & grow
---

# Bug-fix loop (test, lint, run, fix, repeat)

1. Learn the project: list its files (Python on the folder the user names), find how tests run (pytest,
   npm test...), the linter (ruff, flake8, eslint) and how to start the program.
2. Baseline: run the tests and the linter; keep the output.
3. Loop, at most about 5 rounds:
   - take the first failure, read the error and stack trace, read the code it points to;
   - make the smallest fix; back up the file first (or use git and show git diff);
   - run that test again, then all of them.
   Never delete or weaken a test to make it pass.
4. Run the program with sample input and read its log for errors the tests miss.
5. Finish with: each fix (file, line, why), what still fails, how to undo.
Every Python run shows its code first and waits for the user's OK; nothing is installed unless the task says so.
