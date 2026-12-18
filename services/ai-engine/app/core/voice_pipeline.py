import re
from typing import Any, Dict, List
from .guardrails import NemoGuardrailsValidator

LANGUAGE_MATRIX: Dict[str, Dict[str, Any]] = {
    "en": {
        "name": "English",
        "native_nvidia_asr": True,
        "native_nvidia_tts": True,
        "native_nvidia_nmt": True,
        "adapter_mode": False,
        "support_disclosure": "Natively supported by NVIDIA Parakeet ASR, Magpie TTS, and Nemotron.",
    },
    "fr": {
        "name": "French (Français)",
        "native_nvidia_asr": True,
        "native_nvidia_tts": True,
        "native_nvidia_nmt": True,
        "adapter_mode": False,
        "support_disclosure": "Natively supported by NVIDIA Multilingual ASR, Magpie TTS, and NMT.",
    },
    "pt": {
        "name": "Portuguese (Português)",
        "native_nvidia_asr": True,
        "native_nvidia_tts": True,
        "native_nvidia_nmt": True,
        "adapter_mode": False,
        "support_disclosure": "Natively supported by NVIDIA Multilingual ASR, Magpie TTS, and NMT.",
    },
    "sn": {
        "name": "Shona (ChiShona)",
        "native_nvidia_asr": False,
        "native_nvidia_tts": False,
        "native_nvidia_nmt": False,
        "adapter_mode": True,
        "support_disclosure": "NVIDIA ASR/TTS does NOT natively cover ChiShona. Louisa Shona Lab Adapter active with human-reviewed glossary terms; unreviewed translations are marked UNVERIFIED_DRAFT.",
    },
    "nd": {
        "name": "Ndebele (isiNdebele)",
        "native_nvidia_asr": False,
        "native_nvidia_tts": False,
        "native_nvidia_nmt": False,
        "adapter_mode": True,
        "support_disclosure": "NVIDIA ASR/TTS does NOT natively cover isiNdebele. Louisa Ndebele Lab Adapter active with human-reviewed glossary terms; unreviewed translations are marked UNVERIFIED_DRAFT.",
    },
    "sw": {
        "name": "Swahili (Kiswahili)",
        "native_nvidia_asr": False,
        "native_nvidia_tts": False,
        "native_nvidia_nmt": False,
        "adapter_mode": True,
        "support_disclosure": "Swahili operates via Louisa Laboratory Terminology Adapter; human review required before releasing translated scientific conclusions.",
    },
}

REVIEWED_LAB_GLOSSARY: Dict[str, Dict[str, Dict[str, str]]] = {
    "sn": {
        "soil ph": {
            "term": "Huwandu hweAsidhi kana Arikaraini muIvhu (Soil pH)",
            "status": "HUMAN_REVIEWED",
        },
        "soil sample": {
            "term": "Sampuli yeIvhu",
            "status": "HUMAN_REVIEWED",
        },
        "pending": {
            "term": "Zvichiri kumirira kuongororwa",
            "status": "HUMAN_REVIEWED",
        },
        "turnaround time": {
            "term": "Nguva yekupedza ongororo",
            "status": "HUMAN_REVIEWED",
        },
        "drinking water": {
            "term": "Mvura yekunwa",
            "status": "HUMAN_REVIEWED",
        },
    },
    "nd": {
        "soil ph": {
            "term": "Izinga le-Asidi loba i-Alkaline emhlabathini (Soil pH)",
            "status": "HUMAN_REVIEWED",
        },
        "soil sample": {
            "term": "Isampuli yomhlabathi",
            "status": "HUMAN_REVIEWED",
        },
        "drinking water": {
            "term": "Amanzi okunatha",
            "status": "HUMAN_REVIEWED",
        },
        "turnaround time": {
            "term": "Isikhathi sokuqeda ukuhlolwa",
            "status": "HUMAN_REVIEWED",
        },
    },
}

