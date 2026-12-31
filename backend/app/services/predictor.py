from app.ml.semantic import classifier, embed
from app.services.review import assess
from typing import List, Dict
from app.ml.model_loader import model_loader
from app.services.clause_segmenter import Clause


class Predictor:
    def __init__(self):
        # Keep app import/startup alive when packaging is broken so readiness
        # can report the failure and operators receive a useful response.
        self._model = None
        self._vectorizer = None

    def predict(self, clauses: List[Clause]) -> List[Dict]:
        if self._model is None or self._vectorizer is None:
            self._model, self._vectorizer = model_loader.load()
        texts = [c.text for c in clauses]
        tfidf = self._vectorizer.transform(texts)
        lexical = self._model.decision_function(tfidf)
        weights, bias = classifier()
        semantic = embed(texts) @ weights.T + bias

        results = []
        for clause, words, meaning in zip(clauses, lexical, semantic):
            results.append(
                {
                    "id": clause.clause_id,
                    "text": clause.text,
                    **assess(clause.text, words, meaning),
                    "section": clause.section,
                    "startOffset": clause.start_offset,
                    "endOffset": clause.end_offset,
                }
            )
        # An exception may narrow the preceding statement. Surface both spans.
        for first, second in zip(results, results[1:]):
            if first["section"] == second["section"] and second["text"].lower().startswith(
                ("except ", "unless ", "however,", "this does not apply", "subject to ")
            ):
                first["needsReview"] = second["needsReview"] = True
                first["explanation"] += " Read the following qualification."
        return results
