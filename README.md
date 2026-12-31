# TermsGuard

Review clause classifications in Terms of Service and Privacy Policies.

TermsGuard extracts clauses from a policy document and classifies each clause as Safe, Neutral, or
Risky using a trained machine-learning model. It is an educational screening tool, not legal advice,
and a missing Risky prediction does not establish that a document is safe.

![TermsGuard reviewing a fictional sample policy with clause labels and highlighted source text](docs/readme-images/termsguard-results.webp)

## Review a policy

1. Open **Analyze** and upload an English-language PDF, DOCX, or TXT file, or paste the text directly. Selectable text works best. For pages with image objects and no selectable text, local OCR attempts up to ten pages per file. Check the extracted text for errors.
2. Run the analysis and open **Results**. The summary counts extracted clauses by predicted label.
3. Select a clause or filter the review list, then read the corresponding wording in the extracted document. Keep surrounding terms and definitions in view when interpreting a prediction.
4. Export the review as CSV or JSON if you need to revisit it. The web interface keeps the current result in the browser tab.

| Document input | Review one predicted clause |
| --- | --- |
| ![A fictional policy pasted into the analysis form](docs/readme-images/termsguard-policy-input.webp) | ![A clause selected via the Risky filter and highlighted in its source text](docs/readme-images/termsguard-source-review.webp) |

## How it works

1. **Extract and segment.** FastAPI accepts a file or pasted text. The parser extracts text and the segmenter divides it into clauses with offsets, so the reviewer can see where each prediction came from.
2. **Vectorize and classify.** The local hybrid engine combines the original word model with MiniLM sentence embeddings and a second linear classifier. Targeted rules flag specific wording. The Review filter includes model disagreement, small score gaps and possible exceptions. Reviewer labels stay separate from predictions and must be exported before leaving the page. [Hybrid model details](models/releases/semantic-v1/README.md)

   **Baseline.** The frozen package `linear-svc-primary-v2` represents clauses using word unigram and bigram TF-IDF. A class-weighted linear support vector machine predicts **Safe**, **Neutral**, or **Risky**. The backend verifies artifact checksums and class order when it loads the package.
3. **Return a review.** The backend sends predictions, the extracted text, source offsets, and model metadata. The React review screen uses those offsets to connect each label to its wording.

## What the evaluation shows

The following historical metrics apply only to the frozen baseline. The project compared eight classifiers on development splits. The final report evaluates the frozen LinearSVC separately on two locked tests. The primary test holds out service groups. The secondary test also accounts for duplicate-text links between services.

| Locked-test protocol | Accuracy | Macro F1 | Risky precision | Risky recall |
| --- | ---: | ---: | ---: | ---: |
| Primary, held-out service groups | 0.8395 | 0.8358 | 0.8229 | 0.8287 |
| Secondary, duplicate-aware groups | 0.8190 | 0.8144 | 0.7922 | 0.8117 |

Macro F1 weights the three classes equally. Risky precision is the share of Risky predictions with a matching reference label. Risky recall is the share of reference Risky clauses found by the model. These are benchmark results on English, case-derived excerpts. Full policies can differ in format, context, and label distribution. [Locked test evaluation](docs/LOCKED_TEST_EVALUATION_v1.md) · [Dataset card](docs/DATASET_CARD.md) · [Full-document evaluation](docs/REAL_DOCUMENT_EVALUATION.md)

---

## Project structure

```
README.md
requirements.txt
requirements-experiments.txt
docker-compose.yml

data/                  raw / processed / splits / review  (raw data and snapshots are Git-ignored)
src/                   data_loader, preprocessing, features, splitting, evaluation
models/
  naive_bayes/         Multinomial Naive Bayes
  logistic_regression/ Logistic Regression
  svm/                 Linear SVM (+ RBF SVM variant)
  decision_tree/       Decision Tree
  random_forest/       Random Forest
  knn/                 K-Nearest Neighbours
  gradient_boosting/   HistGradientBoosting
  releases/
    linear-svc-primary-v2/   Frozen production package (byte-for-byte preserved; do not overwrite)
  selected_model/            Legacy rollback artifacts
results/
  comparison/          eight-method comparison (CSV, Markdown, confusion matrices)
  experiments/         canonical run evidence
  locked_evaluation_v1/# one-time locked test evaluation (frozen)
notebooks/
  data_preparation.ipynb
  exploratory_analysis.ipynb
scripts/
  prepare_data.py
  run_comparison.py
  build_frozen_model_package.py
  check_parity.py
backend/               FastAPI application + tests
frontend/              React + Vite application
tests/
docs/                  DATASET_CARD.md, EXPERIMENT_PROTOCOL.md, FINAL_REPORT.md, MODEL_CARD.md, archive/
```

---

## Start

The repository includes the frozen model and vectorizer used by the backend. For a local review, install the runtime dependencies below and start both services. Reproducing the training study is a separate workflow.

### Python environment

