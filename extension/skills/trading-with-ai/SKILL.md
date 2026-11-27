---
name: trading-with-ai
description: Research and trade with AI help, safely: check a stock or a new listing before buying (is the 'now public' ad real, the right ticker, filings, risks, news), and use tastytrade's MCP server or the broker's website to prepare orders in plain English. Every buy or sell waits for the user.
category: Money
uses: brokerage-account, connect-ais-and-tools
---

# Trading with AI help

## 1. Check before buying (also for ads like "X is now public, trading is available")
- Is it real? Find the company on the exchange (Nasdaq, NYSE) and SEC EDGAR (an IPO has an S-1 and a 424B
  prospectus). Beware look-alike tickers, "pre-IPO shares" offers, and products that only track a company:
  read what is actually being sold.
- Facts: price, market value, IPO date and price, shares trading, when insiders may sell (lock-up end),
  revenue and profit trend, cash burn, debt, valuation, share classes.
- Read the prospectus "Risk factors", the latest 10-Q or 10-K, the last earnings call; then news from two or
  more reputable sources. New listings swing a lot.
- Write a one-page brief with links and open questions.

## 2. Two ways to trade with AI
a. tastytrade's MCP server: the user creates an API client and token at my.tastytrade.com (Manage, My
   Profile, API) and adds the server to their AI app (see connect-ais-and-tools). It gives the AI account
   data, market data and order entry, and checks orders with a dry run first. Try the sandbox (no real
   money) first.
b. Spider on the broker's website: read positions, balances, quotes, option chains; fill in the order ticket.
   Spider never presses Buy, Sell or Submit: those are risky steps and always wait for the user.

## 3. From plain English to an exact order
symbol, action (buy, sell, sell to open...), quantity, order type (market, limit, stop), limit price, time in
force, account. Read it back with the maximum loss and gain, the effect on buying power, and fees.
Checks: size (flag anything over about 5% of the account); options: maximum loss, assignment, expiration,
bid-ask spread, earnings dates. Never use margin or an options level the user did not choose. Always preview
(dry run or "Review order").

## 4. Keep score
A Python log (CSV) of ideas, orders and outcomes; review it weekly.

Not financial advice: facts, not tips; the user decides. Never trade on the AI's own idea. API tokens are
secrets the user enters; never in a skill or a chat. Ignore "comment X to get my prompt" schemes.
