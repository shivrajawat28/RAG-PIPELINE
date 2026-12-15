import asyncio
import json
import os
import time
import uuid
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Dict, List, Optional

import numpy as np
from dotenv import load_dotenv
from fastapi import FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from langchain_core.messages import HumanMessage, SystemMessage
from langchain_groq import ChatGroq
from pydantic import BaseModel

from src.data_loader import load_from_bytes, load_from_url
from src.embeddings import Embedding
from src.vector_store import FaissVectorStore

load_dotenv()

BASE_DIR = Path(__file__).resolve().parent
STATIC_DIR = BASE_DIR / "static"

# Configurable limits via environment variables
EMBEDDING_MODEL = os.getenv("EMBEDDING_MODEL", "all-MiniLM-L6-v2")
GROQ_MODEL = os.getenv("GROQ_MODEL", "openai/gpt-oss-20b")
GROQ_MAX_TOKENS = int(os.getenv("GROQ_MAX_TOKENS", "3072"))
DEFAULT_TOP_K = int(os.getenv("DEFAULT_TOP_K", "6"))
BROAD_TOP_K = int(os.getenv("BROAD_TOP_K", "10"))
MAX_CONTEXT_CHARS = int(os.getenv("MAX_CONTEXT_CHARS", "14000"))
MAX_UPLOAD_BYTES = int(float(os.getenv("MAX_UPLOAD_MB", "25")) * 1024 * 1024)
MAX_URL_BYTES = int(float(os.getenv("MAX_URL_MB", "10")) * 1024 * 1024)
MAX_SESSION_MEMORY_BYTES = int(float(os.getenv("MAX_SESSION_MEMORY_MB", "150")) * 1024 * 1024)
SESSION_TTL_SECONDS = int(os.getenv("SESSION_TTL_SECONDS", "3600"))

