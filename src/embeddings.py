from typing import List, Any
from langchain_text_splitters import RecursiveCharacterTextSplitter
import numpy as np
import os


class _FastEmbedAdapter:
    """Lightweight ONNX-based embedding adapter compatible with SentenceTransformer.encode()."""

    def __init__(self, model_name: str):
        from fastembed import TextEmbedding

        resolved = (
            model_name
            if "/" in model_name
            else f"sentence-transformers/{model_name}"
        )
        self._embedder = TextEmbedding(model_name=resolved)

    def encode(self, texts: List[str], show_progress_bar: bool = False) -> np.ndarray:
        return np.array(list(self._embedder.embed(texts)), dtype="float32")


def load_embedding_model(model_name: str = "all-MiniLM-L6-v2") -> Any:
    backend = os.getenv("EMBEDDING_BACKEND", "auto").lower()
    if backend in {"auto", "fastembed"}:
        try:
            model = _FastEmbedAdapter(model_name)
            print(f"Loaded fastembed ONNX model: {model_name}")
            return model
        except ImportError:
            if backend == "fastembed":
                raise
    from sentence_transformers import SentenceTransformer

    model = SentenceTransformer(model_name)
    print(f"Loaded SentenceTransformer model: {model_name}")
    return model


class Embedding:
    def __init__(self, model_name: str = "all-MiniLM-L6-v2", chunk_size: int = 1000, chunk_overlap: int = 200):
        self.chunk_size = chunk_size
        self.chunk_overlap = chunk_overlap
        self.model = load_embedding_model(model_name)


    def chunk_documents(self, documents: List[Any]) -> List[Any]:
        splitter= RecursiveCharacterTextSplitter(
            chunk_size = self.chunk_size,
            chunk_overlap = self.chunk_overlap,
            length_function = len,
            separators = ["\n\n", "\n", " ", ""]

        )
        chunks = splitter.split_documents(documents)
        print(f"Chunked into {len(documents)} documents into {len(chunks)} chunks.")
        return chunks
    
    def embed_chunks(self, chunks: List[Any]) -> np.ndarray:
        texts = [chunk.page_content for chunk in chunks]
        print(f"Generating embedding for {len(texts)} chunks.")
        embeddings = self.model.encode(texts, show_progress_bar=False)
        print(f"Embedding shape: {embeddings.shape}")
        return embeddings

    def embed_query(self, query: str) -> np.ndarray:
        return self.model.encode([query], show_progress_bar=False).astype("float32")

    

    
