import os
from typing import Optional, List, Dict, Any
from dotenv import load_dotenv
from .vector_store import FaissVectorStore
from langchain_groq import ChatGroq

load_dotenv()

class RAGSearch:
    def __init__(self, persist_dir: Optional[str] = "faiss_store", embedding_model: str = "all-MiniLM-L6-v2", llm_model: str = "openai/gpt-oss-20b"):
        self.vectorstore = FaissVectorStore(persist_dir, embedding_model)
        if persist_dir:
            faiss_path = os.path.join(persist_dir, "faiss.index")
            meta_data = os.path.join(persist_dir, "metadata.pkl")
            if not (os.path.exists(faiss_path) and os.path.exists(meta_data)):
                from .data_loader import load_all_document
                docs = load_all_document("data")
                self.vectorstore.build_from_documents(docs)
            else:
                self.vectorstore.load()
        groq_api_key = os.getenv("GROQ_API_KEY")
        self.llm = ChatGroq(groq_api_key=groq_api_key, model_name=llm_model)
        print(f"[iNFO] Groq LLM initialized: {llm_model}")

    def retrieve(self, query: str, top_k: int = 5) -> List[Dict[str, Any]]:
        return self.vectorstore.query(query, top_k=top_k)

    def generate_answer(self, query: str, results: List[Dict[str, Any]], history: Optional[List[Dict[str, str]]] = None) -> str:
        context_parts = []
        for i, r in enumerate(results, start=1):
            meta = r.get("metadata") or {}
            text = meta.get("text", "")
            if not text:
                continue
            source = meta.get("source", "Document")
            page = f" (p.{meta['page']})" if meta.get("page") else ""
            context_parts.append(f"[{i}] Source: {source}{page}\n{text}")

        context = "\n\n---\n\n".join(context_parts)
        if not context:
            return "No relevant documents found in memory. Please upload files, a folder, or a link first."

        history_text = ""
        if history:
            recent = history[-6:]
            history_text = "\n".join(
                f"{'User' if m.get('role') == 'user' else 'Assistant'}: {m.get('content', '')}"
                for m in recent
            )
            history_text = f"Conversation history:\n{history_text}\n\n"

        prompt = (
            "You are a helpful AI RAG assistant. Answer the user's question accurately using ONLY the provided context. "
            "Cite source names when relevant. If the answer is not in the context, clearly say so.\n\n"
            f"{history_text}"
            f"Context:\n{context}\n\n"
            f"Question: {query}\n\n"
            "Answer:"
        )
        response = self.llm.invoke([prompt])
        return response.content

    def search_and_summarize(self, query: str, top_k: int = 5) -> str:
        results = self.retrieve(query, top_k=top_k)
        return self.generate_answer(query, results)

# Example usage
if __name__ == "__main__":
    rag_search = RAGSearch()
    query = "What are the projects?"
    summary = rag_search.search_and_summarize(query, top_k=3)
    print("Summary:", summary)