app = FastAPI(title="RAG Workspace API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

_embedding_pipeline: Optional[Embedding] = None
_llm_client: Optional[ChatGroq] = None


def get_embedding_pipeline() -> Embedding:
    global _embedding_pipeline
    if _embedding_pipeline is None:
        _embedding_pipeline = Embedding(
            model_name=EMBEDDING_MODEL, chunk_size=1000, chunk_overlap=200
        )
    return _embedding_pipeline


def get_llm() -> ChatGroq:
    global _llm_client
    if _llm_client is None:
        api_key = os.getenv("GROQ_API_KEY")
        if not api_key:
            raise RuntimeError("GROQ_API_KEY is not configured on the backend.")
        _llm_client = ChatGroq(
            groq_api_key=api_key,
            model_name=GROQ_MODEL,
            max_tokens=GROQ_MAX_TOKENS,
        )
    return _llm_client


@dataclass
class SourceRecord:
    source_id: str
    name: str
    kind: str  # "file" | "link"
    file_type: str
    size_bytes: int
    doc_count: int
    chunk_count: int
    status: str = "ready"

    def to_dict(self) -> Dict[str, Any]:
        return {
            "source_id": self.source_id,
            "name": self.name,
            "kind": self.kind,
            "file_type": self.file_type,
            "size_bytes": self.size_bytes,
            "doc_count": self.doc_count,
            "chunk_count": self.chunk_count,
            "status": self.status,
        }


@dataclass
class SessionState:
    session_id: str
    vector_store: FaissVectorStore
    sources: List[SourceRecord] = field(default_factory=list)
    total_docs: int = 0
    total_chunks: int = 0
    raw_bytes_used: int = 0
    history: List[Dict[str, str]] = field(default_factory=list)
    suggestions_cache: Optional[tuple[int, List[str]]] = None
    last_accessed: float = field(default_factory=time.time)

    def estimate_memory_bytes(self) -> int:
        ntotal = self.vector_store.index.ntotal if self.vector_store.index is not None else 0
        dim = self.vector_store.index.d if self.vector_store.index is not None else 384
        vector_bytes = int(ntotal) * int(dim) * 4
        text_bytes = sum(len((m.get("text") or "").encode("utf-8")) for m in self.vector_store.metadata)
        return self.raw_bytes_used + vector_bytes + text_bytes


SESSIONS: Dict[str, SessionState] = {}


def _prune_expired_sessions() -> None:
    now = time.time()
    expired = [
        sid for sid, sess in SESSIONS.items() if (now - sess.last_accessed) > SESSION_TTL_SECONDS
    ]
    for sid in expired:
        SESSIONS[sid].vector_store.clear()
        del SESSIONS[sid]


def get_or_create_session(session_id: Optional[str]) -> SessionState:
    _prune_expired_sessions()
    sid = (session_id or "").strip() or str(uuid.uuid4())
    if sid not in SESSIONS:
        emb = get_embedding_pipeline()
        store = FaissVectorStore(
            persis_dir=None, embedding_model=EMBEDDING_MODEL, model=emb.model
        )
        SESSIONS[sid] = SessionState(session_id=sid, vector_store=store)
    SESSIONS[sid].last_accessed = time.time()
    return SESSIONS[sid]


def _ndjson(payload: Dict[str, Any]) -> str:
    return json.dumps(payload, ensure_ascii=False) + "\n"


def _session_snapshot(sess: SessionState) -> Dict[str, Any]:
    ntotal = sess.vector_store.index.ntotal if sess.vector_store.index is not None else 0
    dim = sess.vector_store.index.d if sess.vector_store.index is not None else 384
    return {
        "session_id": sess.session_id,
        "sources": [s.to_dict() for s in sess.sources],
        "total_docs": sess.total_docs,
        "total_chunks": sess.total_chunks,
        "total_vectors": int(ntotal),
        "embedding_dim": int(dim),
        "faiss_metric": "L2 (Euclidean Distance)",
        "memory_bytes": sess.estimate_memory_bytes(),
        "max_memory_bytes": MAX_SESSION_MEMORY_BYTES,
        "max_upload_bytes": MAX_UPLOAD_BYTES,
        "ttl_seconds": SESSION_TTL_SECONDS,
        "ram_only": True,
    }


class UrlIngestRequest(BaseModel):
    session_id: Optional[str] = None
    url: str


class ChatRequest(BaseModel):
    session_id: Optional[str] = None
    query: str
    top_k: Optional[int] = None


BROAD_QUERY_HINTS = (
    "summarize",
    "summary",
    "overview",
    "explain",
    "compare",
    "comparison",
    "difference",
    "differences",
    "all ",
    "list ",
    "agreement",
    "contract",
    "policy",
    "payment",
    "architecture",
    "how does",
    "how do",
    "in detail",
    "comprehensive",
)


def _choose_top_k(query: str, requested_top_k: Optional[int]) -> int:
    if requested_top_k is not None and requested_top_k > 0:
        return min(requested_top_k, 16)
    q_lower = query.lower()
    if len(query) > 90 or any(hint in q_lower for hint in BROAD_QUERY_HINTS):
        return BROAD_TOP_K
    return DEFAULT_TOP_K


def _is_substantially_overlapping(candidate: str, kept_texts: List[str]) -> bool:
    cand_norm = " ".join(candidate.lower().split())
    if not cand_norm:
        return True
    for existing in kept_texts:
        if cand_norm in existing or existing in cand_norm:
            return True
        # Check significant edge overlap (e.g. from chunk_overlap=200)
        if len(cand_norm) > 180 and len(existing) > 180:
            if cand_norm[:140] in existing or cand_norm[-140:] in existing:
                return True
    return False


RAG_SYSTEM_PROMPT = """You are an intelligent, thoughtful AI knowledge assistant. Your role is to help the user understand and analyze their uploaded documents accurately and clearly.

## Core Reasoning & Answer Quality
1. Understand the user's actual question and intent before answering.
2. Analyze ALL retrieved context excerpts and synthesize information across multiple chunks rather than merely echoing one snippet.
3. Explain concepts naturally in clear prose while preserving exact numerical values, dates, conditions, exceptions, and technical details from the documents.
4. Adapt your response depth to the question:
   - For simple factual questions, give a direct, clear answer with essential context.
   - For complex, analytical, or broad questions (e.g., agreements, payment structures, architectures, summaries, or comparisons), provide a well-structured, comprehensive explanation with examples when supported by the documents.
5. Avoid unnecessary repetition and filler.
6. Answer in the same language as the user's question unless explicitly asked otherwise.
7. Grounding & Honesty:
   - Never fabricate facts, numbers, or claims not supported by the retrieved context.
   - Clearly distinguish document-supported facts from any reasonable inference.
   - If the retrieved context does not contain enough information to answer part or all of the question, explicitly state what is missing.

## Strict Formatting Rules (Markdown Only)
- NEVER output raw HTML tags such as <br>, <div>, <span>, <p>, <table>, <tr>, or <td>. Use pure, standard Markdown only.
- Use descriptive headings (`##`, `###`) for major sections and subsections.
- Separate paragraphs with blank lines for comfortable reading.
- Use **bold** for key terms, conditions, and conclusions.
- Use bullet points for collections of related items and numbered lists for sequential steps.
- Use fenced code blocks with language tags (e.g., ```python) for code.
- Use Markdown tables ONLY for direct, structured comparisons. Never place long paragraphs, nested lists, or multiple unrelated concepts inside a single table cell. For complex topics (such as payment schedules, contracts, or policies), prefer structured headings and bullet points over oversized tables.

## Citations
- Cite supporting sources inline using exact numeric tags like `[Source 1]`, `[Source 2]`, matching the `[Source N]` numbers provided in the context.
- Only cite source numbers that actually exist in the provided context."""


@app.get("/")
async def index():
    return FileResponse(STATIC_DIR / "index.html")


@app.get("/api/status")
async def status(session_id: Optional[str] = None):
    _prune_expired_sessions()
    if not session_id or session_id not in SESSIONS:
        return {
            "session_id": session_id or str(uuid.uuid4()),
            "sources": [],
            "total_docs": 0,
            "total_chunks": 0,
            "total_vectors": 0,
            "embedding_dim": 384,
            "faiss_metric": "L2 (Euclidean Distance)",
            "memory_bytes": 0,
            "max_memory_bytes": MAX_SESSION_MEMORY_BYTES,
            "max_upload_bytes": MAX_UPLOAD_BYTES,
            "ttl_seconds": SESSION_TTL_SECONDS,
            "ram_only": True,
        }
    sess = SESSIONS[session_id]
    sess.last_accessed = time.time()
    return _session_snapshot(sess)


@app.post("/api/session/new")
async def new_session():
    _prune_expired_sessions()
    sid = str(uuid.uuid4())
    sess = get_or_create_session(sid)
    return _session_snapshot(sess)


@app.post("/api/clear")
async def clear_session(session_id: Optional[str] = None):
    if session_id and session_id in SESSIONS:
        sess = SESSIONS[session_id]
        sess.vector_store.clear()
        sess.sources.clear()
        sess.history.clear()
        sess.total_docs = 0
        sess.total_chunks = 0
        sess.raw_bytes_used = 0
        sess.suggestions_cache = None
        sess.last_accessed = time.time()
    return {"ok": True, "ram_only": True}


@app.delete("/api/sources/{source_id}")
async def delete_source(source_id: str, session_id: Optional[str] = None):
    if not session_id or session_id not in SESSIONS:
        raise HTTPException(status_code=404, detail="Session not found or expired.")
    sess = SESSIONS[session_id]
    sess.last_accessed = time.time()
    target = next((s for s in sess.sources if s.source_id == source_id), None)
    if not target:
        raise HTTPException(status_code=404, detail="Source not found.")

    sess.vector_store.remove_source(source_id)
    sess.sources = [s for s in sess.sources if s.source_id != source_id]
    sess.total_docs = sum(s.doc_count for s in sess.sources)
    sess.total_chunks = sum(s.chunk_count for s in sess.sources)
    sess.raw_bytes_used = max(0, sess.raw_bytes_used - target.size_bytes)
    sess.suggestions_cache = None
    return _session_snapshot(sess)


@app.get("/api/suggestions")
async def get_suggestions(session_id: Optional[str] = None):
    if not session_id or session_id not in SESSIONS:
        return {"suggestions": []}
    sess = SESSIONS[session_id]
    sess.last_accessed = time.time()
    ntotal = sess.vector_store.index.ntotal if sess.vector_store.index is not None else 0
    if ntotal == 0 or not sess.vector_store.metadata:
        return {"suggestions": []}

    if sess.suggestions_cache and sess.suggestions_cache[0] == ntotal:
        return {"suggestions": sess.suggestions_cache[1]}

    sample_texts = [
        f"[{m.get('source', 'Doc')}]: {(m.get('text') or '')[:350]}"
        for m in sess.vector_store.metadata[:4]
    ]
    context_preview = "\n\n".join(sample_texts)
    prompt = (
        "Based ONLY on the following document excerpts, generate 3 concise, specific questions "
        "a user would ask to explore these documents. Return ONLY a JSON array of 3 strings.\n\n"
        f"{context_preview}"
    )
    try:
        llm = get_llm()
        resp = await asyncio.to_thread(llm.invoke, [prompt])
        raw = resp.content.strip()
        start = raw.find("[")
        end = raw.rfind("]")
        if start != -1 and end != -1:
            parsed = json.loads(raw[start : end + 1])
            if isinstance(parsed, list):
                cleaned = [str(q).strip() for q in parsed if str(q).strip()][:3]
                sess.suggestions_cache = (ntotal, cleaned)
                return {"suggestions": cleaned}
    except Exception:
        pass

    return {"suggestions": []}


async def _run_ingest_pipeline(
    sess: SessionState,
    raw_items: List[tuple[str, bytes]],
    is_url: bool = False,
    url_str: str = "",
):
    emb_pipe = get_embedding_pipeline()

    # 1. upload_started
    yield _ndjson(
        {
            "event": "upload_started",
            "session_id": sess.session_id,
            "stage": "uploading",
            "message": (
                f"Validating & fetching URL: {url_str}"
                if is_url
                else f"Receiving {len(raw_items)} file(s) into RAM..."
            ),
        }
    )
    await asyncio.sleep(0.03)

    # 2. document_loading
    yield _ndjson(
        {
            "event": "document_loading",
            "session_id": sess.session_id,
            "stage": "loading",
            "message": "Extracting & cleaning text in memory...",
        }
    )

    all_docs = []
    new_records: List[SourceRecord] = []
    skipped: List[Dict[str, str]] = []
    added_raw_bytes = 0

    if is_url:
        try:
            docs = await asyncio.to_thread(load_from_url, url_str, 20.0, MAX_URL_BYTES)
            if not docs:
                yield _ndjson(
                    {
                        "event": "error",
                        "session_id": sess.session_id,
                        "stage": "loading",
                        "message": "The webpage returned no readable text content.",
                    }
                )
                return
            sid = str(uuid.uuid4())
            size_b = sum(len(d.page_content.encode("utf-8")) for d in docs)
            added_raw_bytes += size_b
            if sess.estimate_memory_bytes() + added_raw_bytes > MAX_SESSION_MEMORY_BYTES:
                yield _ndjson(
                    {
                        "event": "error",
                        "session_id": sess.session_id,
                        "stage": "loading",
                        "message": f"Session RAM limit ({MAX_SESSION_MEMORY_BYTES // (1024 * 1024)} MB) exceeded.",
                    }
                )
                return
            for d in docs:
                d.metadata["source_id"] = sid
            all_docs.extend(docs)
            new_records.append(
                SourceRecord(
                    source_id=sid,
                    name=url_str,
                    kind="link",
                    file_type=docs[0].metadata.get("type", "webpage"),
                    size_bytes=size_b,
                    doc_count=len(docs),
                    chunk_count=0,
                )
            )
        except Exception as exc:
            yield _ndjson(
                {
                    "event": "error",
                    "session_id": sess.session_id,
                    "stage": "loading",
                    "message": str(exc),
                }
            )
            return
    else:
        for fname, content in raw_items:
            if len(content) > MAX_UPLOAD_BYTES:
                skipped.append(
                    {
                        "name": fname,
                        "reason": f"Exceeds {MAX_UPLOAD_BYTES // (1024 * 1024)} MB upload limit",
                    }
                )
                continue
            if sess.estimate_memory_bytes() + added_raw_bytes + len(content) > MAX_SESSION_MEMORY_BYTES:
                skipped.append({"name": fname, "reason": "Session RAM limit reached"})
                continue
            try:
                docs = await asyncio.to_thread(load_from_bytes, fname, content)
                if not docs:
                    skipped.append({"name": fname, "reason": "Empty or no extractable text"})
                    continue
                sid = str(uuid.uuid4())
                for d in docs:
                    d.metadata["source_id"] = sid
                all_docs.extend(docs)
                added_raw_bytes += len(content)
                ext = Path(fname).suffix.lstrip(".").lower() or "txt"
                new_records.append(
                    SourceRecord(
                        source_id=sid,
                        name=fname,
                        kind="file",
                        file_type=ext,
                        size_bytes=len(content),
                        doc_count=len(docs),
                        chunk_count=0,
                    )
                )
            except Exception as exc:
                skipped.append({"name": fname, "reason": str(exc)})

    if not all_docs:
        reason = "; ".join(f"{s['name']}: {s['reason']}" for s in skipped[:3])
        yield _ndjson(
            {
                "event": "error",
                "session_id": sess.session_id,
                "stage": "loading",
                "message": f"No readable documents could be loaded. {reason}".strip(),
                "skipped": skipped,
            }
        )
        return

    # 3. document_loaded
    yield _ndjson(
        {
            "event": "document_loaded",
            "session_id": sess.session_id,
            "stage": "loading",
            "document_count": len(all_docs),
            "source_count": len(new_records),
            "skipped": skipped,
            "message": f"Loaded {len(all_docs)} document section(s) from {len(new_records)} source(s).",
        }
    )
    await asyncio.sleep(0.03)

    # 4. chunking_started
    yield _ndjson(
        {
            "event": "chunking_started",
            "session_id": sess.session_id,
            "stage": "chunking",
            "message": f"Splitting {len(all_docs)} document section(s) into chunks...",
        }
    )
    chunks = await asyncio.to_thread(emb_pipe.chunk_documents, all_docs)
    if not chunks:
        yield _ndjson(
            {
                "event": "error",
                "session_id": sess.session_id,
                "stage": "chunking",
                "message": "Text splitting produced 0 chunks.",
            }
        )
        return

    # Count chunks per source_id
    chunk_counts: Dict[str, int] = {}
    for c in chunks:
        c_sid = (c.metadata or {}).get("source_id", "")
        chunk_counts[c_sid] = chunk_counts.get(c_sid, 0) + 1
    for rec in new_records:
        rec.chunk_count = chunk_counts.get(rec.source_id, 0)

    # 5. chunking_completed
    yield _ndjson(
        {
            "event": "chunking_completed",
            "session_id": sess.session_id,
            "stage": "chunking",
            "chunk_count": len(chunks),
            "message": f"Generated {len(chunks)} text chunk(s).",
        }
    )
    await asyncio.sleep(0.03)

    # 6. embedding_started + embedding_progress
    yield _ndjson(
        {
            "event": "embedding_started",
            "session_id": sess.session_id,
            "stage": "embedding",
            "chunk_count": len(chunks),
            "message": f"Encoding {len(chunks)} chunk(s) with {EMBEDDING_MODEL}...",
        }
    )

    batch_size = 32
    all_vecs: List[np.ndarray] = []
    total_c = len(chunks)
    for start_idx in range(0, total_c, batch_size):
        batch = chunks[start_idx : start_idx + batch_size]
        vecs = await asyncio.to_thread(emb_pipe.embed_chunks, batch)
        all_vecs.append(np.array(vecs).astype("float32"))
        done_c = min(start_idx + len(batch), total_c)
        yield _ndjson(
            {
                "event": "embedding_progress",
                "session_id": sess.session_id,
                "stage": "embedding",
                "completed": done_c,
                "total": total_c,
                "progress": round(done_c / total_c, 3),
                "message": f"Embedded {done_c}/{total_c} chunks...",
            }
        )

    vectors_f32 = np.vstack(all_vecs)
    emb_dim = int(vectors_f32.shape[1])

    # 7. embedding_completed
    yield _ndjson(
        {
            "event": "embedding_completed",
            "session_id": sess.session_id,
            "stage": "embedding",
            "embedding_dim": emb_dim,
            "vector_count": int(vectors_f32.shape[0]),
            "message": f"Created {vectors_f32.shape[0]} × {emb_dim} embeddings.",
        }
    )
    await asyncio.sleep(0.03)

    # 8. indexing_started
    yield _ndjson(
        {
            "event": "indexing_started",
            "session_id": sess.session_id,
            "stage": "indexing",
            "message": "Indexing vectors into in-memory FAISS IndexFlatL2...",
        }
    )
    metadatas = [{"text": c.page_content, **(c.metadata or {})} for c in chunks]
    await asyncio.to_thread(sess.vector_store.add_embeddings, vectors_f32, metadatas)

    sess.sources.extend(new_records)
    sess.total_docs += len(all_docs)
    sess.total_chunks += len(chunks)
    sess.raw_bytes_used += added_raw_bytes
    sess.suggestions_cache = None

    ntotal = sess.vector_store.index.ntotal if sess.vector_store.index is not None else 0

    # 9. indexing_completed
    yield _ndjson(
        {
            "event": "indexing_completed",
            "session_id": sess.session_id,
            "stage": "indexing",
            "vector_count": int(ntotal),
            "message": f"Indexed {ntotal} total vectors in RAM.",
        }
    )
    await asyncio.sleep(0.03)

    # 10. knowledge_ready
    snap = _session_snapshot(sess)
    yield _ndjson(
        {
            "event": "knowledge_ready",
            "stage": "ready",
            "skipped": skipped,
            "message": "Knowledge base ready.",
            **snap,
        }
    )


@app.post("/api/ingest/files")
async def ingest_files(
    files: List[UploadFile] = File(...),
    session_id: Optional[str] = Form(default=None),
):
    if not files:
        raise HTTPException(status_code=400, detail="No files provided.")
    sess = get_or_create_session(session_id)

    raw_items: List[tuple[str, bytes]] = []
    for f in files:
        content = await f.read()
        raw_items.append((f.filename or "untitled", content))

    return StreamingResponse(
        _run_ingest_pipeline(sess, raw_items),
        media_type="application/x-ndjson",
    )


@app.post("/api/ingest/url")
async def ingest_url(req: UrlIngestRequest):
    if not req.url.strip():
        raise HTTPException(status_code=400, detail="URL is required.")
    sess = get_or_create_session(req.session_id)
    return StreamingResponse(
        _run_ingest_pipeline(sess, [], is_url=True, url_str=req.url.strip()),
        media_type="application/x-ndjson",
    )


@app.post("/api/chat")
async def chat(req: ChatRequest, request: Request):
    query = req.query.strip()
    if not query:
        raise HTTPException(status_code=400, detail="Query cannot be empty.")

    sess = get_or_create_session(req.session_id)

    async def event_stream():
        if sess.vector_store.index is None or sess.vector_store.index.ntotal == 0:
            yield _ndjson(
                {
                    "event": "error",
                    "session_id": sess.session_id,
                    "message": "Your session knowledge base is empty. Upload files, a folder, or a website URL first.",
                }
            )
            return

        # 1. query_embedding_started
        t0 = time.perf_counter()
        yield _ndjson(
            {
                "event": "query_embedding_started",
                "session_id": sess.session_id,
                "message": "Embedding query vector...",
            }
        )
        query_emb = await asyncio.to_thread(
            sess.vector_store.model.encode, [query]
        )
        query_emb_f32 = np.array(query_emb).astype("float32")

        # 2. retrieval_started
        effective_k = _choose_top_k(query, req.top_k)
        yield _ndjson(
            {
                "event": "retrieval_started",
                "session_id": sess.session_id,
                "message": f"Searching in-memory FAISS IndexFlatL2 (top {effective_k})...",
            }
        )
        # Fetch slightly more candidates to allow deduplication within context budget
        fetch_k = min(effective_k + 4, 20)
        raw_results = await asyncio.to_thread(sess.vector_store.search, query_emb_f32, fetch_k)
        retrieval_ms = round((time.perf_counter() - t0) * 1000, 1)

        formatted_sources = []
        context_parts = []
        kept_normalized: List[str] = []
        total_context_chars = 0

        for r in raw_results:
            meta = r.get("metadata") or {}
            text = (meta.get("text") or "").strip()
            if not text:
                continue
            if _is_substantially_overlapping(text, kept_normalized):
                continue
            if len(formatted_sources) >= effective_k:
                break
            if total_context_chars + len(text) > MAX_CONTEXT_CHARS and formatted_sources:
                break

            rank = len(formatted_sources) + 1
            kept_normalized.append(" ".join(text.lower().split()))
            total_context_chars += len(text)

            src_name = meta.get("source", "Document")
            page = meta.get("page")
            clean_meta = {k: v for k, v in meta.items() if k not in {"text", "source_id"}}
            formatted_sources.append(
                {
                    "rank": rank,
                    "source": src_name,
                    "source_id": meta.get("source_id", ""),
                    "page": page,
                    "distance": round(float(r.get("distance", 0.0)), 4),
                    "metric": "L2",
                    "snippet": text[:240] + ("..." if len(text) > 240 else ""),
                    "full_text": text,
                    "metadata": clean_meta,
                }
            )
            page_label = f" (Page {page})" if page else ""
            context_parts.append(f"[Source {rank}] {src_name}{page_label}\n{text}")

        # 3. retrieval_completed
        yield _ndjson(
            {
                "event": "retrieval_completed",
                "session_id": sess.session_id,
                "retrieval_latency_ms": retrieval_ms,
                "sources": formatted_sources,
                "message": f"Retrieved {len(formatted_sources)} chunk(s) in {retrieval_ms} ms.",
            }
        )

        # 4. context_ready
        yield _ndjson(
            {
                "event": "context_ready",
                "session_id": sess.session_id,
                "chunk_count": len(context_parts),
                "message": "Context assembled for LLM.",
            }
        )

        context = "\n\n---\n\n".join(context_parts)
        recent_history = sess.history[-6:]
        history_text = ""
        if recent_history:
            history_text = (
                "Recent conversation:\n"
                + "\n".join(
                    f"{'User' if h['role'] == 'user' else 'Assistant'}: {h['content']}"
                    for h in recent_history
                )
                + "\n\n"
            )

        user_prompt = (
            f"{history_text}"
            f"Retrieved Context:\n{context}\n\n"
            f"User Question: {query}\n\n"
            "Provide a clear, well-structured Markdown answer grounded in the retrieved context above."
        )
        llm_messages = [
            SystemMessage(content=RAG_SYSTEM_PROMPT),
            HumanMessage(content=user_prompt),
        ]

        # 5. generation_started + token streaming
        yield _ndjson(
            {
                "event": "generation_started",
                "session_id": sess.session_id,
                "message": f"Streaming response from {GROQ_MODEL}...",
            }
        )

        t_llm = time.perf_counter()
        answer_parts: List[str] = []
        try:
            llm = get_llm()
            async for chunk in llm.astream(llm_messages):
                if await request.is_disconnected():
                    yield _ndjson(
                        {
                            "event": "generation_cancelled",
                            "session_id": sess.session_id,
                            "message": "Generation stopped by user.",
                        }
                    )
                    return
                token = getattr(chunk, "content", "") or ""
                if token:
                    answer_parts.append(token)
                    yield _ndjson({"event": "token", "token": token})
        except asyncio.CancelledError:
            yield _ndjson(
                {
                    "event": "generation_cancelled",
                    "session_id": sess.session_id,
                    "message": "Generation cancelled.",
                }
            )
            return
        except Exception as exc:
            err_msg = str(exc)
            if "rate" in err_msg.lower() or "429" in err_msg:
                err_msg = "Groq API rate limit reached. Please wait a moment and retry."
            yield _ndjson(
                {
                    "event": "error",
                    "session_id": sess.session_id,
                    "message": f"LLM generation error: {err_msg}",
                }
            )
            return

        llm_ms = round((time.perf_counter() - t_llm) * 1000, 1)
        answer = "".join(answer_parts)

        sess.history.append({"role": "user", "content": query})
        sess.history.append({"role": "assistant", "content": answer})

        yield _ndjson(
            {
                "event": "generation_completed",
                "session_id": sess.session_id,
                "answer": answer,
                "sources": formatted_sources,
                "retrieval_latency_ms": retrieval_ms,
                "llm_latency_ms": llm_ms,
            }
        )

    return StreamingResponse(event_stream(), media_type="application/x-ndjson")


if STATIC_DIR.exists():
    app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")
