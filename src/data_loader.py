import csv
import io
import ipaddress
import json
import socket
from pathlib import Path
from typing import List, Any
from urllib.parse import urlparse

import docx
import httpx
import openpyxl
import pymupdf
from bs4 import BeautifulSoup
from langchain_core.documents import Document
from langchain_community.document_loaders import PyPDFLoader, TextLoader, CSVLoader
from langchain_community.document_loaders import Docx2txtLoader
from langchain_community.document_loaders.excel import UnstructuredExcelLoader
from langchain_community.document_loaders import JSONLoader

def load_all_document(data_dir: str) -> List[Any]:
    """
    Load all supported files from the data directory and convert to langchain document sturcture
    supported: PDF, TXT, CSV, Excel, word, JSON
    """

    data_path = Path(data_dir).resolve()
    print(f"Loaded Data in {data_path}")
    documents = []

    #pdf files
    pdf_files = list(data_path.glob("**/*.pdf"))
    print(f"Total number of PDF files: {len(pdf_files)}")
    for pdf in pdf_files:
        print(f"Loading {pdf_files}")
        try:
            loader = PyPDFLoader(str(pdf))
            loaded = loader.load()
            print(f"Loaded {len(loaded)} pages from {pdf.name}")
            documents.extend(loaded)
        except Exception as e:
            print(f"Failed to load PDF file {pdf.name}: {e}")

    #text files
    txt_files = list(data_path.glob("**/*.txt"))
    print(f"Total number of TXT files: {len(txt_files)}")
    for txt in txt_files:
        print(f"Loading {txt_files}")
        try:
            loader = TextLoader(str(txt))
            loaded = loader.load()
            print(f"Loaded {len(loaded)} pages from {txt.name}")
            documents.extend(loaded)
        except Exception as e:
            print(f"Failed to load TXT file {txt.name}: {e}")

    #csv files
    csv_files = list(data_path.glob("**/*.csv"))
    print(f"Total number of CSV files: {len(csv_files)}")
    for csv in csv_files:
        print(f"Loading {csv_files}")
        try:
            loader = CSVLoader(str(csv))
            loaded = loader.load()
            print(f"Loaded {len(loaded)} pages from {csv.name}")
            documents.extend(loaded)
        except Exception as e:
            print(f"Failed to load CSV file {csv.name}: {e}")

    # Excel files
    excel_files = list(data_path.glob("**/*.xlsx"))
    print(f"Total number of Excel files: {len(excel_files)}")
    for excel in excel_files:
        print(f"Loading {excel}")
        try:
            loader = UnstructuredExcelLoader(str(excel))
            loaded = loader.load()
            print(f"Loaded {len(loaded)} pages from {excel.name}")
            documents.extend(loaded)
        except Exception as e:
            print(f"Failed to load Excel file {excel.name}: {e}")
    
    # Docx files
    docx_files = list(data_path.glob("**/*.docx"))
    print(f"Total number of Docx files: {len(docx_files)}")
    for docx in docx_files:
        print(f"Loading {docx}")
        try:
            loader = Docx2txtLoader(str(docx))
            loaded = loader.load()
            print(f"Loaded {len(loaded)} pages from {docx.name}")
            documents.extend(loaded)
        except Exception as e:
            print(f"Failed to load Docx file {docx.name}: {e}")
    
    # JSON files
    json_files = list(data_path.glob("**/*.json"))
    print(f"Total number of JSON files: {len(json_files)}")
    for json in json_files:
        print(f"Loading {json}")
        try:
            loader = JSONLoader(str(json))
            loaded = loader.load()
            print(f"Loaded {len(loaded)} pages from {json.name}")
            documents.extend(loaded)
        except Exception as e:
            print(f"Failed to load JSON file {json.name}: {e}")
    
    return documents


TEXT_EXTENSIONS = {
    ".txt", ".md", ".markdown", ".py", ".js", ".ts", ".tsx", ".jsx",
    ".html", ".htm", ".xml", ".yaml", ".yml", ".toml", ".ini", ".cfg",
    ".log", ".sql", ".sh", ".css", ".env", ".rst",
}


def _decode_bytes(content: bytes) -> str:
    try:
        return content.decode("utf-8")
    except UnicodeDecodeError:
        return content.decode("latin-1", errors="replace")


