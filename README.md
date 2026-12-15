# Vectra — In-Memory RAG Workspace

A full-stack, session-isolated Retrieval-Augmented Generation (RAG) web application built with **React + TypeScript + Tailwind CSS + Framer Motion** and **FastAPI + FAISS + SentenceTransformers + Groq**.

All uploaded files, folders, and extracted website contents are processed and indexed **strictly in RAM** — no database or persistent disk storage is used for user sessions.

## Architecture

- **Backend (`src/`, `server.py`)**:
  - `src/data_loader.py`: In-memory parsing (`BytesIO` / `pymupdf` / `python-docx` / `openpyxl` / `BeautifulSoup`) for PDF, TXT, MD, CSV, XLSX, DOCX, JSON, and public URLs (with SSRF protection and size limits).
  - `src/embeddings.py`: `RecursiveCharacterTextSplitter` + `SentenceTransformer` (`all-MiniLM-L6-v2`, 384-dim).
  - `src/vector_store.py`: Session-isolated in-memory `faiss.IndexFlatL2` (`persis_dir=None`) with per-source removal.
  - `server.py`: FastAPI NDJSON streaming endpoints for 7-stage ingestion events and real-time Groq token streaming.
- **Frontend (`frontend/`)**:
  - Three-panel workspace: **Knowledge Workspace** (left), **AI Conversation** with Markdown & syntax-highlighted code blocks (center), and **RAG Intelligence Panel** (right).
  - Light & dark modes, Framer Motion transitions (`prefers-reduced-motion` aware), smart auto-scroll, and expandable source inspection.

## Setup & Running

### 1. Environment Variables
Copy `.env.example` to `.env` and add your Groq API key:
```bash
cp .env.example .env
```

### 2. Backend Dependencies
Using `uv` (recommended):
```bash
uv sync
```
Or `pip`:
```bash
pip install -r requirements.txt
```

### 3. Frontend Build
```bash
cd frontend
npm install
npm run build
cd ..
```

### 4. Start the Application
```bash
.venv/bin/uvicorn server:app --host 127.0.0.1 --port 8000
```
Open **http://127.0.0.1:8000** in your browser.
