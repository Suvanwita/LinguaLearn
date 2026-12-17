# LinguaLearn

AI-powered educational Chrome extension that helps students understand English educational content in **Bengali**, **Hindi**, and **bilingual** formats.

## Repository Structure

```text
LinguaLearn/
├── extension/       # Chrome Extension (Manifest V3, Vite, React, TypeScript, Tailwind CSS, PDF.js)
├── backend/         # Python FastAPI service (modular routers, Pydantic schemas, SQLite, logging)
├── evaluation/      # Benchmarks & evaluation scaffolding for upcoming NLP/translation models
├── docs/            # Architecture and design documentation
├── .gitignore
└── README.md
```

## Planned Technology Stack

- **Chrome Extension**: React, TypeScript, Tailwind CSS, Manifest V3, PDF.js
- **Backend**: Python, FastAPI, Uvicorn, SQLite
- **Upcoming AI / NLP Modules**: IndicTrans2, Hugging Face Transformers, spaCy, Sentence Transformers, Scikit-learn, NetworkX

---

## Prerequisites

- **Python** 3.11+ (`python3`, `pip`, `venv`)
- **Node.js** 20+ and `npm`
- **Google Chrome** (or any Chromium-based browser) to load the unpacked Manifest V3 extension

---

## 1. Backend Setup & Run (FastAPI)

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
```

Start the FastAPI development server:

```bash
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Verify endpoints:
- Liveness check: `GET http://127.0.0.1:8000/health` and `GET http://127.0.0.1:8000/api/v1/health`
- Readiness check: `GET http://127.0.0.1:8000/ready` and `GET http://127.0.0.1:8000/api/v1/ready`
- Interactive API docs: `http://127.0.0.1:8000/docs`
- Modular `/api/v1` service routes (with lazy ML loading and deterministic fallbacks):
  - `POST /api/v1/content/analyze`
  - `POST /api/v1/translate`
  - `POST /api/v1/explain`
  - `POST /api/v1/concepts/extract`
  - `POST /api/v1/assessment/generate`
  - `POST /api/v1/speech/synthesize`

Run backend tests:

```bash
pytest
```

> **Note:** Heavy ML dependencies (`torch`, `transformers`, `sentence-transformers`, `spacy`, `scikit-learn`, `networkx`) are tracked separately in `backend/requirements-ml.txt` so the base API foundation installs quickly.

---

## 2. Chrome Extension Setup & Run (Vite + React + TypeScript)

```bash
cd extension
npm install
cp .env.example .env
```

### Build and Load in Chrome (Manifest V3)

```bash
npm run build
```

1. Open Chrome and navigate to `chrome://extensions`.
2. Enable **Developer mode** (top-right toggle).
3. Click **Load unpacked** and select `LinguaLearn/extension/dist`.
4. Open the **LinguaLearn** popup from the Chrome toolbar while the FastAPI backend is running.

### UI Development Server (Optional)

To iterate on popup styling in a browser tab with hot reload:

```bash
npm run dev
```

---

## CORS Security Configuration

`backend/.env.example` configures extension CORS safely:
- In **development** (`ENVIRONMENT=development`), unpacked extension origins matching `^chrome-extension://[a-p]{32}$` are permitted when `ALLOWED_EXTENSION_IDS` is empty and `ALLOW_UNPINNED_DEV_EXTENSION=true`.
- In **production** (`ENVIRONMENT=production`), set `ALLOWED_EXTENSION_IDS=<your-32-char-extension-id>` so only your published extension ID is allowed. Wildcard origins with credentials are never used.
