# LinguaLearn Architecture Overview

LinguaLearn is an AI-powered educational browser extension that helps students understand English educational content in **Bengali**, **Hindi**, and **bilingual** formats.

## High-Level System Architecture

```
+-----------------------------------+       HTTPS / JSON       +------------------------------------+
| Chrome Extension (Manifest V3)    | <----------------------> | FastAPI Backend                    |
| - Popup (React + TS + Tailwind)   |                          | - Modular Routers (/api/v1/*)      |
| - Content Script (DOM extraction) |                          | - Pydantic Schemas & Settings      |
| - Background Service Worker       |                          | - Centralized Error & Logging      |
| - PDF.js (planned PDF parsing)    |                          | - SQLite Database                  |
+-----------------------------------+                          +-----------------+------------------+
                                                                                 |
                                                                                 v (planned AI pipeline)
                                                               +------------------------------------+
                                                               | NLP / ML Services (Upcoming)       |
                                                               | - IndicTrans2 (EN -> BN / HI)      |
                                                               | - spaCy + Sentence Transformers    |
                                                               | - HF Transformers + Scikit-learn   |
                                                               | - NetworkX Knowledge Graph         |
                                                               +------------------------------------+
```

## Foundation Scope

This repository currently establishes the runnable foundation:
- Manifest V3 extension built with Vite, React, TypeScript, and Tailwind CSS.
- FastAPI service with versioned modular routers, Pydantic v2 validation, environment-driven settings, secure extension CORS, structured logging, centralized exception handlers, and SQLite health checks.
- Scaffolded `evaluation/` and `docs/` directories for upcoming NLP benchmarking and architecture documentation.
