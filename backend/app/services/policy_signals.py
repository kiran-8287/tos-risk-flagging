"""Consumer policy signals independent of provider, input format and clause ID."""
import re
import unicodedata


def normalize(text):
    text = unicodedata.normalize("NFKC", text).casefold().replace("’", "'")
    text = re.sub(r"\b(y|w|t) (ou[r]?|e|erms)\b", r"\1\2", text)
    return " ".join(text.split())


# Match nominal captions only. A standalone short policy must still be analysed.
CAPTION = re.compile(
    r"(?:(?:our|your|the|additional|general|entire|supplemental|paid|subscription|"
    r"third[ -]party|business|corporate|informal|batch|mandatory|legal|exclusive|"
    r"minimum|automatic|using|no|equitable|government|generally)\s+)*"
    r"(?:terms(?: of (?:use|service))?|who we are|what you can(?:not)? do|age|"
    r"registration|account(?:s| creation)?|access|software|feedback|accuracy|"
    r"domains|content|features|privacy|data (?:collection|use|sharing)|security|"
    r"services?|service credits|agreements?|billing|fees|payments?|refunds|"
    r"sharing information|information sharing|"
    r"subscription(?:s| content| term)?|cancellation(?: rights)?|renewal|"
    r"termination|suspension|appeals?|changes|discontinuation|indemnity|"
    r"disclaimer|warranties|limitation|liability|dispute resolution|"
    r"arbitration(?: forum| procedures)?|exceptions|class|jury trial waivers?|"
    r"severability|copyright complaints|assignment|trade controls|governing law|"
    r"jurisdiction|waiver|compliance|relief|export controls|evaluation|"
    r"ownership|similarity|use|reliance|inputs|outputs|actions|materials|"
    r"brand|ip rights|opt out|generally|delay in enforcing these terms)"
)


def is_caption(text):
    value = normalize(text).rstrip(".")
    value = re.sub(r"^\s*\d+(?:\.\d+)*[.)]?\s+", "", value)
    if len(value) > 76 or "\n" in text.strip() or any(c in value for c in "!?;:"):
        return False
    parts = re.split(r"(?:,\s*(?:and )?| (?:of|on|and|or|to) )", value)
    return all(CAPTION.fullmatch(p.removeprefix("these ")) for p in parts)


# The ordered checks distinguish who can exercise a power and who benefits.
# A condition on an adverse action does not itself protect the consumer.
PROTECTIONS = [
    ("Appeal", r"you (?:can|may|have the right to) (?:file an appeal|appeal|contest|challenge)",
     "Provides a way to contest an action."),
    ("User control", r"you (?:can|may|are free to|have the right to) (?:cancel|close|delete|terminate|stop using|stop accessing|opt out)|you do not want .{0,100}you can opt out",
     "Gives the user a choice to leave, cancel or decline. Check deadlines."),
    ("Ownership", r"you .{0,15}retain .{0,40}(?:right|ownership)|we (?:hereby )?assign (?:to you|you|.{0,40}rights? .{0,20}to you)",
     "Preserves or transfers rights to the user."),
    ("Notice", r"we (?:will|shall) (?:give|provide|inform|notify|send).{0,90}(?:before|advance|days.{0,3} notice|prior notice|notice to you)",
     "Commits to notification before a change or loss of access."),
    ("Remedies", r"do not override .{0,35}(?:law|rights)|(?:does not|do not) (?:prevent|restrict) .{0,60}(?:settlement|court|claim)|does not require .{0,80}arbitration.{0,100}small claims|(?:limitations|deadlines?).{0,35}(?:tolled|paused)|will not seek .{0,30}fees",
     "Preserves a remedy or limits a burden in the dispute process."),
    ("Reimbursement", r"we will .{0,70}(?:refund (?:you|for)|make the reimbursement|acknowledge your cancellation|accept .{0,25}fees before)",
     "Promises reimbursement, confirmation or a choice before charging."),
]

