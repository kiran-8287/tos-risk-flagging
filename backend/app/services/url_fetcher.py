"""SSRF-safe policy webpage fetcher and HTML text extractor."""
from __future__ import annotations

from collections import deque
from html import unescape
from html.parser import HTMLParser
import ipaddress
import re
import socket
from urllib.error import HTTPError, URLError
from urllib.parse import urljoin, urlparse
from urllib.request import HTTPRedirectHandler, Request, build_opener

from app.services.document_parser import DocumentLimitError, DocumentParsingError

_MAX_BYTES = 5 * 1024 * 1024
_TIMEOUT_SECONDS = 10
_MAX_REDIRECTS = 4
_SKIP_TAGS = {"script", "style", "noscript", "svg", "nav", "header", "footer", "aside"}
_BLOCK_TAGS = {
    "p", "div", "section", "article", "main", "li", "tr", "br", "hr",
    "h1", "h2", "h3", "h4", "h5", "h6", "blockquote", "dd", "dt",
}
_BOT_SHELL_RE = re.compile(
    r"(?:enable javascript|verify you are human|captcha|attention required!|checking your browser)",
    re.I,
)


def _validate_public_url(raw_url: str) -> str:
    parsed = urlparse(raw_url.strip())
    if parsed.scheme.lower() not in {"http", "https"}:
        raise DocumentParsingError("Only http and https URLs are supported.")
    if not parsed.hostname:
        raise DocumentParsingError("Enter a valid webpage URL.")
    if parsed.port not in (None, 80, 443):
        raise DocumentParsingError("Only standard web ports (80/443) are permitted.")

    try:
        addr_info = socket.getaddrinfo(parsed.hostname, parsed.port or (443 if parsed.scheme == "https" else 80), type=socket.SOCK_STREAM)
    except socket.gaierror as exc:
        raise DocumentParsingError("Could not resolve that website hostname.") from exc

    if not addr_info:
        raise DocumentParsingError("Could not resolve that website hostname.")

    for _family, _type, _proto, _canon, sockaddr in addr_info:
        ip_str = sockaddr[0].split("%")[0]
        try:
            ip = ipaddress.ip_address(ip_str)
        except ValueError as exc:
            raise DocumentParsingError("Invalid network address for target URL.") from exc
        if not ip.is_global:
            raise DocumentParsingError("Private, loopback, and reserved network addresses are blocked.")
    return parsed.geturl()


class _SafeRedirectHandler(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        resolved = urljoin(req.full_url, newurl)
        _validate_public_url(resolved)
        return super().redirect_request(req, fp, code, msg, headers, resolved)


class _PolicyHTMLParser(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=False)
        self._skip_stack: deque[str] = deque()
        self._in_title = False
        self.title_parts: list[str] = []
        self.full_chunks: list[str] = []
        self.main_chunks: list[str] = []
        self._main_depth = 0

    def _target(self) -> list[str]:
        return self.main_chunks if self._main_depth > 0 else self.full_chunks

    def handle_starttag(self, tag, attrs):
        tag = tag.lower()
        if tag == "title":
            self._in_title = True
        if tag in _SKIP_TAGS:
            self._skip_stack.append(tag)
            return
        if not self._skip_stack and tag in {"main", "article"}:
            self._main_depth += 1
        if not self._skip_stack and tag in _BLOCK_TAGS:
            self.full_chunks.append("\n")
            if self._main_depth > 0:
                self.main_chunks.append("\n")

    def handle_endtag(self, tag):
        tag = tag.lower()
        if tag == "title":
            self._in_title = False
        if self._skip_stack and self._skip_stack[-1] == tag:
            self._skip_stack.pop()
            return
        if not self._skip_stack and tag in {"main", "article"} and self._main_depth > 0:
            self._main_depth -= 1
        if not self._skip_stack and tag in _BLOCK_TAGS:
            self.full_chunks.append("\n")
            if self._main_depth > 0:
                self.main_chunks.append("\n")

    def handle_data(self, data):
        if self._in_title:
            self.title_parts.append(data)
        if self._skip_stack:
            return
        self.full_chunks.append(data)
        if self._main_depth > 0:
            self.main_chunks.append(data)

    def handle_entityref(self, name):
        self.handle_data(unescape(f"&{name};"))

    def handle_charref(self, name):
        self.handle_data(unescape(f"&#{name};"))


def _clean_extracted(raw_text: str) -> str:
    lines = [" ".join(line.split()) for line in raw_text.splitlines()]
    text = "\n".join(lines)
    return re.sub(r"\n{3,}", "\n\n", text).strip()


def fetch_policy_url(raw_url: str) -> tuple[str, str, list[str]]:
    """Fetch a public policy webpage safely and return (text, label, warnings)."""
    safe_url = _validate_public_url(raw_url)
    opener = build_opener(_SafeRedirectHandler)
    req = Request(
        safe_url,
        headers={
            "User-Agent": "TermsGuard/1.0 (+educational-policy-screener)",
            "Accept": "text/html,text/plain;q=0.9,*/*;q=0.1",
        },
    )
    try:
        with opener.open(req, timeout=_TIMEOUT_SECONDS) as resp:
            if resp.geturl() != safe_url:
                _validate_public_url(resp.geturl())
            ctype = (resp.headers.get("Content-Type") or "").lower()
            if not any(kind in ctype for kind in ("text/html", "text/plain", "application/xhtml")):
                raise DocumentParsingError(
                    "This URL did not return a readable HTML or text page. Download the PDF and upload it instead."
                )
            chunks = []
            total = 0
            while block := resp.read(65536):
                total += len(block)
                if total > _MAX_BYTES:
                    raise DocumentLimitError("Webpage exceeds the 5 MB fetch limit.")
                chunks.append(block)
            raw_bytes = b"".join(chunks)
            charset = resp.headers.get_content_charset() or "utf-8"
    except (DocumentParsingError, DocumentLimitError):
        raise
    except HTTPError as exc:
        if exc.code in (401, 403, 429):
            raise DocumentParsingError(
                f"The site blocked automated fetching (HTTP {exc.code}). Copy and paste the policy text instead."
            ) from exc
        raise DocumentParsingError(f"Could not fetch URL (HTTP {exc.code}).") from exc
    except URLError as exc:
        raise DocumentParsingError("Could not reach that URL. Check the address or paste the text directly.") from exc

    decoded = raw_bytes.decode(charset, errors="replace")
    parsed_url = urlparse(safe_url)
    fallback_name = f"{parsed_url.hostname or 'webpage'}.txt"

    if "text/plain" in ctype:
        cleaned = _clean_extracted(decoded)
        return cleaned, fallback_name, [f"Fetched from {parsed_url.hostname}."]

    parser = _PolicyHTMLParser()
    parser.feed(decoded)
    parser.close()

    main_text = _clean_extracted("".join(parser.main_chunks))
    full_text = _clean_extracted("".join(parser.full_chunks))
    text = main_text if len(main_text) >= 400 else full_text

    if len(text) < 120 or _BOT_SHELL_RE.search(text[:1000]):
        raise DocumentParsingError(
            "This page appears to require JavaScript or anti-bot verification. Copy and paste the policy text instead."
        )

    title = " ".join("".join(parser.title_parts).split())[:120]
    label = title or fallback_name
    return text, label, [f"Fetched live text from {parsed_url.hostname}; verify formatting if sections look merged."]