def load_from_bytes(filename: str, content: bytes) -> List[Document]:
    """Parse an uploaded file completely in RAM into LangChain Documents."""
    ext = Path(filename).suffix.lower()
    docs: List[Document] = []

    if ext == ".pdf":
        with pymupdf.open(stream=content, filetype="pdf") as pdf_doc:
            for page_idx, page in enumerate(pdf_doc, start=1):
                text = page.get_text("text").strip()
                if text:
                    docs.append(
                        Document(
                            page_content=text,
                            metadata={"source": filename, "page": page_idx, "type": "pdf"},
                        )
                    )
    elif ext == ".csv":
        text = _decode_bytes(content)
        reader = csv.reader(io.StringIO(text))
        rows = [", ".join(row) for row in reader if any(cell.strip() for cell in row)]
        if rows:
            docs.append(
                Document(
                    page_content="\n".join(rows),
                    metadata={"source": filename, "type": "csv"},
                )
            )
    elif ext in {".xlsx", ".xlsm"}:
        wb = openpyxl.load_workbook(io.BytesIO(content), data_only=True, read_only=True)
        for sheet_name in wb.sheetnames:
            ws = wb[sheet_name]
            lines = []
            for row in ws.iter_rows(values_only=True):
                vals = [str(v) if v is not None else "" for v in row]
                if any(v.strip() for v in vals):
                    lines.append(" | ".join(vals))
            if lines:
                docs.append(
                    Document(
                        page_content="\n".join(lines),
                        metadata={"source": filename, "sheet": sheet_name, "type": "excel"},
                    )
                )
        wb.close()
    elif ext == ".docx":
        doc_obj = docx.Document(io.BytesIO(content))
        parts = [p.text.strip() for p in doc_obj.paragraphs if p.text.strip()]
        for table in doc_obj.tables:
            for row in table.rows:
                cells = [c.text.strip() for c in row.cells if c.text.strip()]
                if cells:
                    parts.append(" | ".join(cells))
        if parts:
            docs.append(
                Document(
                    page_content="\n".join(parts),
                    metadata={"source": filename, "type": "docx"},
                )
            )
    elif ext == ".json":
        text = _decode_bytes(content)
        try:
            parsed = json.loads(text)
            pretty = json.dumps(parsed, indent=2, ensure_ascii=False)
        except json.JSONDecodeError:
            pretty = text
        if pretty.strip():
            docs.append(
                Document(
                    page_content=pretty,
                    metadata={"source": filename, "type": "json"},
                )
            )
    elif ext in TEXT_EXTENSIONS or ext == "":
        text = _decode_bytes(content).strip()
        if text:
            docs.append(
                Document(
                    page_content=text,
                    metadata={"source": filename, "type": ext.lstrip(".") or "text"},
                )
            )
    else:
        raise ValueError(f"Unsupported file format: {ext or filename}")

    return docs


def _is_ip_disallowed(ip_str: str) -> bool:
    try:
        ip_obj = ipaddress.ip_address(ip_str)
    except ValueError:
        return True
    return (
        ip_obj.is_private
        or ip_obj.is_loopback
        or ip_obj.is_link_local
        or ip_obj.is_multicast
        or ip_obj.is_reserved
        or ip_obj.is_unspecified
    )


def validate_public_url(url: str) -> str:
    """Validate URL scheme and block private/loopback/internal network addresses (SSRF protection)."""
    cleaned = url.strip()
    parsed = urlparse(cleaned)
    if parsed.scheme not in {"http", "https"} or not parsed.hostname:
        raise ValueError("Please enter a valid http:// or https:// URL.")

    host = parsed.hostname.lower()
    if host in {"localhost", "localhost.localdomain"} or host.endswith(".local"):
        raise ValueError("Requests to local or internal hostnames are not allowed.")

    try:
        addr_info = socket.getaddrinfo(host, parsed.port or (443 if parsed.scheme == "https" else 80))
    except socket.gaierror as exc:
        raise ValueError(f"Could not resolve hostname '{host}': {exc}") from exc

    for info in addr_info:
        ip_str = info[4][0]
        if _is_ip_disallowed(ip_str):
            raise ValueError("Requests to private, loopback, or internal network addresses are blocked.")

    return cleaned


def load_from_url(url: str, timeout: float = 20.0, max_bytes: int = 10 * 1024 * 1024) -> List[Document]:
    """Fetch a public URL into RAM (webpage, PDF, JSON, or plain text) with SSRF and size guards."""
    cleaned_url = validate_public_url(url)
    parsed = urlparse(cleaned_url)

    headers = {"User-Agent": "Mozilla/5.0 (RAG-Workspace-Client/1.0)"}
    chunks: List[bytes] = []
    total_bytes = 0
    with httpx.Client(follow_redirects=True, timeout=timeout, headers=headers) as client:
        with client.stream("GET", cleaned_url) as resp:
            resp.raise_for_status()
            # Re-validate final URL after any redirects against SSRF
            final_host = resp.url.host
            if final_host and final_host.lower() != (parsed.hostname or "").lower():
                validate_public_url(str(resp.url))

            content_len = resp.headers.get("content-length")
            if content_len and content_len.isdigit() and int(content_len) > max_bytes:
                raise ValueError(f"Remote content exceeds the {max_bytes // (1024 * 1024)} MB limit.")

            for part in resp.iter_bytes(chunk_size=65536):
                total_bytes += len(part)
                if total_bytes > max_bytes:
                    raise ValueError(f"Remote content exceeds the {max_bytes // (1024 * 1024)} MB limit.")
                chunks.append(part)

            raw_content = b"".join(chunks)
            content_type = resp.headers.get("content-type", "").lower()

    path_name = Path(parsed.path).name or parsed.netloc
    text_preview = _decode_bytes(raw_content[:1024]).lower()

    if "application/pdf" in content_type or parsed.path.lower().endswith(".pdf"):
        return load_from_bytes(path_name if path_name.endswith(".pdf") else f"{path_name}.pdf", raw_content)

    if "application/json" in content_type or parsed.path.lower().endswith(".json"):
        docs = load_from_bytes(path_name if path_name.endswith(".json") else f"{path_name}.json", raw_content)
        for d in docs:
            d.metadata["source"] = cleaned_url
        return docs

    if "text/html" in content_type or "<html" in text_preview:
        html_text = _decode_bytes(raw_content)
        soup = BeautifulSoup(html_text, "html.parser")
        for tag in soup(["script", "style", "noscript", "svg", "nav", "footer", "header", "aside"]):
            tag.decompose()
        title = soup.title.string.strip() if soup.title and soup.title.string else cleaned_url
        text = "\n".join(line.strip() for line in soup.get_text("\n").splitlines() if line.strip())
        if not text:
            return []
        return [
            Document(
                page_content=text,
                metadata={"source": cleaned_url, "title": title, "type": "webpage"},
            )
        ]

    text = _decode_bytes(raw_content).strip()
    if not text:
        return []
    return [
        Document(
            page_content=text,
            metadata={"source": cleaned_url, "type": "url-text"},
        )
    ]