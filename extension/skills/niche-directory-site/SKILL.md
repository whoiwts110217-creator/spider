---
name: niche-directory-site
description: Build a small niche directory website that grows on its own: find a boring niche from real complaints on Reddit and X, publish one genuinely useful page every night on a Spider schedule, list affiliate and referral programs, and send a monthly money report. Outreach waits for the user.
category: Build & grow
uses: pain-points-to-product, workflow-automation, email-calendar-assistant
---

# Niche directory site that grows nightly

1. Find the niche: search Reddit, X and forums for the same complaint or question again and again ("where do
   I find...", "best X for Y"). Score each niche: search demand, weak existing directories, affiliate or ad
   value, data you can actually check. Pick one.
2. Build the site: a simple static site; Python makes HTML pages from a data file (CSV or JSON). Host it on
   GitHub Pages, Netlify or Cloudflare Pages (the accounts are the user's; logins: ask_user).
   Pages: listings, comparisons, "best X for Y" guides, FAQ.
3. Quality: every page must help (checked facts, sources, a last-checked date). Search engines push down
   mass-produced thin pages: fewer good pages beat many weak ones.
4. One page a night: the user adds a Spider schedule ("every night") with the task "add one page to <site>":
   take the next topic from the list, research, write, check, publish. Publishing waits for the user unless they
   choose "Allow + trust this task".
5. Money: find affiliate and referral programs in the niche (the vendors' own programs, affiliate networks).
   Spider drafts outreach emails; the user approves each one. Spider never signs agreements or speaks for the
   user without their OK.
6. Affiliate links need a clear disclosure on the page (FTC rules).
7. Monthly report (Python): pages published, visits (from the analytics the user connects), clicks, earnings per
   program, next month's plan.
8. Be honest: results vary a lot, and the first months often earn little.
