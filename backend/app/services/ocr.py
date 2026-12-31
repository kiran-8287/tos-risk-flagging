"""Bounded local OCR for image-only PDF pages."""
from functools import lru_cache
from threading import Lock

_lock = Lock()


@lru_cache
def engine():
    from rapidocr_onnxruntime import RapidOCR
    return RapidOCR(intra_op_num_threads=2, inter_op_num_threads=1)


def recognize(path, index):
    import pypdfium2 as pdfium
    # PDFium is not thread-safe.
    with _lock, pdfium.PdfDocument(path) as pdf:
        page = pdf[index]
        width, height = page.get_size()
        bitmap = page.render(scale=min(2.5, 2100 / max(width, height)))
        rows, _ = engine()(bitmap.to_numpy())
        return "\n".join(row[1] for row in rows or [])