ROLE_VOICE_PERMISSIONS: Dict[str, List[str]] = {
    "REGISTER_SAMPLE": ["SUPER_ADMIN", "LAB_OWNER", "LAB_MANAGER", "SENIOR_SCIENTIST", "LAB_SCIENTIST", "SAMPLE_RECEPTION", "RESEARCHER"],
    "QUERY_PENDING_TESTS": ["SUPER_ADMIN", "LAB_OWNER", "CEO_DIRECTOR", "LAB_MANAGER", "QUALITY_MANAGER", "SENIOR_SCIENTIST", "LAB_SCIENTIST", "SAMPLE_RECEPTION", "TECHNICIAN"],
    "FIND_SAMPLE": ["SUPER_ADMIN", "LAB_OWNER", "CEO_DIRECTOR", "LAB_MANAGER", "QUALITY_MANAGER", "SENIOR_SCIENTIST", "LAB_SCIENTIST", "SAMPLE_RECEPTION", "TECHNICIAN", "CLIENT", "AUDITOR", "RESEARCHER"],
    "COMPARE_HISTORICAL": ["SUPER_ADMIN", "LAB_OWNER", "LAB_MANAGER", "QUALITY_MANAGER", "SENIOR_SCIENTIST", "LAB_SCIENTIST", "RESEARCHER"],
    "GENERATE_DRAFT_REPORT": ["SUPER_ADMIN", "LAB_OWNER", "LAB_MANAGER", "QUALITY_MANAGER", "SENIOR_SCIENTIST", "LAB_SCIENTIST", "RESEARCHER"],
    "EXPLAIN_RESULT": ["SUPER_ADMIN", "LAB_OWNER", "CEO_DIRECTOR", "LAB_MANAGER", "QUALITY_MANAGER", "SENIOR_SCIENTIST", "LAB_SCIENTIST", "CLIENT", "RESEARCHER"],
    "EXECUTIVE_KPI": ["SUPER_ADMIN", "LAB_OWNER", "CEO_DIRECTOR", "LAB_MANAGER", "FINANCE_OFFICER"],
}


def parse_voice_command(
    transcript: str,
    user_role: str,
    language_code: str = "en",
    confirmed_high_risk: bool = False,
) -> Dict[str, Any]:
    guardrails = NemoGuardrailsValidator()
    safe_ok, safety_flags = guardrails.check_input(transcript, user_role)
    if not safe_ok:
        return {
            "allowed": False,
            "intent": "BLOCKED_BY_GUARDRAILS",
            "safety_flags": safety_flags,
            "requires_confirmation": False,
            "message": "Input blocked by NeMo Guardrails policy.",
        }

    high_risk = guardrails.detect_high_risk_action(transcript)
    if high_risk["is_high_risk"] and not confirmed_high_risk:
        return {
            "allowed": False,
            "intent": "HIGH_RISK_CONFIRMATION_REQUIRED",
            "requires_confirmation": True,
            "required_permission": high_risk["required_permission"],
            "message": high_risk["reason"],
        }

    t = transcript.lower().strip()
    intent = "GENERAL_SCIENTIFIC_QUERY"
    extracted: Dict[str, Any] = {}

    sample_match = re.search(r"\b(?:sample\s*(?:number|no|#)?\s*)([a-z0-9\-]+)", t)
    if sample_match:
        extracted["sample_ref"] = sample_match.group(1).upper()

    if "register" in t and "sample" in t:
        intent = "REGISTER_SAMPLE"
    elif "pending" in t and ("test" in t or "food" in t or "microbiology" in t):
        intent = "QUERY_PENDING_TESTS"
    elif "exceeded" in t or "overdue" in t or "turnaround" in t:
        if "department" in t or "longest" in t or "month" in t or "revenue" in t or "executive" in t:
            intent = "EXECUTIVE_KPI"
        else:
            intent = "QUERY_PENDING_TESTS"
    elif "revenue" in t or "quarter" in t or "executive summary" in t or "how many samples" in t:
        intent = "EXECUTIVE_KPI"
    elif "compare" in t and ("previous" in t or "soil" in t or "historical" in t):
        intent = "COMPARE_HISTORICAL"
    elif "generate" in t and "report" in t:
        intent = "GENERATE_DRAFT_REPORT"
    elif "explain" in t or "ph" in t:
        intent = "EXPLAIN_RESULT"
    elif "find" in t or "results for" in t or sample_match:
        intent = "FIND_SAMPLE"

    allowed_roles = ROLE_VOICE_PERMISSIONS.get(intent)
    if allowed_roles and user_role not in allowed_roles:
        return {
            "allowed": False,
            "intent": intent,
            "requires_confirmation": False,
            "message": f"Permission denied: role '{user_role}' is not authorised to execute '{intent}'.",
        }

    lang_meta = LANGUAGE_MATRIX.get(language_code, LANGUAGE_MATRIX["en"])
    glossary_hits = []
    for eng, item in REVIEWED_LAB_GLOSSARY.get(language_code, {}).items():
        if eng in t:
            glossary_hits.append({"english": eng, **item})

    return {
        "allowed": True,
        "intent": intent,
        "extracted": extracted,
        "requires_confirmation": False,
        "language_meta": lang_meta,
        "glossary_hits": glossary_hits,
    }
