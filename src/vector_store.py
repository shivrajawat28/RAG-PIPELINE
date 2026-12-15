import os
import faiss
import numpy as np
import pickle
from typing import List, Any, Optional
from sentence_transformers import SentenceTransformer
from .embeddings import Embedding

class FaissVectorStore:
    def __init__(self, persis_dir: Optional[str] = "faiss_store", embedding_model: str = "all-MiniLM-L6-v2", chunk_size: int = 1000, chunk_overlap: int = 200, model: Optional[SentenceTransformer] = None):
        self.persist_dir = persis_dir
        if self.persist_dir:
            os.makedirs(self.persist_dir, exist_ok=True)
        self.index = None
        self.metadata = []
        self.embedding_model = embedding_model
        self.model = model if model is not None else SentenceTransformer(embedding_model)
        self.chunk_size = chunk_size
        self.chunk_overlap = chunk_overlap
        if model is None:
            print(f"[INFO] Loaded embedding model: {embedding_model}")

    def build_from_documents(self, documents: List[Any]):
        print(f"[iNFO] Building vector store from {len(documents)} raw documents.. ") 
        emb_pipe = Embedding(model_name=self.embedding_model, chunk_size=self.chunk_size, chunk_overlap=self.chunk_overlap)
        chunks = emb_pipe.chunk_documents(documents)
        embeddings = emb_pipe.embed_chunks(chunks)
        metadatas = [{"text": chunk.page_content, **(chunk.metadata or {})} for chunk in chunks]
        self.add_embeddings(np.array(embeddings).astype('float32'), metadatas)
        if self.persist_dir:
            self.save()
        print(f"[iNFO] Vector store built ({'in-memory' if not self.persist_dir else self.persist_dir})")

    def add_embeddings(self, embeddings: np.ndarray, metadatas: List[Any] = None):
        dim = embeddings.shape[1]
        if self.index is None:
            self.index = faiss.IndexFlatL2(dim)
        self.index.add(embeddings)
        if metadatas:
            self.metadata.extend(metadatas)
        print(f"[iNFO] Added {embeddings.shape[0]} vectors in Faiss index")

    def save(self):
        if not self.persist_dir:
            return
        faiss_path = os.path.join(self.persist_dir, "faiss.index")
        meta_path = os.path.join(self.persist_dir, "metadata.pkl")
        faiss.write_index(self.index, faiss_path)
        with open(meta_path, 'wb') as f:
            pickle.dump(self.metadata, f)
        print(f"[iNFO] Saved Faiss index and metadata to {self.persist_dir}")
    
    def load(self):
        faiss_path = os.path.join(self.persist_dir, "faiss.index")
        meta_path = os.path.join(self.persist_dir, "metadata.pkl")
        self.index = faiss.read_index(faiss_path)
        with open(meta_path, "rb") as f:
            self.metadata = pickle.load(f)
        print(f"[iNfo] Loaded Faiss index and metadata from {self.persist_dir}")

    def search(self, query_embedding: np.ndarray, top_k: int = 5):
        if self.index is None or self.index.ntotal == 0:
            return []
        k = min(top_k, self.index.ntotal)
        D, I = self.index.search(query_embedding, k)
        results = []
        for idx, dist in zip(I[0], D[0]):
            if idx < 0:
                continue
            meta = self.metadata[idx] if idx < len(self.metadata) else None
            results.append({"index": int(idx), "distance": float(dist), "metadata": meta})
        return results

    def clear(self):
        self.index = None
        self.metadata = []

    def remove_source(self, source_id: str) -> int:
        """Remove all vectors/metadata belonging to source_id by rebuilding the in-memory FAISS index."""
        if self.index is None or self.index.ntotal == 0:
            return 0
        keep_indices = [
            i for i, meta in enumerate(self.metadata) if meta.get("source_id") != source_id
        ]
        removed = len(self.metadata) - len(keep_indices)
        if removed == 0:
            return 0
        if not keep_indices:
            self.clear()
            return removed
        vectors = np.vstack([self.index.reconstruct(i) for i in keep_indices]).astype("float32")
        kept_meta = [self.metadata[i] for i in keep_indices]
        dim = vectors.shape[1]
        new_index = faiss.IndexFlatL2(dim)
        new_index.add(vectors)
        self.index = new_index
        self.metadata = kept_meta
        return removed

    def query(self, query_text: str, top_k: int = 5):
        print(f"[iNFO] Querying vector store for: {query_text}")
        query_emb = self.model.encode([query_text]).astype('float32')
        return self.search(query_emb, top_k=top_k)



        