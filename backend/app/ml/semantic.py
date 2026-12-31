"""Local MiniLM sentence embeddings. No requests or runtime downloads."""
import hashlib
from functools import lru_cache

import numpy as np
import onnxruntime as ort
import json
import re
import unicodedata

from app.ml.model_loader import MODEL_DIR

ROOT = MODEL_DIR.parent / "semantic-v1"
LABELS = np.array(["Neutral", "Risky", "Safe"])
_MAX_CONTENT_TOKENS = 254
_WINDOW_STRIDE = 192


@lru_cache
def encoder():
    for name, digest in [
        ("encoder.onnx", "b941bf19f1f1283680f449fa6a7336bb5600bdcd5f84d10ddc5cd72218a0fd21"),
        ("tokenizer.json", "be50c3628f2bf5bb5e3a7f17b1f74611b2561a3a27eeab05e5aa30f411572037"),
    ]:
        if hashlib.sha256((ROOT / name).read_bytes()).hexdigest() != digest:
            raise RuntimeError(f"Invalid semantic model file {name}")
    tokenizer = json.loads((ROOT / "tokenizer.json").read_text("utf8"))["model"]["vocab"]
    options = ort.SessionOptions()
    options.intra_op_num_threads = 4
    return tokenizer, ort.InferenceSession(str(ROOT / "encoder.onnx"), options,
                                           providers=["CPUExecutionProvider"])


@lru_cache
def classifier():
    with np.load(ROOT / "classifier.npz") as head:
        weights, bias = head["weights"], head["bias"]
    if weights.shape != (3, 384) or bias.shape != (3,) or not (
        np.isfinite(weights).all() and np.isfinite(bias).all()
    ):
        raise ValueError("Invalid semantic classifier")
    return weights, bias


def _raw_wordpieces(text, vocab):
    """Tokenize full text into uncased BERT WordPiece IDs without truncation."""
    clean = "".join(c for c in unicodedata.normalize("NFD", text.lower())
                    if unicodedata.category(c) != "Mn")
    ids = []
    for word in re.findall(r"[^\W_]+|[^\w\s]|_", clean):
        parts = []
        start = 0
        while start < len(word):
            for end in range(min(len(word), 100), start, -1):
                token = ("" if not start else "##") + word[start:end]
                if token in vocab:
                    parts.append(vocab[token])
                    start = end
                    break
            else:
                parts = [vocab["[UNK]"]]
                break
        ids.extend(parts)
    return ids


def wordpieces(text, vocab):
    """English uncased BERT WordPiece with CLS and SEP (capped to 256 tokens)."""
    ids = _raw_wordpieces(text, vocab)[:_MAX_CONTENT_TOKENS]
    return [vocab["[CLS]"]] + ids + [vocab["[SEP]"]]


def wordpiece_windows(text, vocab):
    """Return one or more overlapping <=256-token sequences for long clauses."""
    raw = _raw_wordpieces(text, vocab)
    cls_id, sep_id = vocab["[CLS]"], vocab["[SEP]"]
    if len(raw) <= _MAX_CONTENT_TOKENS:
        return [[cls_id] + raw + [sep_id]]
    windows = []
    for offset in range(0, len(raw), _WINDOW_STRIDE):
        chunk = raw[offset:offset + _MAX_CONTENT_TOKENS]
        windows.append([cls_id] + chunk + [sep_id])
        if offset + _MAX_CONTENT_TOKENS >= len(raw):
            break
    return windows


def embed(texts):
    if not texts:
        return np.empty((0, 384), dtype=np.float32)
    tokenizer, session = encoder()
    all_windows = []
    owner_indices = []
    for text_idx, text in enumerate(texts):
        for window in wordpiece_windows(text, tokenizer):
            all_windows.append(window)
            owner_indices.append(text_idx)

    win_vectors = np.empty((len(all_windows), 384), dtype=np.float32)
    order = sorted(range(len(all_windows)), key=lambda i: len(all_windows[i]))
    for start in range(0, len(order), 32):
        batch = order[start:start + 32]
        tokens = [all_windows[i] for i in batch]
        ids = np.zeros((len(batch), max(map(len, tokens))), dtype=np.int64)
        for i, row in enumerate(tokens):
            ids[i, :len(row)] = row
        mask = (ids != 0).astype(np.int64)
        features = session.run(None, dict(input_ids=ids, attention_mask=mask,
                                          token_type_ids=np.zeros_like(ids)))[0]
        pooled = (features * mask[:, :, None]).sum(axis=1)
        win_vectors[batch] = pooled / np.maximum(np.linalg.norm(pooled, axis=1, keepdims=True), 1e-9)

    vectors = np.zeros((len(texts), 384), dtype=np.float32)
    counts = np.zeros((len(texts), 1), dtype=np.float32)
    for win_idx, text_idx in enumerate(owner_indices):
        vectors[text_idx] += win_vectors[win_idx]
        counts[text_idx, 0] += 1.0
    vectors /= np.maximum(counts, 1.0)
    return vectors / np.maximum(np.linalg.norm(vectors, axis=1, keepdims=True), 1e-9)
