# VISION.md — long-term goals (after Block 8)

This list is direction, not a promise and not a schedule. **Nothing here is built before Blocks 0 to 8 in ROADMAP.md are finished.** It does not change the block order, and it does not change these decisions:
- Models run only through OpenRouter, on our server. **No user API keys (no BYOK).**
- Generated code runs only in the isolated sandbox.
- Cost is shown before every action, and failed builds are refunded.
- Copy never says "unlimited" and never compares us with other products.

Each item below needs its own design note, tests, resource limits and the owner's go-ahead before work starts.

## 1. Multi-agent builds
Split one build into specialist roles (planner, coder, reviewer, tester, fixer) that hand work to each other, instead of one model doing everything.
- Why: better results on larger projects, and clearer per-step cost.
- Must keep: the 3-round fix cap, one ledger per build, a hard budget the agents cannot exceed together.

## 2. Visual editing
Click an element in the live preview and change it (text, spacing, color, layout) without writing a new prompt. Changes become real code edits in a new version.
- Why: small tweaks should not cost a full build.
- Must keep: every edit is a versioned, reviewable code change; the cost of an edit is shown first.

## 3. Browser automation
Let a build be tested like a person would use it: open the preview in a headless browser inside the sandbox, click through key flows, take screenshots, and report what broke.
- Why: stronger proof than "it compiles", and screenshots on the Build Receipt.
- Must keep: runs only inside the sandbox, with time and size limits, no access to our secrets or other users' data.

## 4. Design engine
A built-in design system layer: tokens, component library and layout rules that generated projects follow, so results look consistent and polished by default (based on the standard in `docs/DESIGN.md`).
- Why: visual quality should not depend on how well the idea was worded.
- Must keep: the user owns the code; the exported project works without our service.

## 5. Custom domains
Let users publish a project on their own domain.
- **This is blocked by a rule in CLAUDE.md** ("Do not rebuild custom domains") because v1 had a critical authorization finding in this area. That rule stays in force until the owner lifts it in writing.
- Before any work: a written security design (domain ownership verification, one owner per hostname, no wildcard side effects, takeover tests) reviewed by the owner.
- The wildcard route `*.gethereo.com/*` belongs to `gethereo-sites` and is never changed.
