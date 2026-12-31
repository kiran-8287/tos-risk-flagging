"""Narrow, auditable signals. Review status is independent of label."""
import re

import numpy as np

from app.ml.semantic import LABELS

RULES = [
    ("Data sales", r"\b(?:sell|moneti[sz]e|sold|commercially exploit)\b.{0,50}\b(?:information|data|profiles?)\b|\b(?:information|data|profiles?)\b.{0,40}\b(?:sold|moneti[sz]ed)\b",
     "Check whether personal information can be sold or monetized."),
    ("Account access", r"\b(?:terminate|suspend|revoke|disable|discontinue)\b.{0,80}\b(?:account|access|service|subscription|agreement|terms)\w*\b",
     "Check who can end access, how much notice is required and whether you can appeal."),
    ("Renewal", r"automatic(?:ally)?\s+(?:renew|charg)|renew\w* automatically",
     "Check when recurring charges start and how to cancel."),
    ("Refunds", r"\b(?:non[- ]?\s*refundable|no refunds?|(?:fees|payments|charges).{0,25}not be refunded|will not (?:issue|provide) refunds?)\b",
     "Check which payments can be recovered after cancellation."),
    ("Dispute resolution", r"(?:binding|mandatory|individual) arbitration|waiv\w*.{0,65}(?:jury|class action)",
     "Check restrictions on court proceedings and collective claims."),
    ("Liability", r"(?:limit\w* (?:of |our )?liability|not be liable|aggregate liability|as is.{0,45}as available|disclaim\w* all warranties)",
     "Check exclusions of warranties and limits on compensation."),
    ("Indemnity", r"\bindemnify\b|hold .{1,40}harmless",
     "Check who must cover claims, losses or legal expenses."),
    ("Content rights", r"(?:perpetual|irrevocable).{0,90}licen[cs]e",
     "Check whether rights over your content continue after you leave."),
    ("Changes", r"(?:modify|change|amend|update).{0,70}(?:without (?:prior )?notice|sole discretion)",
     "Check whether changes can take effect without notice."),
    ("Retention", r"(?:store|keep|retain).{0,60}(?:indefinitely|forever)",
     "Check whether retained information has a deletion deadline."),
    ("Fee changes", r"(?:increase in fees|change.{0,18}(?:our |the )?(?:fees|prices))",
     "Check notice periods and whether continued use accepts a price increase."),
    ("Model training", r"(?:input|output|content|data|materials).{0,65}(?:train.{0,35}model|model training)",
     "Check what is used for training and whether you can opt out."),
]


def assess(text, lexical, semantic):
    scores = lexical
    label = str(LABELS[scores.argmax()])
    margin = float(np.sort(scores)[-1] - np.sort(scores)[-2])
    review = margin < 0.18 or lexical.argmax() != semantic.argmax()
    if margin < 0.18 and semantic.argmax() == 1 and semantic[1] > 0:
        label = "Risky"
    category = "Model prediction"
    reason = "The two classifiers disagree or the top scores are close." if review else (
        "Both classifiers favor this label based on wording and similarity to training examples.")
    value = " ".join(text.lower().split())
    conditional = re.search(r"\b(unless|except|if|consent|permission|opt out|only when)\b", value)
    if re.fullmatch(r"(?:our|the|our registered|our main) (?:office|headquarters|registered office) (?:is |are )?(?:located |based )?(?:in|at) [\w ,.'-]{2,60}", value) and not conditional:
        return dict(label="Neutral", category="Contact details", needsReview=False,
                    explanation="This statement identifies an office location.")
    for topic, pattern, hint in RULES:
        match = re.search(pattern, value)
        if not match:
            continue
        category, reason = topic, hint
        before = value[:match.start()]
        negated = re.search(r"\b(?:not|never|cannot|won['’]t|don['’]t|no right to)\b.{0,32}$", before)
        if topic == "Data sales" and re.fullmatch(
                r"we (?:do not|never|will never|will not|don['’]t) sell (?:your )?(?:personal )?(?:information|data)[.!]?", value):
            label, reason = "Safe", "The wording explicitly rules out selling data."
        elif topic == "Refunds" and re.search(r"(?:payments|fees).{0,24}(?:non-? ?refundable|not be refunded)", value):
            review = True
            label = "Risky"
        elif topic == "Data sales" and conditional and label == "Safe":
            review = True
            label = "Neutral"
        elif conditional or negated or re.search(r"\b(?:you (?:can|may)|your right to|not be sold|never sold|not apply)\b", value):
            review = True
        elif (margin < 0.25 or topic in {"Data sales", "Refunds", "Retention", "Renewal"}
              or (topic == "Account access" and "without" in value)) and topic != "Model training" and (
                topic != "Account access" or re.search(r"without (?:prior )?notice|discretion|any reason|at any time", value)):
            review |= label != "Risky"
            label = "Risky"
        else:
            review = True
        break
    if len(text) > 700 or re.search(r"^(?:however|except|unless|subject to|this does not)", value):
        review = True
    return dict(label=label, category=category, explanation=reason, needsReview=bool(review))
