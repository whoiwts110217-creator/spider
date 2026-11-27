---
name: brokerage-account
description: Open a brokerage or investment account (for example tastytrade) or move one from another broker for a 'switch and earn up to $2,000' bonus: explain each question, fill the ordinary fields, hand the SSN, ID and bank numbers to the user, and work out what the bonus is really worth after fees and taxes.
category: Money
uses: compare-offers
---

# Brokerage account: open one, or switch for a bonus

## Opening an account
1. What is needed: legal name, address, date of birth, employment, a photo ID, Social Security number, and a
   bank account for funding. Spider fills only details the user gave or that are already on the page; never
   guess personal details.
2. The user types these themselves: SSN or ITIN, ID numbers, bank account and routing numbers, card numbers,
   passwords, security answers. ask_user: "Please type your SSN into the box on the page, then click Done."
   Why it is asked: brokers must collect it by law for tax reporting and identity checks; the page usually
   says it does not affect the credit score.
3. The questions in plain words: account type (individual, joint, IRA); cash or margin (margin is borrowing:
   more risk, interest); options level (higher means riskier; the lowest is fine to start); experience and
   risk tolerance (answer honestly: it decides what can be traded); "affiliated with a broker-dealer or a
   public company?" (answer truthfully).
4. Agreements: summarize fees, margin interest, arbitration, data sharing.
5. Submitting the application waits for the user's click. Then: ID check, funding, approval email.

## Switching for a bonus
1. Read the promotion terms: bonus tiers, the window, how long money must stay (and the clawback if it leaves
   early), cash or stock bonus, eligible account types, new customers only, promo code, end date.
2. How a move works: an ACATS transfer, started by the NEW broker, takes about a week. Check the old broker's
   fee schedule for its outgoing transfer fee, and whether the new broker pays it back. Some holdings can't
   move (fractional shares, some crypto, some funds) and get sold, which can create taxes.
3. Taxes: bonuses are usually taxable income (reported on a 1099).
4. Python: net value = bonus - fees - tax on the bonus - cost of forced sales, per tier, on the user's own
   amount (ask_user; never guess money amounts).
5. The transfer form moves money: the user submits it.

Not financial advice: present the facts and trade-offs; the user decides.
