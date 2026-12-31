# Local semantic classifier

The encoder is the Apache 2.0 [all-MiniLM-L6-v2](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2) from Sentence Transformers. The unmodified files are onnx/model_quint8_avx2.onnx (stored as encoder.onnx) and tokenizer.json. See LICENSE. The English WordPiece implementation uses the supplied vocabulary. Mean pooling excludes padding and normalizes each vector. Inputs beyond 256 tokens are truncated for this branch. The original lexical branch receives the full clause.

The classifier.npz file contains the weights and biases of a balanced linear SVM trained on the included primary training partition. The lexical classifier leads. For lexical gaps below 0.18, a positive winning semantic Risky score can flag the clause. These are heuristic margins, not probabilities. Quantized inference may vary with batch composition. Specific phrase rules can override a label. Conditions, conflicts and small gaps may trigger review. Topic prompts help locate relevant wording and do not establish legal effect.

From the repository root with backend dependencies installed, set PYTHONPATH to backend. Run the following commands in PowerShell. Training replaces only the semantic classifier. Validation uses the primary development split. The upload check saves predictions without source text.

```powershell
$env:PYTHONPATH = "backend"
python scripts/train_semantic.py
python scripts/validate_hybrid.py
python scripts/check_policy.py path/to/terms.pdf
python -m pytest backend/app/tests -q
```

Only run retraining with trusted source data. Confirm redistribution rights for training data and derived artifacts before public deployment. The review flag is independent of the three predicted classes. A document with no flagged clauses may still contain harmful terms.
