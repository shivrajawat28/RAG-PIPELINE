from pathlib import Path
from typing import List, Any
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
            loader = CSVLoader(str(csv_files))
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