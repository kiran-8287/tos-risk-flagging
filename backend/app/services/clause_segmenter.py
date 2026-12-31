import re
from dataclasses import dataclass
from typing import Dict, List, Optional


@dataclass
class Clause:
    clause_id: str
    text: str
    section: Optional[str]
    start_offset: int
    end_offset: int
    context_prefix: Optional[str] = None


_ABBREVIATIONS = {
    "inc", "corp", "ltd", "llc", "llp", "co", "plc",
    "u.s", "u.k", "e.u", "u.s.a", "d.c", "us", "uk", "eu",
    "e.g", "i.e", "etc", "et al", "vs", "v",
    "no", "nos", "art", "arts", "sec", "secs", "para", "fig", "ref",
    "dr", "mr", "mrs", "ms", "prof", "sr", "jr",
    "jan", "feb", "mar", "apr", "aug", "sep", "sept", "oct", "nov", "dec",
}


class ClauseSegmenter:
    """Split extracted document text into clauses while retaining source offsets."""

    _numbered = re.compile(r"^\s*(?:\d+\.)+\s+")
    _bullet = re.compile(r"^\s*(?:[-*•▪]|\([a-z0-9]{1,4}\)|[a-z]\))\s+", re.I)
    _sentence_end = re.compile(r"(?<=[.!?])(?:[\"'’”\)\]]*)\s+(?=[\"'“‘(\[]*[A-Z0-9])")

    @classmethod
    def _is_false_boundary(cls, content: str, punct_end: int) -> bool:
        """Return True when a period ends an abbreviation, initial, or section number."""
        if punct_end <= 0:
            return False
        # Walk backwards past closing quotes/brackets to the punctuation mark itself
        idx = punct_end - 1
        while idx >= 0 and content[idx] in "\"'’”)]":
            idx -= 1
        if idx < 0 or content[idx] != ".":
            return False

        prefix = content[:idx]
        # Single-letter middle initial or acronym piece (e.g. "U.S.", "A. Smith")
        token_match = re.search(r"([A-Za-z0-9.]+)$", prefix)
        if not token_match:
            return False
        token = token_match.group(1).lower().strip(".")
        if not token:
            return False
        if token in _ABBREVIATIONS:
            return True
        if len(token) == 1 and token.isalpha():
            return True
        # Two-word abbreviation like "et al."
        if prefix.lower().endswith("et al"):
            return True
        # Numeric section reference like "Section 4." or "Clause 1.2." before a digit/title
        if token.replace(".", "").isdigit():
            after = content[punct_end:].lstrip()
            if after and (after[0].isdigit() or after[:1].islower()):
                return True
        return False

    def _split_sentences(self, content: str) -> list[int]:
        starts = [0]
        for match in self._sentence_end.finditer(content):
            # Find the punctuation index right before the whitespace
            ws_start = match.start()
            if self._is_false_boundary(content, ws_start):
                continue
            starts.append(match.end())
        starts.append(len(content))
        return starts

    def segment(self, text: str, min_clause_length: int = 8) -> List[Clause]:
        if not text or not text.strip():
            return []

        clauses: List[Clause] = []
        section: Optional[str] = None
        run_start: Optional[int] = None
        run_end = 0
        run_is_list = False
        pending_prefix: Optional[str] = None
        offset = 0

        def flush() -> None:
            nonlocal run_start, run_end, run_is_list, pending_prefix
            if run_start is None:
                return
            content = text[run_start:run_end]
            starts = self._split_sentences(content)
            spans: list[tuple[int, int]] = []
            for left, right in zip(starts, starts[1:]):
                a, b = left, right
                while a < b and content[a].isspace():
                    a += 1
                while b > a and content[b - 1].isspace():
                    b -= 1
                if a < b:
                    spans.append((a, b))

            merged: list[tuple[int, int]] = []
            for a, b in spans:
                if merged and b - a < min_clause_length:
                    merged[-1] = (merged[-1][0], b)
                else:
                    merged.append((a, b))

            active_prefix = pending_prefix if run_is_list else None
            last_emitted = ""
            for a, b in merged:
                clause_text = content[a:b]
                if len(clause_text.strip()) >= min_clause_length:
                    clauses.append(
                        Clause(
                            clause_id=f"clause_{len(clauses) + 1}",
                            text=clause_text,
                            section=section,
                            start_offset=run_start + a,
                            end_offset=run_start + b,
                            context_prefix=active_prefix,
                        )
                    )
                    last_emitted = clause_text.strip()

            stripped_run = content.strip()
            if stripped_run.endswith(":"):
                # Keep the colon stem for the upcoming list items.
                pending_prefix = last_emitted or stripped_run
            elif not run_is_list:
                pending_prefix = None

            run_start = None
            run_is_list = False

        for line in text.splitlines(keepends=True):
            raw = line.rstrip("\r\n")
            stripped = raw.strip()
            line_start = offset
            offset += len(line)

            if not stripped:
                flush()
                continue

            if self._is_heading(stripped):
                flush()
                pending_prefix = None
                section = stripped
                continue

            content_start = line_start + len(raw) - len(raw.lstrip())
            marker = self._numbered.match(text[content_start:line_start + len(raw)])
            if marker is None:
                marker = self._bullet.match(text[content_start:line_start + len(raw)])
            if marker:
                flush()
                run_is_list = True
                content_start += marker.end()

            if run_start is None:
                run_start = content_start
            run_end = line_start + len(raw.rstrip())

        flush()
        return clauses

    def _is_heading(self, line: str) -> bool:
        if line.startswith("#"):
            return True
        if re.search(r"\b(we|you|our|your|may|shall|must|will|no refunds|non.refundable)\b", line, re.I):
            return False
        numbered_heading = self._numbered.match(line)
        if numbered_heading:
            title = line[numbered_heading.end():]
            if not re.search(r"[.!?]", title) and len(title) < 80 and len(title.split()) <= 7:
                return True
        # Uppercase sentences are content. Only treat short, punctuation-free
        # all-caps lines as headings.
        return (
            line.isupper()
            and len(line) < 120
            and len(line.split()) <= 5
            and not re.search(r"[,()]", line)
            and not re.search(r"\b(?:THE|AND|OR|OF|IN|TO|ANY|BY|FOR|THAT)$", line)
            and not re.search(r"[.!?;:]", line)
        )

    def to_json(self, clauses: List[Clause]) -> List[Dict]:
        return [{
            "clause_id": c.clause_id,
            "text": c.text,
            "section": c.section,
            "start_offset": c.start_offset,
            "end_offset": c.end_offset,
        } for c in clauses]
