import re
from abc import ABC, abstractmethod
from dataclasses import dataclass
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


@dataclass
class ParsedDocument:
    text: str
    page_ranges: list[tuple[int, int, int]]
    warnings: list[str]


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
        return self.parse_with_details(file_path).text

    def parse_with_metadata(self, file_path: str) -> tuple[str, list[tuple[int, int, int]]]:
        parsed = self.parse_with_details(file_path)
        return parsed.text, parsed.page_ranges

    def parse_with_details(self, file_path: str) -> ParsedDocument:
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
            pages: list[tuple[int, str, bool]] = []
            scanned = 0
            ocr_pages: list[int] = []
            raw_char_count = 0
            for page_number, page in enumerate(reader.pages, start=1):
                page_text = page.extract_text() or ""
                used_ocr = False
                if not page_text.strip() and page.get("/Resources") and page["/Resources"].get("/XObject"):
                    from app.services.ocr import recognize
                    scanned += 1
                    if scanned > 10:
                        raise DocumentLimitError("Split scanned PDFs into at most ten image pages per upload.")
                    page_text = recognize(file_path, page_number - 1)
                    used_ocr = True
                    ocr_pages.append(page_number)
                    if not page_text.strip():
                        raise DocumentParsingError(f"OCR found no readable text on page {page_number}.")
                # Ignore an isolated page counter before joining wrapped paragraphs.
                page_text = re.sub(rf"\n[ \t]*{page_number}\s*$", "", page_text)
                raw_char_count += len(page_text)
                if raw_char_count > self.max_chars:
                    raise DocumentLimitError("Extracted text exceeds the 2,000,000-character limit.")
                pages.append((page_number, page_text, used_ocr))

            repeated = _repeated_margin_lines(pages)
            cleaned_pages: list[tuple[int, str, bool]] = []
            for page_number, page_text, used_ocr in pages:
                lines = page_text.splitlines()
                while lines and not lines[0].strip():
                    lines.pop(0)
                while lines and not lines[-1].strip():
                    lines.pop()
                if lines and lines[0].strip().casefold() in repeated:
                    lines.pop(0)
                if lines and lines[-1].strip().casefold() in repeated:
                    lines.pop()
                page_text = "\n".join(lines)
                page_text = page_text.replace("\u00ad", "")
                page_text = re.sub(r"(?<=[A-Za-z])-\n(?=[a-z])", "", page_text)
                cleaned_pages.append((page_number, page_text, used_ocr))

            text_parts: list[str] = []
            page_ranges: list[tuple[int, int, int]] = []
            char_count = 0
            previous_text = ""
            for page_number, page_text, _used_ocr in cleaned_pages:
                if not page_text:
                    continue
                if previous_text:
                    separator = _page_separator(previous_text, page_text)
                    text_parts.append(separator)
                    char_count += len(separator)
                page_start = char_count
                text_parts.append(page_text)
                char_count += len(page_text)
                if char_count > self.max_chars:
                    raise DocumentLimitError("Extracted text exceeds the 2,000,000-character limit.")
                page_ranges.append((page_number, page_start, char_count))
                previous_text = page_text
        except DocumentParsingError:
            raise
        except Exception as exc:
            raise DocumentParsingError("This PDF is corrupt or could not be read.") from exc

        text = "".join(text_parts)
        if not text.strip():
            raise UnsupportedScannedPDFError(
                "No selectable text was found. OCR is not enabled for pages without image objects."
            )
        warnings = []
        if ocr_pages:
            page_list = ", ".join(str(page) for page in ocr_pages)
            warnings.append(f"Local OCR was used on page{'s' if len(ocr_pages) != 1 else ''} {page_list}; verify scanned wording.")
        return ParsedDocument(text=text, page_ranges=page_ranges, warnings=warnings)


class DocxParser(DocumentParser):
    def __init__(self, max_chars: int = 2_000_000):
        self.max_chars = max_chars

    def parse(self, file_path: str) -> str:
        return self.parse_with_details(file_path).text

    def parse_with_details(self, file_path: str) -> ParsedDocument:
        try:
            from docx import Document
            from docx.oxml.table import CT_Tbl
            from docx.oxml.text.paragraph import CT_P
            from docx.table import Table
            from docx.text.paragraph import Paragraph

            doc = Document(file_path)
            blocks: list[str] = []
            char_count = 0
            for child in doc.element.body.iterchildren():
                if isinstance(child, CT_P):
                    para_text = Paragraph(child, doc).text.strip()
                    if para_text:
                        char_count += len(para_text) + (2 if blocks else 0)
                        if char_count > self.max_chars:
                            raise DocumentLimitError("Extracted text exceeds the 2,000,000-character limit.")
                        blocks.append(para_text)
                elif isinstance(child, CT_Tbl):
                    table = Table(child, doc)
                    for row in table.rows:
                        cells: list[str] = []
                        last_cell = None
                        for cell in row.cells:
                            val = " ".join(cell.text.split())
                            if val and val != last_cell:
                                cells.append(val)
                            last_cell = val
                        if cells:
                            row_text = " — ".join(cells)
                            char_count += len(row_text) + (2 if blocks else 0)
                            if char_count > self.max_chars:
                                raise DocumentLimitError("Extracted text exceeds the 2,000,000-character limit.")
                            blocks.append(row_text)
            text = "\n\n".join(blocks)
        except DocumentLimitError:
            raise
        except Exception as exc:
            raise DocumentParsingError("This DOCX file is corrupt or could not be read.") from exc
        if len(text) > self.max_chars:
            raise DocumentLimitError("Extracted text exceeds the 2,000,000-character limit.")
        return ParsedDocument(text=text, page_ranges=[], warnings=[])


class TxtParser(DocumentParser):
    def __init__(self, max_chars: int = 2_000_000):
        self.max_chars = max_chars

    def parse(self, file_path: str) -> str:
        return self.parse_with_details(file_path).text

    def parse_with_details(self, file_path: str) -> ParsedDocument:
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
        return ParsedDocument(text=text, page_ranges=[], warnings=[])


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