Use Python 3.12 for the backend and Node.js 22 with npm for the frontend. From the repository root:

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r backend/requirements.txt
```

### Backend

```powershell
cd backend
python -m uvicorn app.main:app --reload --port 8000
```

Backend runs at `http://127.0.0.1:8000`. Model readiness:
`http://127.0.0.1:8000/api/v1/health`

### Frontend

```powershell
cd frontend
npm ci
npm run dev
```

Frontend runs at `http://127.0.0.1:3000`.
It calls the FastAPI service at `http://localhost:8000` by default. Set
`VITE_API_URL` in `frontend/.env.local` when the backend is hosted elsewhere.

For a quick smoke check, paste a short fictional policy with several sentences, such as “You can export your notes from Settings. We may change these terms at any time without notice. We use session cookies to keep you signed in.” Check that the response lists clauses, that filters update the visible results, and that selecting a clause highlights its source text. Predictions depend on the exact input.

---

## Reproduce the training study

The raw source data and development model artifacts are excluded from Git. The following steps reproduce the development comparison when those inputs are available.

### 1. Obtain data (must be provided separately)

Raw datasets are Git-ignored (`data/raw/*`) and are not included in the
repository. Place the prepared benchmark data under `data/` so that
`src.splitting.load_development_bundle` can find it:

```
data/
  raw/                  cases.csv, points.csv, documents.csv, services.csv, topics.csv
  processed/
    clauses_benchmark_v1.csv
  splits/
    split_manifest_v1.csv
    split_manifest_v1.json
```

The dataset hash is `cee557cc927d754cf17675154ed5e1e32eee2fdb9af6700c526e62cd66969f8c`.

### 2. Build the Python environment

```powershell
py -3.11 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
```

### 3. Train all eight methods

```powershell
python scripts\run_comparison.py --protocol both
```

This trains and tunes all eight classifiers on the fixed group-respecting
development splits, with genuine cross-validation, and writes results to
`results/comparison/{primary,clause}/`. Model artifacts are saved under
`models/{method}/artifacts/{protocol}/`.

### 4. Package the production model (optional)

```powershell
python scripts\build_frozen_model_package.py
```

This rebuilds `models/releases/linear-svc-primary-v2/` from the training data
using the frozen candidate recipe (LinearSVC, C=1, class_weight=balanced).
**Warning:** this overwrites the frozen release artifact. The frozen release is
preserved as committed; regenerating it produces a newly trained package whose
weights may differ due to environment/version differences. Do not run this unless
you intend to replace the frozen release.

### 5. Start the application

Backend:
```powershell
cd backend
python -m uvicorn app.main:app --reload --port 8000
```

Frontend (separate terminal):
```powershell
cd frontend
npm ci
npm run dev
```

### 6. Verify

```powershell
python -m pytest backend/app/tests -q          # backend tests (45)
python scripts\check_parity.py                  # offline vs API prediction parity
python scripts\verify_split_manifest.py         # data/split integrity
```

### Frozen release vs newly trained package

The committed `models/releases/linear-svc-primary-v2/` is the frozen production
release and is **not** regenerated by normal training. A newly trained package
from `scripts/build_frozen_model_package.py` may produce different weights due
to environment/scikit-learn version differences. The frozen release is the one
served by the backend and verified by the parity check.

```powershell
python scripts\run_comparison.py --protocol both
```

Writes per-protocol results to `results/comparison/{primary,clause}/`:
- `comparison.csv` — machine-readable metrics for all eight methods
- `comparison.md` — readable comparison table
- `{model}_confusion_matrix.csv` — per-model confusion matrices
- `run_metadata.json` — run identity, data/split identity, environment

Each model folder under `models/` contains `README.md`, `config.json`, `code.ipynb`,
`results/{primary,clause}/`, and `artifacts/` (fitted development pipeline).

---

## Verify

```powershell
# Backend tests
Set-Location backend
python -m pytest app\tests -q

# Offline vs API prediction parity
Set-Location ..
python scripts\check_parity.py

# Data / split integrity
python scripts\verify_split_manifest.py
```

---

## Model scope

Compared fairly on the same development data and splits:

1. Multinomial Naive Bayes
2. Logistic Regression
3. Linear SVM (production model)
4. RBF SVM
5. Decision Tree
6. Random Forest
7. K-Nearest Neighbours
8. Gradient Boosting (HistGradientBoosting)

Not in scope: Complement Naive Bayes, voting/stacking ensembles, sentence embeddings,
K-means clustering, PCA on embeddings, calibration/abstention experiments.

---

## Academic deliverables

- `docs/FINAL_REPORT.md` — final report
- `docs/MODEL_CARD.md` — model card
- `docs/DATASET_CARD.md` — dataset documentation
- `docs/EXPERIMENT_PROTOCOL.md` — experiment protocol
- `docs/archive/` — historical mid-semester submission materials
- Frontend pages: Home, Analyze, Results, Research (model comparison), About (methodology)

This is an educational project. Model labels are predictions from case-derived annotations,
not legal judgments.
