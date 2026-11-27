---
name: compare-offers
description: Read an offer's fine print and do the math: plans and pricing pages (Free vs Team vs Enterprise, SSO, seats), business banking and treasury offers (APY vs yield to maturity, FDIC, fees), and 'your savings add up' claims (how much you save per request or per million at each volume, break-even, chart). Never upgrades, signs up or pays.
category: Money
---

# Compare offers: read the fine print, do the math

## Plans and pricing pages
1. Read every tier, including "compare all features" and the monthly / yearly switch: price, billing period,
   per seat or flat, minimum seats, limits, and what only higher plans have (SSO, admin, routing, shared
   spaces, audit logs, "Contact sales").
2. Find the user's current plan on their billing page (for example "Free (personal, forever)").
3. Table: plan | price | limits | key features | good for. Say what an upgrade would change for this user.
4. Watch for trials that turn paid, auto-renewal, cancellation terms, prices that rise after year one.

## Business banking and treasury offers
1. Read every footnote (1, 2, *, dagger): what you must do to get the rate, and that rates change.
2. Two different returns:
   - APY on deposits: bank money, FDIC insured up to $250,000 per depositor, per bank, per ownership category
     (sweep networks spread money over several banks for more cover).
   - Yield / YTM on an investment or treasury account (Treasury bills, money-market funds): NOT FDIC insured,
     not guaranteed, before fees, changes over time. SIPC covers a broker failing, not market losses.
3. Fees: monthly, wires, ACH, foreign exchange, yearly management fee. Net yield = yield - fee.
4. Who can join: business types, country, excluded industries.

## Savings by volume ("your savings add up")
1. Both price lists: per request (or per 1,000 / 1,000,000), tiers, minimums, platform fees, overage.
2. Python: cost(volume) for each, savings at 10K, 100K, 500K, 1M and 5M, and the break-even volume where a
   monthly fee pays for itself. Chart with matplotlib if installed, else an HTML/SVG chart or a table.
3. "Illustrative only" ad charts: check their assumptions against the real prices.

## Always
Use the user's own numbers (ask_user; never guess money amounts). End with a table, links, and the caveats.
Not financial advice: the user decides. Upgrading, signing up ("work email, Get started") and paying wait for
the user's click.
