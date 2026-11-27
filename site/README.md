# SPHERE website

A sphere with the same Spin card as Spider's SPHERE page. With Spider in the same
browser, the two keep the same spin: change it here and SPHERE follows, change it on
SPHERE and this page follows. The top of the page says whether it is linked.

The page is these 4 files: `index.html`, `site.js`, `spin.js`, `site.css`.
`spin.js` is a copy of `extension/lib/spin.js`. Keep them identical (test 69 checks this).

## Open it on this PC

Double-click `serve.py`, or run:

```
python C:\Spider2\site\serve.py
```

Then open http://127.0.0.1:8000 in Edge or Chrome. `serve.py` is `python -m http.server`
that always sends `.js` as JavaScript (on some Windows PCs Python reads `text/plain` for
`.js` from the registry, and the browser then refuses to run the page's code).

## Put it on your own address

Upload the 4 files anywhere that serves static pages. To link it to Spider, add the
address to `content_scripts` > `matches` in `extension/manifest.json`, for example
`"https://sphere.example.com/*"`, and click Spider's Reload arrow in edge://extensions.
Spider's bridge (`extension/sphere-bridge.js`) only wakes on a page that has
`<meta name="spider-sphere-site">`, and it only passes the spin, nothing else.

Without Spider, the spin is kept in this browser and shared by its tabs of this site.

## For scripts

`window.sphereSite.spin({ turns: 30, rpm: 20 })`, `sphereSite.stopSpin()`, `sphereSite.spinState()`.
