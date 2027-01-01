# watchR.ai — Phase by Phase Build Guide
### Start it
```bash
# 1. Edit .env — paste your Gemini API key
# 2. Run:
docker compose up --build
```

### Test — must pass before Phase 1
```bash
curl http://localhost:8000/health
# Expected: {"status":"ok","mongo":"ok","redis":"ok","service":"watchr-api"}
```
✅ **Verified working.**

---

## ◉ PHASE 1 — Scrapers
**Status: 🟡 Partially working — GitHub confirmed, blog scraping unreliable per-site.**

### What's actually confirmed
GitHub scraper, tested against Zomato:
- Correctly auto-detected the GitHub org
- Pulled 30 repos, 23 recent commits, 15 languages
- Ran cleanly with no errors

Blog scraper, tested against the same run:
- Playwright launches correctly (fixed a missing-system-library crash via
  `--with-deps` in the Dockerfile)
- Returned **0 articles** for Zomato's engineering blog despite launching
  successfully — the page's actual HTML structure didn't match the
  scraper's selectors
- This is a known, open limitation — see `trafilatura` swap planned below

### Test it yourself
```bash
curl -X POST "http://localhost:8000/api/analyze/{company}"
curl "http://localhost:8000/api/analyze/{company}/status"
# Watch step_log — articles_scraped may legitimately stay 0
# depending on the target site's structure
```

### Planned fix
Swap hand-written CSS selectors for `trafilatura` (content-extraction
library) to handle a wider range of site structures reliably, instead of
depending on a fixed selector list per company.

---

## ◉ PHASE 2 — RAG Pipeline
**Status: 🟡 Working, but not yet demonstrated on a full real report.**

### What's actually confirmed
- Original setup used `text-embedding-004`, which Google deprecated
  Jan 14, 2026 — every embedding call failed with a `NotFound` error
  until this was caught and fixed
- Fixed by switching to `gemini-embedding-001` (3072-dim, up from 768)
- Also fixed a real bug in the dedup hash: it was hashing only the first
  60 characters of each chunk, which could cause hash collisions or miss
  genuinely updated content — now hashes the full chunk

### Not yet confirmed
A full run producing real embedded chunks and a populated ChromaDB
collection hasn't been observed end-to-end yet with the corrected model —
the last tested run failed at the analysis step before reaching a
confirmed "chunks stored" log line. Re-test and confirm before demoing
this phase.

```bash
docker compose logs worker | grep "Stored"
# Should show something like: "Stored N chunks for {company} [blog]"
# — confirm this actually appears before claiming Phase 2 works end-to-end
```

---

## ◉ PHASE 3 — Agent (LangGraph, full pipeline)
**Status: 🟡 Graph runs end-to-end, but full success not yet confirmed after latest fix.**

### What's actually confirmed
- The full LangGraph flow (`trigger_scrape → await_scrape → analyze_tech
  → analyze_hiring → analyze_product → synthesize`) executed all 6 steps
  in one real run
- That run's `analyze_tech` step failed with a `NotFound` error — traced
  to using dated preview model snapshots
  (`gemini-2.5-flash-preview-05-20`, `gemini-2.5-pro-preview-05-06`)
  that Google had since retired
- Fixed by switching to the stable model names (`gemini-2.5-flash`,
  `gemini-2.5-pro`)

### Not yet confirmed
A complete, successful run producing a real report with populated
`tech_signals`, `hiring_signals`, `product_signals`, and
`executive_summary` has not been observed yet after this fix. Re-run
and verify before treating this phase as done.

```bash
curl -X POST "http://localhost:8000/api/analyze/{company}"
curl "http://localhost:8000/api/analyze/{company}/status"
curl "http://localhost:8000/api/analyze/{company}/report"
```

### Known related bug (open issue)
If both blog and GitHub scraping return nothing, the graph currently
still runs all 4 analysis nodes against empty context — wasting API
calls and producing a blank/zeroed report with no explanation. A fix is
in progress: a data-sufficiency check after `await_scrape` that routes
to a lightweight "insufficient data" node instead.

---

## ◉ PHASE 4 — Frontend
**Status: ⏳ Scaffolded, not yet verified running against the live backend.**

Three pages exist in `frontend/src/pages/`: Home, LiveAgent, Report —
all with real implemented UI (search, live step stream, tabbed report
view). None of this has been run and clicked through end-to-end against
the actual backend yet.

```bash
cd frontend
npm install
npm run dev
# Open http://localhost:5173 — this has not yet been tested this session
```

**Before claiming this phase works:** actually run it, trigger an
analysis through the UI, and confirm the LiveAgent and Report pages
render real data from the backend correctly.

---

## ◉ PHASE 5 — Production Deployment
**Status: 🚧 Not started. Plan only, nothing deployed.**

No backend or frontend has been deployed anywhere. Everything runs
locally via Docker Compose. The plan below (Railway + Vercel) is a
future step, not current state.

```bash
# Backend → Railway (planned)
# 1. railway.app → New Project → Deploy from GitHub
# 2. Add environment variables from .env
# 3. Add Redis and MongoDB plugins
# 4. Start command: uvicorn app.main:app --host 0.0.0.0 --port $PORT

# Frontend → Vercel (planned)
# 1. vercel.com → New Project → Import GitHub repo
# 2. Root directory: frontend
# 3. Env var: VITE_API_URL=https://your-railway-url.railway.app
```

---

## Known Open Issues (tracked on GitHub)

- **#4** `enhancement` Multi-company comparison — analyze two startups side by side
- **#6** `bug` Agent runs all analysis nodes even when scraping returns zero data
- Blog scraper reliability across arbitrary sites (not yet a filed issue —
  file one if tracking this formally)

---

## Cost

Built entirely on a single free Gemini API key — no billing enabled at
any point.

| Resource | Free limit |
|---|---|
| Gemini Flash | 250 req/day |
| Gemini Pro | 50 req/day |
| Gemini Embeddings | 1500 req/min |
| GitHub API | 5000 req/hr |

"Gemini Pro" refers to the model name used for final synthesis, not a
paid subscription tier — it's called with the same free key at a lower
daily limit than Flash.