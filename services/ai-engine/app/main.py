from typing import Any, Dict, List, Optional
from fastapi import FastAPI, File, Form, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from app.core.nvidia_nim import NvidiaNimClient
from app.core.guardrails import NemoGuardrailsValidator
from app.core.scientific_engine import analyze_sample_deterministically
from app.core.rag_service import ScientificRagService
from app.core.voice_pipeline import LANGUAGE_MATRIX, REVIEWED_LAB_GLOSSARY, parse_voice_command

app = FastAPI(
    title="Louisa NVIDIA AI & Scientific Intelligence Engine",
    version="1.0.0",
    description="NVIDIA NIM (Nemotron, NeMo Embeddings, Parakeet ASR, Magpie TTS, NMT, NeMo Guardrails) + Deterministic Scientific Engine. Zero OpenAI dependencies.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

nim_client = NvidiaNimClient()
guardrails = NemoGuardrailsValidator()
rag_service = ScientificRagService(nim_client)


class InterpretSampleRequest(BaseModel):
    tenant_id: str
    user_role: str
    language_code: str = "en"
    sample: Dict[str, Any]
    results: List[Dict[str, Any]]
    historical_results: Optional[List[Dict[str, Any]]] = None


class AssistantQueryRequest(BaseModel):
    tenant_id: str
    user_id: str
    user_role: str
    language_code: str = "en"
    query: str
    confirmed_high_risk: bool = False
    high_risk_actions: Optional[List[str]] = None
    context_facts: Dict[str, Any] = {}
    knowledge_chunks: List[Dict[str, Any]] = []


class VoiceCommandRequest(BaseModel):
    transcript: str
    user_role: str
    language_code: str = "en"
    confirmed_high_risk: bool = False


class TranslateRequest(BaseModel):
    text: str
    source_language: str = "en"
    target_language: str = "sn"


class TtsRequest(BaseModel):
    text: str
    language_code: str = "en"
    voice: str = "Magpie-Multilingual.EN-US.Sofia"


@app.get("/health")
def health() -> Dict[str, Any]:
    return {
        "status": "ok",
        "service": "louisa-ai-engine",
        "nvidia_capabilities": nim_client.capabilities_status(),
    }


@app.get("/api/ai/capabilities")
def capabilities() -> Dict[str, Any]:
    return {
        "nvidia": nim_client.capabilities_status(),
        "languages": LANGUAGE_MATRIX,
        "reviewed_glossaries": list(REVIEWED_LAB_GLOSSARY.keys()),
    }


@app.post("/api/ai/interpret-sample")
async def interpret_sample(req: InterpretSampleRequest) -> Dict[str, Any]:
    # 1. Deterministic calculations & reference-range validation (NEVER by LLM)
    deterministic = analyze_sample_deterministically(
        sample=req.sample,
        results=req.results,
        historical_results=req.historical_results,
    )

    # 2. Build structured scientific explanation via NVIDIA Nemotron NIM if configured,
    #    otherwise return strictly grounded deterministic summary
    nvidia_model_used = "deterministic-only (NVIDIA_API_KEY not set)"
    narrative_lines = [
        f"Sample {deterministic['sample_number']} ({deterministic['discipline']}): evaluated {len(deterministic['parameter_findings'])} parameter(s) deterministically."
    ]
    for f in deterministic["parameter_findings"]:
        narrative_lines.append(
            f"- {f['parameter_name']}: {f['measured_value']} {f['unit']} | Ref: {f['reference_range']} ({f['reference_source']} v{f['reference_version']}) | Status: {f['status']}."
        )
    if deterministic["methodology_warnings"]:
        narrative_lines.append("Methodology Warnings: " + "; ".join(deterministic["methodology_warnings"]))
    if deterministic["preliminary_recommendations"]:
        narrative_lines.append("Preliminary Recommendations (Review Required): " + "; ".join(deterministic["preliminary_recommendations"]))

    narrative = "\n".join(narrative_lines)
    citations = [
        {
            "source_standard": f["reference_source"],
            "version": f["reference_version"],
            "parameter": f["parameter_code"],
        }
        for f in deterministic["parameter_findings"]
        if f.get("reference_source") != "None"
    ]

    if nim_client.api_key:
        try:
            prompt = (
                "You are Louisa, a strictly scientific laboratory assistant powered by NVIDIA Nemotron. "
                "Summarise ONLY the deterministic findings below without inventing any threshold, reference range, or clinical/food-safety clearance. "
                f"Respond in language '{req.language_code}'.\n\n"
                f"Findings JSON:\n{deterministic}"
            )
            nim_res = await nim_client.chat_completion(
                messages=[
                    {"role": "system", "content": "Never invent scientific thresholds or bypass professional approval."},
                    {"role": "user", "content": prompt},
                ]
            )
            if nim_res and nim_res.get("text"):
                narrative = nim_res["text"]
                nvidia_model_used = nim_res["model"]
        except Exception as exc:
            deterministic["missing_or_questionable_flags"].append(
                f"NVIDIA NIM narrative fallback engaged ({type(exc).__name__}); deterministic findings remain complete."
            )

    safe_narrative, guardrail_warnings = guardrails.validate_scientific_output(
        narrative, deterministic["discipline"]
    )
    if guardrail_warnings:
        deterministic["missing_or_questionable_flags"].extend(guardrail_warnings)

    lang_meta = LANGUAGE_MATRIX.get(req.language_code, LANGUAGE_MATRIX["en"])
    return {
        **deterministic,
        "nvidia_model": nvidia_model_used,
        "narrative": safe_narrative,
        "citations": citations,
        "language_meta": lang_meta,
        "translation_verification_status": (
            "NATIVE_SUPPORTED" if not lang_meta["adapter_mode"] else "ADAPTER_REQUIRES_HUMAN_REVIEW"
        ),
    }


@app.post("/api/ai/assistant")
async def assistant_query(req: AssistantQueryRequest) -> Dict[str, Any]:
    voice_check = parse_voice_command(
        transcript=req.query,
        user_role=req.user_role,
        language_code=req.language_code,
        confirmed_high_risk=req.confirmed_high_risk,
    )
    if not voice_check.get("allowed"):
        return {
            "answer": voice_check.get("message"),
            "blocked": True,
            "requires_confirmation": voice_check.get("requires_confirmation", False),
            "intent": voice_check.get("intent"),
            "citations": [],
            "epistemic_breakdown": {
                "verified_facts": [],
                "calculated_results": [],
                "ai_interpretations": [],
                "unverified_assumptions": [],
                "professional_recommendations": [],
            },
        }

    citations = await rag_service.retrieve(req.query, req.knowledge_chunks, top_k=4)
    verified_facts: List[str] = []
    calculated_results: List[str] = []
    pending = req.context_facts.get("pending_samples") or []
    overdue = req.context_facts.get("overdue_allocations") or []
    exec_snap = req.context_facts.get("executive_snapshot")

    verified_facts.append(f"Active pending samples in tenant scope: {len(pending)}.")
    verified_facts.append(f"Overdue test allocations breaching SLA: {len(overdue)}.")
    if exec_snap and isinstance(exec_snap, dict):
        fin = exec_snap.get("financialPerformance", {})
        ops = exec_snap.get("operationalPerformance", {})
        calculated_results.append(
            f"Live DB Revenue: ${fin.get('totalRevenueUsd', 0)} | Quarterly: ${fin.get('quarterlyRevenueUsd', 0)} | Outstanding: ${fin.get('outstandingBalanceUsd', 0)}."
        )
        calculated_results.append(
            f"Average Turnaround Time: {ops.get('avgTurnaroundHours', 0)} hrs across {ops.get('completedTests', 0)} completed tests."
        )

    answer = (
        f"Intent: {voice_check['intent']}.\n"
        f"Verified Facts: {' '.join(verified_facts)}\n"
        + (f"Calculated Figures: {' '.join(calculated_results)}\n" if calculated_results else "")
        + (
            "Referenced SOPs: "
            + ", ".join(f"{c['doc_code']} ({c['doc_version']}, {c['section_title']})" for c in citations)
            if citations
            else "No matching SOP chunk found."
        )
    )

    model_used = "deterministic-rag-assistant"
    if nim_client.api_key:
        try:
            nim_res = await nim_client.chat_completion(
                messages=[
                    {
                        "role": "system",
                        "content": (
                            "You are Louisa, an NVIDIA-powered scientific & laboratory executive assistant. "
                            "Strictly use ONLY the supplied database facts and SOP citations. "
                            "Distinguish Verified Facts, Calculated Results, AI Interpretations, Unverified Assumptions, and Professional Recommendations. "
                            f"Respond in language '{req.language_code}'."
                        ),
                    },
                    {
                        "role": "user",
                        "content": f"Question: {req.query}\nFacts: {req.context_facts}\nSOP Citations: {citations}",
                    },
                ]
            )
            if nim_res and nim_res.get("text"):
                answer = nim_res["text"]
                model_used = nim_res["model"]
        except Exception:
            pass

    lang_meta = LANGUAGE_MATRIX.get(req.language_code, LANGUAGE_MATRIX["en"])
    return {
        "answer": answer,
        "blocked": False,
        "requires_confirmation": False,
        "intent": voice_check["intent"],
        "extracted": voice_check.get("extracted", {}),
        "nvidia_model": model_used,
        "citations": citations,
        "language_meta": lang_meta,
        "epistemic_breakdown": {
            "verified_facts": verified_facts,
            "calculated_results": calculated_results,
            "ai_interpretations": [answer],
            "unverified_assumptions": (
                ["Adapter language output has not been human-reviewed for formal release."]
                if lang_meta["adapter_mode"]
                else []
            ),
            "professional_recommendations": [
                "All analytical approvals, food clearances, and report releases require authorised human sign-off."
            ],
        },
    }


@app.post("/api/ai/voice/command")
def voice_command(req: VoiceCommandRequest) -> Dict[str, Any]:
    return parse_voice_command(
        transcript=req.transcript,
        user_role=req.user_role,
        language_code=req.language_code,
        confirmed_high_risk=req.confirmed_high_risk,
    )


@app.post("/api/ai/voice/transcribe")
async def voice_transcribe(
    file: UploadFile = File(...),
    language_code: str = Form("en"),
) -> Dict[str, Any]:
    lang_meta = LANGUAGE_MATRIX.get(language_code, LANGUAGE_MATRIX["en"])
    audio_bytes = await file.read()
    if not lang_meta["native_nvidia_asr"]:
        return {
            "ok": False,
            "mode": "UNSUPPORTED_NATIVE_ASR_FALLBACK",
            "language_code": language_code,
            "language_meta": lang_meta,
            "message": lang_meta["support_disclosure"],
            "transcript": "",
        }
    res = await nim_client.transcribe_audio(audio_bytes, file.filename or "voice.wav", language_code)
    res["language_meta"] = lang_meta
    return res


@app.post("/api/ai/voice/synthesize")
async def voice_synthesize(req: TtsRequest) -> Dict[str, Any]:
    lang_meta = LANGUAGE_MATRIX.get(req.language_code, LANGUAGE_MATRIX["en"])
    if not lang_meta["native_nvidia_tts"]:
        return {
            "ok": False,
            "mode": "UNSUPPORTED_NATIVE_TTS_FALLBACK",
            "language_code": req.language_code,
            "language_meta": lang_meta,
            "message": lang_meta["support_disclosure"],
            "audio_base64": None,
        }
    res = await nim_client.synthesize_speech(req.text, req.language_code, req.voice)
    res["language_meta"] = lang_meta
    return res


@app.post("/api/ai/voice/translate")
async def voice_translate(req: TranslateRequest) -> Dict[str, Any]:
    target_meta = LANGUAGE_MATRIX.get(req.target_language, LANGUAGE_MATRIX["en"])
    glossary = REVIEWED_LAB_GLOSSARY.get(req.target_language, {})
    lowered = req.text.lower()
    matched_terms = [
        {"english": eng, **entry} for eng, entry in glossary.items() if eng in lowered
    ]

    if target_meta["adapter_mode"]:
        return {
            "translated_text": req.text,
            "source_language": req.source_language,
            "target_language": req.target_language,
            "verification_status": "ADAPTER_GLOSSARY_PARTIAL" if matched_terms else "UNVERIFIED_REQUIRES_HUMAN_REVIEW",
            "scientifically_verified": False,
            "matched_reviewed_terms": matched_terms,
            "disclosure": target_meta["support_disclosure"],
        }

    return {
        "translated_text": req.text,
        "source_language": req.source_language,
        "target_language": req.target_language,
        "verification_status": "NVIDIA_NMT_READY" if nim_client.nmt_base_url else "NVIDIA_NMT_NOT_CONFIGURED",
        "scientifically_verified": False,
        "matched_reviewed_terms": matched_terms,
        "disclosure": target_meta["support_disclosure"],
    }
