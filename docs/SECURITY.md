# SECURITY.md: review notes (updated with Block 6 work)

This is our own review, not an outside audit. It lists what is protected, how it is tested, and what is still open.

## What is protected, and how it is checked
| Area | Protection | Checked by |
|---|---|---|
| Data between users | Row level security on every table, forced; users only read their own rows; builds, events, ledger, artifacts have no user write access | `npm run test:db` (about 130 assertions: user A cannot see or change user B's data, anonymous sees nothing) |
| Credits | Atomic reserve and settle in the database, one settlement per build, append-only ledger, refund on every non-success end, a build whose version cannot be saved is refunded | database tests and runner tests |
| Server key use | The Supabase secret key is used only in `src/server/db/admin.ts`; its database role has minimal column and function grants | `0004` and `0005` migrations, database tests |
| Keys in the browser | No server key name or key-looking text in the browser bundle | `npm run bundle-scan` after every build |
| Keys in the repo | Secret scan on every commit and in `npm run check` | `scripts/secret-scan.sh` |
| Keys in logs | Everything stored or logged from builds, sandboxes and model calls is scrubbed and size-capped; provider errors never contain the key | unit tests (`scrub`, `daytona`, `ai`) |
| Model-written code | Runs only inside the isolated sandbox, with no environment variables from us; installs run with scripts disabled; files may only be written under `src/`, `public/` and `index.html`; the dependency list cannot change; path, count and size caps | unit tests (`paths`, `ai`, `advance`) |
| Preview of model-written code | Shown only inside an iframe with an opaque origin (no same-origin, no top navigation, no downloads) and a strict content security policy (no other scripts or frames, no form posts, https-only network); it cannot read our page, cookies or storage; a localStorage stand-in keeps normal apps working; only the version's owner can load the page | unit tests (`preview`) and a real-browser check (`tests/e2e/preview.cjs`) |
| Chat assistant | It can only PROPOSE a build: the server stores a proposal and the person's own button press (which shows the cost) is the only thing that starts a build; the server re-checks the proposal belongs to that project and is still pending; messages are written only by the server, so assistant answers and proposals cannot be forged; chat is rate-limited (6 a minute, 40 an hour), capped per message and per project | unit, database and end-to-end tests (`chat`) |
| Prompt injection | The idea, change requests and tool logs are fenced as data in every prompt; what a model returns is validated, never executed on our server | unit tests (`ai`) |
| Cost abuse | Per-user rate limits (fails closed), at most 2 running builds per user, 50 projects per user, per-build model budget (tokens and USD), wall-clock limit, sandbox time-to-live | database and unit tests |
| Who may do what | Every user-facing server function requires a signed-in user and, for builds, ownership; the sandbox check page is limited to listed admins; stop only works on your own build | code review, database tests |
| Cross-site requests | Server functions are POST with SameSite cookies (Supabase default) | review |
| XSS | No raw HTML injection anywhere; logs, code and receipts are rendered as text | `grep` for `dangerouslySetInnerHTML` (none) |

## Keys that people paste
| Item | How it is handled | Checked by |
|---|---|---|
| GitHub token (push to GitHub) | Sent once in the request body, used only for the GitHub calls of that push, never stored, logged or returned; the field is cleared right after. Limited to 5 pushes per hour per user. GitHub token shapes are also removed by the log scrubber | unit tests (token never in a result, scrubber), end-to-end test (token not left in the page) |
| Supabase connection | Only the public (anon / publishable) key is accepted. Secret and service keys are refused by the server and again by a database check constraint. Only the server writes the two columns | unit tests, database tests, end-to-end test |

## Published sites
| Item | How it is handled | Checked by |
|---|---|---|
| Model-written code served from our address | The site page is served with `Content-Security-Policy: sandbox allow-scripts allow-forms allow-popups` (no same-origin), and shown in a sandboxed frame inside a page of ours that runs no script. The code gets an opaque origin: no cookies, no storage of ours | unit tests (headers, shell), live check |
| Who can publish | Only the project owner, their current version, through a server function (rate limited, 20 per hour). People cannot write the table | database tests (RLS), unit tests |
| Address rules | 3 to 30 characters, no leading, trailing or double dash, reserved names refused, unique. Enforced in code and again by the database | unit tests, database tests |
| Public reads | Served by the server for an exact address only; unknown or malformed addresses give 404 | live check |

## In-browser preview
| Item | How it is handled | Checked by |
|---|---|---|
| Running model-written code | Never on the server: it is only converted to text there. It runs in the viewer's browser in a sandboxed frame without same-origin, with a strict policy | unit tests (headers, frame) |
| Scripts allowed in the preview | The page's own inline code and exactly two hosts: esm.sh and cdn.jsdelivr.net, pinned versions. No other script source | unit test on the policy |
| Dependence on those hosts | If a host is down the preview shows an error message instead of the app. No integrity hash is possible for esm.sh output, so a compromise of that host would run its code in the preview frame (isolated, no cookies). Self-hosting the libraries removes this | open item |

## Still open (honest list)
- **Published pages can be abused** (for example a fake login page under our address). The sandbox stops it from touching our users' data, but not from deceiving visitors. A report link, moderation and a block list are needed before public launch.
- **Pasted GitHub token travels through our server.** It is not stored, but it does pass through it. A GitHub OAuth app would remove this; until then the form tells people to delete the token afterwards and to give it only the needed permission.
- **Sandbox isolation is the provider's.** We reduce the risk (no secrets inside, no install scripts, time-to-live, only our files) but we have not tested escape attempts ourselves.
- **The preview runs the generated app's scripts in the viewer's browser** (in the isolated frame). It can still make https requests to other sites; it holds no secrets of ours. A malicious idea could build an app that does something unwanted inside that frame; the isolation limits the damage to the frame.
- **No outside penetration test.** Recommended before any public launch.
- **No per-IP limit** for sign-up and login; Supabase's own limits apply. Email confirmation is off for the private beta and must be turned back on before launch.
- **The Supabase secret key is powerful** (it bypasses row rules). It is confined to one file and a short grant list, and can be rotated at any time.
- **Large load has not been tried** (many parallel builds). The Daytona free tier allows about 5 sandboxes at once.
- **The real model and sandbox paths are proven only by unit tests with scripted stand-ins** until the owner's proof builds run.
- Custom domains are intentionally not built (see CLAUDE.md).
