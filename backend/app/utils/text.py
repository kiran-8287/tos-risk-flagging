import os
import re


def normalize_whitespace(text: str) -> str:
    """Normalize whitespace in extracted text."""
    # Preserve Unicode code points and paragraph/list boundaries. This helper is
    # for display/search cleanup only; never use its output for source offsets.
    text = text.replace("\r\n", "\n").replace("\r", "\n").replace("\u00a0", " ")
    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


def truncate(text: str, max_length: int = 500) -> str:
    """Truncate text to max_length with ellipsis."""
    if len(text) <= max_length:
        return text
    return text[:max_length].rsplit(" ", 1)[0] + "..."


def sanitize_filename(filename: str) -> str:
    """Sanitize filename to prevent path traversal."""
    filename = os.path.basename(filename)
    filename = re.sub(r'[<>:"/\\|?*]', "", filename)
    return filename[:255]


def is_safe_path(path: str, base_dir: str) -> bool:
    """Ensure path is within base_dir."""
    real_path = os.path.realpath(path)
    real_base = os.path.realpath(base_dir)
    return real_path.startswith(real_base)


_ENGLISH_FUNCTION_WORDS = {
    "the", "and", "of", "to", "you", "we", "your", "our", "or", "in",
    "is", "for", "with", "that", "may", "this", "by", "on", "as", "are",
}


def looks_non_english(text: str) -> bool:
    """Lightweight English check to warn users before misclassifying foreign text."""
    letters = [ch for ch in text if ch.isalpha()]
    if len(letters) < 80:
        return False
    ascii_letters = sum(1 for ch in letters if ch.isascii())
    if ascii_letters / len(letters) < 0.82:
        return True
    words = re.findall(r"[A-Za-z']+", text.lower())
    if len(words) < 20:
        return False
    english_hits = sum(1 for word in words if word in _ENGLISH_FUNCTION_WORDS)
    return (english_hits / len(words)) < 0.14
