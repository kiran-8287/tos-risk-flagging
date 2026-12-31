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


def wordpieces(text, vocab):
    """English uncased BERT WordPiece with CLS and SEP."""
    clean = "".join(c for c in unicodedata.normalize("NFD", text.lower())
                    if unicodedata.category(c) != "Mn")
    ids = [vocab["[CLS]"]]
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
        if len(ids) >= 255:
            break
    return ids[:255] + [vocab["[SEP]"]]


def embed(texts):
    tokenizer, session = encoder()
    vectors = np.empty((len(texts), 384), dtype=np.float32)
    order = sorted(range(len(texts)), key=lambda i: len(texts[i]))
    for start in range(0, len(order), 32):
        batch = order[start:start+32]
        tokens = [wordpieces(texts[i], tokenizer) for i in batch]
        ids = np.zeros((len(batch), max(map(len, tokens))), dtype=np.int64)
        for i, row in enumerate(tokens):
            ids[i, :len(row)] = row
        mask = (ids != 0).astype(np.int64)
        features = session.run(None, dict(input_ids=ids, attention_mask=mask,
                                          token_type_ids=np.zeros_like(ids)))[0]
        pooled = (features * mask[:, :, None]).sum(axis=1)
        vectors[batch] = pooled / np.maximum(np.linalg.norm(pooled, axis=1, keepdims=True), 1e-9)
    return vectors
