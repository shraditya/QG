# QuestionGen v2 — FastAPI + PostgreSQL + React

Rewrite of [QuestionGen v1](https://github.com/shraditya/Question_Bank-) (Flask/SQLite → FastAPI async/PostgreSQL). Same API contract, same React frontend, fully containerized.

## What changed from v1

| Area | v1 (Flask) | v2 (FastAPI) |
|------|-----------|--------------|
| **Framework** | Flask, synchronous | FastAPI, async end-to-end (asyncpg + asyncio) |
| **Database** | SQLite | PostgreSQL (JSONB columns, real indexes) |
| **Code structure** | Monolithic `app.py` (2856 lines) + flat files | Layered: `api/routes/` → `services/` → `repositories/` → `db/models.py` |
| **Migrations** | Manual schema changes | Alembic (auto-run on startup) |
| **Prompt templates** | String constants in Python | Versioned YAML files with Jinja2 `StrictUndefined` |
| **LLM client** | ThreadPoolExecutor | `asyncio.gather` + semaphore |
| **Missing from v1** | — | Diagram/reasoning MCQs (`code_trace`, `flowchart_trace`, `sql_query`, `wireframe_analysis`) — DB columns and services added; quality scorer (5-metric, 0–100); difficulty-scaled enhanced prompts; assignment generation; Mistral provider |
| **ML deps** | Required (torch, sentence-transformers) | Opt-in (`requirements-ml.txt`); default image is lean |
| **Health checks** | None | Container health checks + `/health` endpoint |
| **Similarity** | `EnhancedSimilarityChecker` (ChromaDB + 5 metrics) | `services/similarity.py` — same weighted metrics, `SIMILARITY_BACKEND=lexical` or `embedding` |

All API routes and JSON response shapes are identical to v1 — no frontend changes needed.

## Quick start

### Prerequisites

- Docker + Docker Compose
- llama.cpp server (or equivalent OpenAI-compatible endpoint)

### 1. Start llama.cpp

```bash
llama-server -m path/to/gemma-4-E4B-it-Q5_K_M.gguf \
  --host 127.0.0.1 --port 8000 \
  --n-gpu-layers 20 --ctx-size 8192 --threads 8
```

### 2. Start the stack

```bash
docker compose up -d --build
```

| Service | URL |
|---------|-----|
| Frontend | http://localhost:8506 |
| API | http://localhost:8501 |
| API docs | http://localhost:8501/docs |

The backend reaches llama.cpp via `host.docker.internal:8000` (configured in `.env`; works on Docker Desktop macOS/Windows — on Linux use `--host 0.0.0.0` and the machine's IP).

Migrations run automatically on container start.

### 3. Migrate data from v1 (optional)

```bash
cd backend
python scripts/migrate_sqlite_to_postgres.py \
  --sqlite /path/to/v1/backend/instance/app.db \
  --postgres postgresql+asyncpg://questiongen:questiongen@localhost:5432/questiongen
```

## Development (without Docker)

```bash
# Backend
cd backend
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements-dev.txt
cp ../.env.example .env   # edit DATABASE_URL
uvicorn app.main:app --reload --port 8501

# Frontend
cd ../frontend
npm install
echo "VITE_API_BASE_URL=http://localhost:8501" > .env.local
npm run dev
```

Run tests:
```bash
cd backend
pytest                                    # unit tests
ruff check app tests scripts              # linting
```

## Project structure

```
question-generation-v2/
├── docker-compose.yml       # postgres + backend + frontend
├── .env                     # config (llama.cpp endpoint, credentials)
├── backend/
│   ├── app/
│   │   ├── main.py
│   │   ├── core/config.py             # pydantic-settings
│   │   ├── db/models.py               # SQLAlchemy 2.0 ORM
│   │   ├── schemas/                   # Pydantic request/response
│   │   ├── repositories/              # SQL queries
│   │   ├── services/                  # business logic
│   │   │   ├── generation.py
│   │   │   ├── llm.py                 # OpenAI-compatible client
│   │   │   ├── similarity.py          # dedup scoring
│   │   │   ├── tagging.py             # Groq auto-tagging
│   │   │   ├── diagram.py             # diagram/reasoning MCQs
│   │   │   ├── quality_scorer.py      # 5-metric quality scoring
│   │   │   └── ...
│   │   ├── prompts/templates/         # YAML prompt templates
│   │   └── api/routes/                # endpoints (same paths as v1)
│   ├── scripts/                       # data migration, export, DB check
│   ├── tests/
│   └── alembic/                       # migrations
└── frontend/                          # React SPA (Vite + TS + Tailwind + Shadcn)
```

## Configuration

All via environment (see `.env.example` or `app/core/config.py`):

| Variable | Default | Purpose |
|----------|---------|---------|
| `DATABASE_URL` | `postgresql+asyncpg://...` | PostgreSQL connection |
| `LLAMA_BASE_URL` | `http://host.docker.internal:8000/v1` | llama.cpp endpoint |
| `LLAMA_MODEL` | `gemma-4-E4B-it-Q5_K_M` | Model name |
| `NVIDIA_API_KEY` | — | Cloud LLM fallback |
| `GROQ_API_KEY` | — | Auto-tagging + OCR |
| `MISTRAL_API_KEY` | — | Diagram/reasoning generation |
| `MCQ_BATCH_SIZE` | `5` | Questions per LLM call |
| `SIMILARITY_BACKEND` | `lexical` | `embedding` for semantic scoring |

## Key features

- **MCQ generation** from topics + document context (RAG: chunk → embed → rank)
- **Target mode** — decompose topic → generate per subtopic → accumulate
- **Diagram / reasoning MCQs** — code trace, flowchart trace, SQL query, wireframe analysis
- **Quality scoring** — 5 metrics (correctness, relevance, clarity, difficulty, distractor quality) → 0–100
- **Review workflow** — pending → accept / reject / edit; similarity badges
- **Auto-tagging** — Groq LLM or heuristic fallback
- **Assignments** — theory + coding with time/complexity estimates
- **Deduplication** — 3 levels (intra-batch, cross-batch, vs DB) via lexical or embedding similarity
- **Audit logging** — full history of generate/accept/reject events
- **GLAMS integration** — import/export to external question banks
- **CSV export** — configurable columns
- **OCR** — image text extraction via Groq Vision