RISKS = [
    ("Warranty exclusions", r"(?:provided|available).{0,35}\bas[ -]is\b|(?:disclaim|exclude|make no|without).{0,52}warrant(?:y|ies)|(?:we|provider).{0,25}(?:do not|don't|cannot) (?:warrant|guarantee)|(?:your|user's) (?:own |sole )?risk\b",
     "The provider disclaims assurances or places performance risk on the user."),
    ("Liability", r"neither (?:we|us|our).{0,95}liable|(?:we|our|company|provider|us).{0,55}(?:not (?:be |held |be held )?(?:liable|responsible)|no liability)|(?:we|our).{0,60}not .{0,25}accept responsibility|(?:total|aggregate|maximum|our) liability.{0,100}(?:exceed|capped|limited|greater|lesser)|(?:limit|exclude) our (?:liability|responsibilities)|intended third.{0,10}party beneficiaries",
     "Limits potential compensation or extends a limitation to other parties."),
    ("Account access", r"(?:we|provider|company) (?:also )?(?:may|can|reserve the right to|have the right to|will|might).{0,100}(?:suspend|terminate|revoke|deactivate|disable|discontinue|delete|downgrade).{0,80}(?:subscription|account|access|services?|content|data)|(?:your )?(?:access|account|subscription) (?:can|may|will) be (?:revoked|terminated|suspended|deleted)|upon termination.{0,110}delete",
     "The provider may remove access, content or stored information. Check grounds and notice."),
    ("Account responsibility", r"you (?:are|will be) (?:solely )?responsible for all (?:activities|activity|actions)",
     "Responsibility for all account activity can include misuse."),
    ("Organisation access", r"(?:account|organization|organisation).{0,160}(?:administrator.{0,80}(?:monitor|control|access)|added to .{0,50}business account|may not provide .{0,20}notice)",
     "An organisation may gain control or receive access without separate notice."),
    ("Content use", r"(?:we (?:may|can|will)|right to) use (?:your )?(?:content|materials|feedback|it).{0,160}(?:improve|develop|without restriction|however we choose|compensation)|(?:we will|we may) (?:store .{0,30}conversation|use .{0,40}(?:model training|train our))",
     "Check reuse of submissions, training exceptions and compensation."),
    ("Pricing", r"we (?:may|can|reserve the right to|have the right to) (?:increase|change|modify|make changes to) (?:the |our )?(?:fees|prices)|(?:agree|consent) to .{0,15}increase in fees|(?:we|us).{0,50}charge.{0,70}(?:periodic basis|each renewal)|to avoid renewal.{0,80}at least|not (?:be )?entitled to .{0,10}refund",
     "Pricing or cancellation rules may create further charges or limit refunds."),
    ("Dispute restrictions", r"agree.{0,130}(?:mandatory arbitration|class action waiver)|(?:through|by|to|in) (?:final and )?binding arbitration|(?:actions|arbitrations).{0,65}(?:are prohibited|not permitted)|individual (?:basis|relief) (?:only|is available)|(?:waive|give up).{0,70}(?:trial|jury|opposition|claims)|exclusive authority to resolve|(?:exclusively in|exclusive jurisdiction of).{0,80}court|(?:must|agree to) .{0,45}(?:resolve .{0,25}informally|attend .{0,30}conference)|after completing arbitration",
     "May constrain available remedies, venue or how a dispute can proceed."),
    ("Transfer and assignment", r"you (?:may not|cannot) (?:assign|transfer)|(?:not be|cannot be) (?:transferred|assigned) by you|we (?:may|can) assign (?:our|these|this)",
     "Transfer rights may be unequal. Check whose consent is required."),
    ("Changes and acceptance", r"by (?:using|accessing|continuing).{0,65}you agree to (?:the|these|our) terms|we (?:may|can) (?:revise and |update or )?(?:update|modify|change|revise) (?:these|the|our) terms|changes.{0,40}effective (?:immediately|as soon)|if you (?:do not|don't) (?:accept|agree).{0,60}must stop|(?:automatically update|update automatically|automatic updates).{0,90}(?:software|version|notice)|(?:supersede|replace).{0,60}(?:prior|previous|earlier)|failure to enforce.{0,50}not a waiver",
     "Check acceptance by use, later changes and whether earlier commitments remain enforceable."),
]

