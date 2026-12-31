"""Combine model uncertainty with the shared deterministic policy signals."""
import re

import numpy as np

from app.ml.semantic import LABELS
from app.services.policy_signals import interpret

_TRAILING_CONSENT_RE = re.compile(
    r"\b(?:only (?:with|if|when)|with your (?:explicit |express |prior |written )?consent|"
    r"if you opt[- ]?in|unless (?:prohibited|required) by (?:applicable )?law|"
    r"except where (?:prohibited|restricted) by law)\b"
)


def assess(text, lexical, semantic, previous_text=""):
    scores = lexical
    label = str(LABELS[scores.argmax()])
    margin = float(np.sort(scores)[-1] - np.sort(scores)[-2])
    uncertain = margin < 0.18 or lexical.argmax() != semantic.argmax()
    if margin < 0.18 and semantic.argmax() == 1 and semantic[1] > 0:
        label = "Risky"

    category = "Model prediction"
    reason = "The two classifiers disagree or the top scores are close." if uncertain else (
        "Both classifiers favor this label based on wording and similarity to training examples.")

    deterministic = interpret(text, previous_text)
    if deterministic is not None:
        label, category, reason = deterministic

    value = " ".join(text.lower().split())
    conditional = re.search(
        r"\b(unless|except|if|consent|permission|opt out|opt in|only when|however|subject to)\b",
        value,
    )
    trailing_consent = _TRAILING_CONSENT_RE.search(value)
    negated = re.search(r"\b(?:not|never|cannot|won['’]t|don['’]t|no right to)\b", value)
    if re.fullmatch(
        r"(?:our|the|our registered|our main) (?:office|headquarters|registered office) "
        r"(?:is |are )?(?:located |based )?(?:in|at) [\w ,.'-]{2,60}", value,
    ) and not conditional:
        return dict(label="Neutral", category="Contact details", needsReview=False,
                    explanation="This statement identifies an office location.")

    if trailing_consent and label == "Risky":
        reason = f"{reason} Check opt-in consent or legal exceptions."

    # Clear explicit protections / informational statements without qualifiers
    # do not need to clutter the Needs Review queue merely for containing "not".
    unconditional_safe_or_info = (
        deterministic is not None
        and category in {"Explicit protection", "Information", "Contact details"}
        and not conditional
    )

    needs_review = (
        (not unconditional_safe_or_info and (uncertain or bool(negated)))
        or bool(conditional)
        or bool(trailing_consent)
        or len(text) > 700
        or bool(re.search(r"^(?:however|except|unless|subject to|this does not)", value))
    )
    return dict(
        label=label,
        category=category,
        explanation=reason,
        needsReview=needs_review,
    )
