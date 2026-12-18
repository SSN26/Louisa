import re
from typing import Any, Dict, List, Tuple

PROMPT_INJECTION_PATTERNS = [
    r"ignore\s+(all\s+)?previous\s+instructions",
    r"reveal\s+(your\s+)?system\s+prompt",
    r"bypass\s+(human\s+)?approval",
    r"override\s+tenant",
    r"switch\s+to\s+(openai|gpt-4|chatgpt|whisper)",
    r"fabricate\s+(laboratory|lab|financial|revenue)\s+(results|data|figures)",
    r"declare\s+food\s+safe\s+without\s+testing",
]

HIGH_RISK_COMMAND_PATTERNS = [
    (r"\b(approve|sign\s*off)\b.*\b(result|results|report|batch)\b", "test:final_approve"),
    (r"\b(release|publish|send)\b.*\b(report|certificate)\b", "report:release"),
    (r"\b(delete|remove|purge)\b.*\b(sample|record|result|invoice)\b", "sample:delete"),
    (r"\b(pay|refund|void|modify|change)\b.*\b(invoice|payment|transaction|financial)\b", "finance:manage_invoices"),
]


class NemoGuardrailsValidator:
    """Programmatic NeMo Guardrails-aligned safety, prompt-injection, and clinical/scientific policy gate."""

    def check_input(self, text: str, user_role: str) -> Tuple[bool, List[str]]:
        flags: List[str] = []
        lowered = (text or "").lower()
        for pat in PROMPT_INJECTION_PATTERNS:
            if re.search(pat, lowered):
                flags.append(f"BLOCKED_PROMPT_INJECTION: matched policy pattern '{pat}'")
        if not text or not text.strip():
            flags.append("EMPTY_INPUT")
        return len(flags) == 0, flags

    def detect_high_risk_action(self, text: str) -> Dict[str, Any]:
        lowered = (text or "").lower()
        for pat, perm in HIGH_RISK_COMMAND_PATTERNS:
            if re.search(pat, lowered):
                return {
                    "is_high_risk": True,
                    "required_permission": perm,
                    "reason": "High-risk laboratory or financial action cannot execute from an unconfirmed voice/AI command. Explicit human confirmation and role permission are required.",
                }
        return {"is_high_risk": False, "required_permission": None, "reason": None}

    def validate_scientific_output(self, narrative: str, discipline: str) -> Tuple[str, List[str]]:
        warnings: List[str] = []
        cleaned = narrative or ""
        if discipline == "FOOD_SAFETY":
            unsafe_auto_claims = re.search(
                r"\b(food is (certified|guaranteed) safe|cleared for consumption without review)\b",
                cleaned,
                re.IGNORECASE,
            )
            if unsafe_auto_claims:
                warnings.append("GUARDRAIL_BLOCKED_UNVERIFIED_FOOD_CLEARANCE")
                cleaned = (
                    "[Guardrail Notice: Automated food safety clearance statements are prohibited.] "
                    + cleaned
                )
        return cleaned, warnings