INFORMATION = re.compile(
    r"^(?:thank you for|welcome to|effective[: —]|published:|for (?:more|further) (?:information|details)|"
    r"our mission|(?:these|the) terms (?:apply to|govern|form an agreement)|"
    r".{1,32} is an? .{0,50}(?:company|organisation|organization)\b|"
    r"(?:we|our) (?:are constantly working|appreciate feedback|are using all caps|privacy policy (?:explains|describes))|"
    r"our (?:software|services) may include|(?:the )?arbitrator (?:will be|has the authority to grant motions)|"
    r"the arbitration will be conducted|(?:any )?settlement offer amounts|"
    r"(?:for example, |some examples of ).{0,30}(?:changes|update)|"
    r"your (?:address|telephone number),|(?:a|an) (?:statement|description|physical or electronic signature) (?:of|by|that)|"
    r"(?:you (?:may|must) not )?(?:interfere with|represent that output)|"
    r"(?:[a-z ]+ law will govern|you must comply with (?:all )?applicable)|"
    r"we (?:and our .{0,18} )?(?:own|retain) all (?:of our|rights)|"
    r".{0,55}(?:may not apply to you|govern use of|license terms apply))"
)

# One ordered registry is the source of truth for deterministic labels. Explicit
# adverse rules precede protections so a promise elsewhere cannot erase a risk.
# The final entries retain the original review.py topics absent from these rules.
RULES = [
    ("Risky", "Restricted control", r"\b(?:you|customers?) (?:cannot|may not|can't|are not allowed to) (?:cancel|appeal|delete|opt out)",
     "Restricts cancellation, deletion or access to a remedy."),
    ("Safe", "Explicit protection", r"\bwe (?:will |shall |do |can )?(?:never|not) (?:suspend|terminate|delete|share|sell|revoke|disable)\b",
     "The provider expressly rules out this action."),
    *(("Risky", topic, pattern, hint) for topic, pattern, hint in RISKS),
    *(("Safe", topic, pattern, hint) for topic, pattern, hint in PROTECTIONS),
    ("Risky", "Data sales", r"\b(?:sell|moneti[sz]e|sold|commercially exploit)\b.{0,50}\b(?:information|data|profiles?)\b|\b(?:information|data|profiles?)\b.{0,40}\b(?:sold|moneti[sz]ed)\b",
     "Check whether personal information can be sold or monetized."),
    ("Risky", "Renewal", r"automatic(?:ally)?\s+(?:renew|charg)|renew\w* automatically",
     "Check when recurring charges start and how to cancel."),
    ("Risky", "Refunds", r"\b(?:non[- ]?\s*refundable|no refunds?|(?:fees|payments|charges).{0,25}not be refunded|will not (?:issue|provide) refunds?)\b",
     "Check which payments can be recovered after cancellation."),
    ("Risky", "Indemnity", r"\bindemnify\b|hold .{1,40}harmless",
     "Check who must cover claims, losses or legal expenses."),
    ("Risky", "Content rights", r"(?:perpetual|irrevocable).{0,90}licen[cs]e",
     "Check whether rights over your content continue after you leave."),
    ("Risky", "Retention", r"(?:store|keep|retain).{0,60}(?:indefinitely|forever)",
     "Check whether retained information has a deletion deadline."),
    ("Risky", "Fee changes", r"(?:increase in fees|change.{0,18}(?:our |the )?(?:fees|prices))",
     "Check notice periods and whether continued use accepts a price increase."),
    ("Risky", "Model training", r"(?:input|output|content|data|materials).{0,65}(?:train.{0,35}model|model training)",
     "Check what is used for training and whether you can opt out."),
    ("Neutral", "Information", INFORMATION.pattern,
     "Describes scope, procedure or background without a clear individual safeguard or burden."),
]


def interpret(text, previous=""):
    v = normalize(text)
    conditional = re.search(r"\b(unless|except|but|however|without|if|consent|permission|opt out)\b", v)
    for label, category, pattern, hint in RULES:
        if not re.search(pattern, v):
            continue
        if category == "Explicit protection" and conditional:
            return "Neutral", "Qualified promise", "Read the exception before relying on this promise."
        if category == "Information" and re.search(r"\b(?:terminate|sell|waive|indemnify|liable|suspend|irrevocable|non-refundable)\b", v):
            continue
        return label, category, hint
    if re.search(r"(?:suspend|terminate|delete).{0,70}(?:if|when|determine):$", normalize(previous)) and re.search(r"(?:risk|harm|discretion)", v):
        return "Risky", "Enforcement grounds", "The preceding enforcement power depends on a broad assessment of harm."
    return None
