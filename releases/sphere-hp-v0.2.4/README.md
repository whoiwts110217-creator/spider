# Caveman Focus — SPHERE HP v0.2.4 / Spider 4.0.1
**Public engineering checkpoint — December 17, 2026**  
Creator: David Arthur Smith II

This is a source archive of the integrated Windows checkpoint, not a general-availability installer. It contains the native Spider HP source and tests, the original browser Spider 4.0.1 source and helper, SPHERE integration source, Perennial/Life Bringer components, and the version-pinned updater. Mission Control 0.56.0 and Auto Clicker 1.5.25 are existing local dependencies/integrations, not standalone installers in this archive. The ZIP is byte-for-byte the package installed on the owner's HP.

## Download
- [Caveman-Focus-Sphere-HP-Spider4.0.1-Merge-v0.2.4.zip](./Caveman-Focus-Sphere-HP-Spider4.0.1-Merge-v0.2.4.zip)
- SHA-256: `784e865850bd6043aeaea048274c3d13c16822d616a61ba5ea909fb3e1dbac76`

Extract the ZIP to review the included source archives, installer and START-HERE instructions. The updater requires one of the supported existing SPHERE HP baselines and intentionally refuses unsupported or modified installations. It is not a fresh install for an arbitrary Windows PC. The browser engine must be enrolled in the browser separately. Back up your own data before experimenting, use visible STOP controls, and keep only one desktop-input runtime active at a time.

## Acceptance evidence

| Check | Result |
|---|---|
| Native Spider Windows preflight | 331 tests run: 330 passed, 1 skipped |
| Sphere components | 7/7 passed, including Windows file identity |
| Status check-in | 9/9 passed |
| Browser integration | 7/7 passed |
| Merged navigation | 45 feature bubbles verified |
| Windows upgrade | Owner terminal reported SPIDER401_HP_MERGED |
| Browser extension | Chrome 4.0.1 enabled; Edge/Chrome profiles detected |
| Desktop helper | Live ready status; helper 3.0.1, Python 3.15.2 |
| Desktop-to-browser task handoff | Confirmed in separate local and browser ledgers |
| Open Notepad and type “David Rules!” | Completed, reported by owner; no independent final screenshot/receipt supplied |

The included TEST-RESULTS.txt records earlier lab evidence; the table above adds subsequent Windows acceptance evidence. Full end-to-end browser test coverage remains incomplete. The live diagnostic showed a ChatGPT reply retrieval timeout (240 seconds, zero characters captured), a Claude usage limit, and a switch to Gemini. The owner subsequently reported that Notepad opened and contained the requested text. The final AI attribution and exact elapsed completion time have not been independently verified.

## Limits and next milestone
- Improve AI reply detection, speed, reliable failure recovery, and outcome verification.
- Establish a direct, authenticated phone/chat-to-local task path with verifiable receipts; this is not yet demonstrated.
- Native HP Spider and browser Spider remain separate runtimes with separate stop controls. Existing browser profiles, credentials and task queues are not part of this publication.
- Mission Control connectivity needs additional verification; a health check returned HTTP 401.
- No claim of unattended production readiness, security certification, revenue, or formal valuation.
- Source is published for inspection as requested by the creator; no new license grant is asserted. Review existing notices before redistribution.

The original archive is preserved intact. Personal diagnostic reports, screenshots, local profiles, and live account credentials are not attached.
