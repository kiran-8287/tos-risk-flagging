"""Lean runtime smoke & regression tests for TermsGuard backend."""
from pathlib import Path
import sys
import tempfile

from fastapi.testclient import TestClient
import pytest

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.main import app  # noqa: E402
from app.services.clause_segmenter import ClauseSegmenter  # noqa: E402
from app.services.document_parser import DocumentLimitError, DocumentParsingError, TxtParser  # noqa: E402
from app.services.policy_signals import is_caption  # noqa: E402
from app.services.review import assess  # noqa: E402
from app.services.url_fetcher import _validate_public_url  # noqa: E402
from app.utils.text import looks_non_english  # noqa: E402
import numpy as np  # noqa: E402


def test_health_and_live():
    with TestClient(app) as client:
        live = client.get("/api/v1/live")
        assert live.status_code == 200
        assert live.json()["status"] == "ok"

        health = client.get("/api/v1/health")
        assert health.status_code == 200
        body = health.json()
        assert body["status"] == "ok"
        assert "linear-svc-primary-v2" in body["modelVersion"]


def test_analyze_text_offsets_and_labels():
    sample = (
        "1. Account controls\n"
        "You can delete your account from Settings at any time.\n\n"
        "2. Changes to these terms\n"
        "We may change these terms at any time without notifying you individually.\n\n"
        "3. Sharing\n"
        "We may share your personal information:\n"
        "- with advertising partners for targeted ads.\n"
    )
    with TestClient(app) as client:
        resp = client.post("/api/v1/documents/analyze-text", json={"text": sample})
        assert resp.status_code == 200
        data = resp.json()
        assert data["totalClauses"] >= 3
        assert data["overallAssessment"]
        for clause in data["clauses"]:
            assert data["extractedText"][clause["startOffset"]:clause["endOffset"]] == clause["text"]
        risky_texts = [c["text"].lower() for c in data["clauses"] if c["label"] == "Risky"]
        assert any("without notifying" in t for t in risky_texts)


def test_segmenter_abbreviations_and_list_context():
    seg = ClauseSegmenter()
    text = (
        "Under Art. 6 of the E.U. rules, Acme Inc. provides hosting (e.g. encrypted backups) "
        "in the U.S. without selling data.\n\n"
        "We may share your information:\n"
        "- with third-party advertisers."
    )
    clauses = seg.segment(text)
    assert len(clauses) == 3
    assert "Art. 6" in clauses[0].text and "selling data" in clauses[0].text
    assert clauses[2].context_prefix == "We may share your information:"


def test_policy_signals_and_review_rules():
    assert is_caption("3. Sharing information")
    assert not is_caption("We may share your information with advertisers.")

    dummy = np.array([0.5, 0.1, 0.1])
    res_as_is = assess("The service is provided as-is without any warranty.", dummy, dummy)
    assert res_as_is["label"] == "Risky"
    assert res_as_is["category"] == "Warranty exclusions"

    res_office = assess("Our registered office is located in Dublin.", dummy, dummy)
    assert res_office["label"] == "Neutral"
    assert res_office["needsReview"] is False

    res_consent = assess("We may share your data only with your explicit consent.", dummy, dummy)
    assert res_consent["needsReview"] is True


def test_non_english_guard_and_ssrf_blocks():
    en = (
        "This agreement explains how you can access your account, export your files, "
        "and manage privacy settings whenever you use our service online."
    )
    non_en = (
        "Ceci est un accord juridique qui explique comment nous collectons et utilisons "
        "vos donnees personnelles lorsque vous utilisez notre plateforme numerique."
    )
    assert not looks_non_english(en)
    assert looks_non_english(non_en)

    for bad_url in [
        "file:///etc/passwd",
        "http://127.0.0.1:8000/api/v1/health",
        "http://169.254.169.254/latest/meta-data/",
        "http://10.0.0.1/admin",
    ]:
        with pytest.raises(DocumentParsingError):
            _validate_public_url(bad_url)


def test_txt_parser_limits():
    parser = TxtParser(max_chars=20)
    with tempfile.NamedTemporaryFile("w", suffix=".txt", delete=False, encoding="utf-8") as handle:
        handle.write("This policy is longer than twenty characters.")
        path = Path(handle.name)
    try:
        with pytest.raises(DocumentLimitError):
            parser.parse(str(path))
    finally:
        path.unlink(missing_ok=True)
