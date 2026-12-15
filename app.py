from src.data_loader import load_all_document
from src.embeddings import Embedding
from src.vector_store import FaissVectorStore

#example usuage
if __name__ == "__main__":
    docs = load_all_document("data")
    store = FaissVectorStore("faiss_store")
    store.build_from_documents(docs)
    store.load()
    print(store.query("What are the skills", top_k = 3))
    # chunks = Embedding().chunk_documents(docs)
    # vectors = Embedding().embed_chunks(chunks)

    # print(vectors)