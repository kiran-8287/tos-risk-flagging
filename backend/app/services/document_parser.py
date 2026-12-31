import re
from abc import ABC, abstractmethod
from pathlib import Path

from app.core.config import settings


class DocumentParsingError(ValueError):
    """The uploaded file could not be safely converted to reviewable text."""


class UnsupportedScannedPDFError(DocumentParsingError):
    """The PDF has no extractable text; no OCR output is available."""


class DocumentLimitError(DocumentParsingError):
    """A parsed document exceeds a configured resource limit."""


class DocumentParser(ABC):
    @abstractmethod
    def parse(self, file_path: str) -> str:
        """Return extracted text, or raise a useful DocumentParsingError."""


def _page_separator(previous, following):
    if previous.rstrip().endswith("-") or (
        not previous.rstrip().endswith((".", "!", "?")) and following.lstrip()[:1].islower()
    ):
        return "\n"
    return "\n\n"


def _repeated_margin_lines(pages):
    from collections import Counter
    counts = Counter()
    for _, text, *_ in pages:
        lines = [line.strip().casefold() for line in text.splitlines() if line.strip()]
        if len(lines) >= 3:
            counts.update({lines[0], lines[-1]})
    return {line for line, count in counts.items() if count >= max(3, len(pages) * 0.7)}


class PdfParser(DocumentParser):
    def __init__(self, max_pages: int = 200, max_chars: int = 2_000_000):
        self.max_pages = max_pages
        self.max_chars = max_chars

    def parse(self, file_path: str) -> str:
        text, _page_ranges = self.parse_with_metadata(file_path)
        return text

    def parse_with_metadata(self, file_path: str) -> tuple[str, list[tuple[int, int, int]]]:
        try:
            from pypdf import PdfReader
            reader = PdfReader(file_path, strict=True)
            if reader.is_encrypted:
                try:
                    if reader.decrypt("") == 0:
                        raise DocumentParsingError("Encrypted PDFs are not supported.")
                except Exception as exc:
                    if isinstance(exc, DocumentParsingError):
                        raise
                    raise DocumentParsingError("Encrypted PDFs are not supported.") from exc
            if len(reader.pages) > self.max_pages:
                raise DocumentLimitError(f"PDF exceeds the {self.max_pages}-page limit.")
            text_parts = []
            scanned = 0
            char_count = 0
            page_ranges: list[tuple[int, int, int]] = []
            for page_number, page in enumerate(reader.pages, start=1):
                page_text = page.extract_text() or ""
                if not page_text.strip() and page.get("/Resources") and page["/Resources"].get("/XObject"):
                    from app.services.ocr import recognize
                    scanned += 1
                    if scanned > 10:
                        raise DocumentLimitError("Split scanned PDFs into at most ten image pages per upload.")
                    page_text = recognize(file_path, page_number - 1)
                    if not page_text.strip():
                        raise DocumentParsingError(f"OCR found no readable text on page {page_number}.")
                # Ignore an isolated page counter before joining wrapped paragraphs.
                page_text = re.sub(rf"\n[ \t]*{page_number}\s*$", "", page_text)
                if page_text and text_parts:
                    separator = _page_separator(text_parts[-1], page_text)
                    char_count += len(separator)
                    text_parts.append(separator)
                char_count += len(page_text)
                if char_count > self.max_chars:
                    raise DocumentLimitError("Extracted text exceeds the 2,000,000-character limit.")
                if page_text:
                    page_start = char_count - len(page_text)
                    page_ranges.append((page_number, page_start, page_start + len(page_text)))
                    text_parts.append(page_text)
        except DocumentParsingError:
            raise
        except Exception as exc:
            raise DocumentParsingError("This PDF is corrupt or could not be read.") from exc

        text = "".join(text_parts)
        if not text.strip():
            raise UnsupportedScannedPDFError(
                "No selectable text was found. OCR is not enabled for pages without image objects."
            )
        return text, page_ranges


class DocxParser(DocumentParser):
    def __init__(self, max_chars: int = 2_000_000):
        self.max_chars = max_chars

    def parse(self, file_path: str) -> str:
        try:
            from docx import Document
            doc = Document(file_path)
            paragraphs = [p.text for p in doc.paragraphs if p.text.strip()]
            text = "\n\n".join(paragraphs)
        except Exception as exc:
            raise DocumentParsingError("This DOCX file is corrupt or could not be read.") from exc
        if len(text) > self.max_chars:
            raise DocumentLimitError("Extracted text exceeds the 2,000,000-character limit.")
        return text


class TxtParser(DocumentParser):
    def __init__(self, max_chars: int = 2_000_000):
        self.max_chars = max_chars

    def parse(self, file_path: str) -> str:
        path = Path(file_path)
        try:
            # Read one extra character so oversized files are rejected without
            # loading an unbounded text file into memory.
            with path.open("r", encoding="utf-8-sig", errors="strict", newline="") as stream:
                text = stream.read(self.max_chars + 1)
        except UnicodeDecodeError:
            try:
                with path.open("r", encoding="cp1252", errors="strict", newline="") as stream:
                    text = stream.read(self.max_chars + 1)
            except Exception as exc:
                raise DocumentParsingError("Text file encoding is unsupported; save it as UTF-8.") from exc
        except OSError as exc:
            raise DocumentParsingError("Text file could not be read.") from exc
        if len(text) > self.max_chars:
            raise DocumentLimitError("Extracted text exceeds the 2,000,000-character limit.")
        return text


def get_parser(file_extension: str) -> DocumentParser:
    parsers = {
        ".pdf": PdfParser(max_pages=settings.PDF_MAX_PAGES, max_chars=settings.MAX_EXTRACTED_CHARS),
        ".docx": DocxParser(max_chars=settings.MAX_EXTRACTED_CHARS),
        ".txt": TxtParser(max_chars=settings.MAX_EXTRACTED_CHARS),
    }
    parser = parsers.get(file_extension.lower())
    if not parser:
        raise ValueError(f"Unsupported file type: {file_extension}")
    return parser
