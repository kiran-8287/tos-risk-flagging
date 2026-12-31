from app.ml.semantic import classifier, embed
from app.services.review import assess
from typing import List, Dict
from app.ml.model_loader import model_loader
from app.services.clause_segmenter import Clause
from app.services.policy_signals import is_caption


class Predictor:
    def __init__(self):
        # Keep app import/startup alive when packaging is broken so readiness
        # can report the failure and operators receive a useful response.
        self._model = None
        self._vectorizer = None

    def predict(self, clauses: List[Clause]) -> List[Dict]:
        if self._model is None or self._vectorizer is None:
            self._model, self._vectorizer = model_loader.load()
        scoring_texts = [
            f"{c.context_prefix} {c.text}" if getattr(c, "context_prefix", None) else c.text
            for c in clauses
        ]
        tfidf = self._vectorizer.transform(scoring_texts)
        lexical = self._model.decision_function(tfidf)
        weights, bias = classifier()
        semantic = embed(scoring_texts) @ weights.T + bias

        results = []
        for index, (clause, scoring_text, words, meaning) in enumerate(
            zip(clauses, scoring_texts, lexical, semantic)
        ):
            if is_caption(clause.text):
                results.append({
                    "id": clause.clause_id,
                    "text": clause.text,
                    "label": "Neutral",
                    "category": "Heading / Caption",
                    "explanation": "This short line appears to be a section heading or caption.",
                    "needsReview": False,
                    "section": clause.section,
                    "startOffset": clause.start_offset,
                    "endOffset": clause.end_offset,
                })
                continue
            previous_text = ""
            if index and clauses[index - 1].section == clause.section:
                previous_text = clauses[index - 1].text
            assessment = assess(scoring_text, words, meaning, previous_text)
            if getattr(clause, "context_prefix", None):
                assessment["explanation"] = (
                    f"{assessment['explanation']} (Read with lead-in: \"{clause.context_prefix}\")"
                )
            results.append(
                {
                    "id": clause.clause_id,
                    "text": clause.text,
                    **assessment,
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
