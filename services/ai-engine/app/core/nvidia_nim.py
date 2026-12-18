import os
import re
from typing import Any, Dict, List, Optional
import httpx

DEFAULT_NVIDIA_BASE_URL = "https://integrate.api.nvidia.com/v1"
DEFAULT_NVIDIA_LLM_MODEL = "nvidia/llama-3.3-nemotron-super-49b-v1"
DEFAULT_NVIDIA_EMBED_MODEL = "nvidia/nv-embedqa-e5-v5"
DEFAULT_NVIDIA_ASR_MODEL = "nvidia/parakeet-ctc-1.1b-asr"
DEFAULT_NVIDIA_TTS_MODEL = "nvidia/magpie-tts-multilingual"
DEFAULT_NVIDIA_NMT_MODEL = "nvidia/riva-nmt-megatron"

DISALLOWED_OPENAI_HOST_RE = re.compile(
    r"(api\.openai\.com|openai\.azure\.com|oai\.azure\.com)", re.IGNORECASE
)
DISALLOWED_OPENAI_MODEL_RE = re.compile(
    r"^(gpt-|o1-|o3-|o4-|text-embedding-|whisper-1|tts-1|dall-e)", re.IGNORECASE
)


def assert_nvidia_only_config(base_url: Optional[str], model: Optional[str] = None) -> None:
    if base_url and DISALLOWED_OPENAI_HOST_RE.search(base_url):
        raise ValueError(
            f"PROHIBITED PROVIDER ERROR: OpenAI endpoint '{base_url}' is strictly forbidden in Louisa."
        )
    if model and DISALLOWED_OPENAI_MODEL_RE.match(model.strip()):
        raise ValueError(
            f"PROHIBITED MODEL ERROR: OpenAI model '{model}' is strictly forbidden in Louisa."
        )


class NvidiaNimClient:
    """NVIDIA NIM, NeMo, Riva ASR/TTS/NMT, and Triton client with zero OpenAI dependencies."""

    def __init__(self) -> None:
        self.api_key = os.getenv("NVIDIA_API_KEY", "").strip()
        self.base_url = os.getenv("NVIDIA_BASE_URL", DEFAULT_NVIDIA_BASE_URL).strip().rstrip("/")
        self.llm_model = os.getenv("NVIDIA_LLM_MODEL", DEFAULT_NVIDIA_LLM_MODEL).strip()
        self.embed_model = os.getenv("NVIDIA_EMBED_MODEL", DEFAULT_NVIDIA_EMBED_MODEL).strip()
        self.asr_base_url = os.getenv("NVIDIA_ASR_BASE_URL", "").strip().rstrip("/")
        self.asr_model = os.getenv("NVIDIA_ASR_MODEL", DEFAULT_NVIDIA_ASR_MODEL).strip()
        self.tts_base_url = os.getenv("NVIDIA_TTS_BASE_URL", "").strip().rstrip("/")
        self.tts_model = os.getenv("NVIDIA_TTS_MODEL", DEFAULT_NVIDIA_TTS_MODEL).strip()
        self.nmt_base_url = os.getenv("NVIDIA_NMT_BASE_URL", "").strip().rstrip("/")
        self.nmt_model = os.getenv("NVIDIA_NMT_MODEL", DEFAULT_NVIDIA_NMT_MODEL).strip()
        self.triton_url = os.getenv("TRITON_SERVER_URL", "").strip().rstrip("/")

        assert_nvidia_only_config(self.base_url, self.llm_model)
        assert_nvidia_only_config(self.asr_base_url, self.asr_model)
        assert_nvidia_only_config(self.tts_base_url, self.tts_model)
        assert_nvidia_only_config(self.nmt_base_url, self.nmt_model)

    def capabilities_status(self) -> Dict[str, Any]:
        return {
            "provider": "NVIDIA_AI_ONLY",
            "openai_prohibited_enforced": True,
            "nim_llm_configured": bool(self.api_key),
            "nim_base_url": self.base_url,
            "llm_model": self.llm_model,
            "embed_model": self.embed_model,
            "asr_nim_configured": bool(self.asr_base_url and self.api_key),
            "asr_model": self.asr_model,
            "tts_nim_configured": bool(self.tts_base_url and self.api_key),
            "tts_model": self.tts_model,
            "nmt_nim_configured": bool(self.nmt_base_url and self.api_key),
            "nmt_model": self.nmt_model,
            "triton_configured": bool(self.triton_url),
        }

    async def chat_completion(
        self,
        messages: List[Dict[str, str]],
        temperature: float = 0.2,
        max_tokens: int = 900,
    ) -> Optional[Dict[str, Any]]:
        if not self.api_key:
            return None
        assert_nvidia_only_config(self.base_url, self.llm_model)
        headers = {
            "Authorization": f"Bearer {self.api_key}",
            "Content-Type": "application/json",
        }
        payload = {
            "model": self.llm_model,
            "messages": messages,
            "temperature": temperature,
            "top_p": 0.9,
            "max_tokens": max_tokens,
        }
        async with httpx.AsyncClient(timeout=40.0) as client:
            resp = await client.post(f"{self.base_url}/chat/completions", headers=headers, json=payload)
            resp.raise_for_status()
            data = resp.json()
            text = data.get("choices", [{}])[0].get("message", {}).get("content", "")
            return {
                "text": str(text).strip(),
                "model": data.get("model", self.llm_model),
                "usage": data.get("usage", {}),
            }

    async def embed_texts(self, texts: List[str], input_type: str = "query") -> Optional[List[List[float]]]:
        if not self.api_key or not texts:
            return None
        assert_nvidia_only_config(self.base_url, self.embed_model)
        headers = {
            "Authorization": f"Bearer {self.api_key}",
            "Content-Type": "application/json",
        }
        payload = {
            "model": self.embed_model,
            "input": texts,
            "input_type": input_type,
            "encoding_format": "float",
            "truncate": "END",
        }
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.post(f"{self.base_url}/embeddings", headers=headers, json=payload)
            resp.raise_for_status()
            data = resp.json()
            return [item["embedding"] for item in data.get("data", [])]

    async def transcribe_audio(self, audio_bytes: bytes, filename: str, language: str) -> Dict[str, Any]:
        if not self.asr_base_url or not self.api_key:
            return {
                "ok": False,
                "mode": "UNCONFIGURED_NIM_ASR",
                "message": "NVIDIA ASR NIM (NVIDIA_ASR_BASE_URL / NVIDIA_API_KEY) is not configured in this environment. Use browser speech input or text fallback.",
                "transcript": "",
            }
        assert_nvidia_only_config(self.asr_base_url, self.asr_model)
        headers = {"Authorization": f"Bearer {self.api_key}"}
        files = {"file": (filename or "audio.wav", audio_bytes, "audio/wav")}
        data = {"language": language, "model": self.asr_model}
        async with httpx.AsyncClient(timeout=45.0) as client:
            resp = await client.post(f"{self.asr_base_url}/v1/audio/transcriptions", headers=headers, files=files, data=data)
            resp.raise_for_status()
            body = resp.json()
            return {
                "ok": True,
                "mode": "NVIDIA_ASR_NIM",
                "model": self.asr_model,
                "transcript": body.get("text", ""),
            }

    async def synthesize_speech(self, text: str, language: str, voice: str = "Magpie-Multilingual.EN-US.Sofia") -> Dict[str, Any]:
        if not self.tts_base_url or not self.api_key:
            return {
                "ok": False,
                "mode": "UNCONFIGURED_NIM_TTS",
                "message": "NVIDIA Magpie TTS NIM (NVIDIA_TTS_BASE_URL / NVIDIA_API_KEY) is not configured. Browser speech synthesis / text output active.",
                "audio_base64": None,
            }
        assert_nvidia_only_config(self.tts_base_url, self.tts_model)
        headers = {"Authorization": f"Bearer {self.api_key}", "Content-Type": "application/json"}
        payload = {"text": text, "language": language, "voice": voice, "model": self.tts_model}
        async with httpx.AsyncClient(timeout=45.0) as client:
            resp = await client.post(f"{self.tts_base_url}/v1/audio/synthesize", headers=headers, json=payload)
            resp.raise_for_status()
            import base64
            return {
                "ok": True,
                "mode": "NVIDIA_TTS_NIM",
                "model": self.tts_model,
                "content_type": resp.headers.get("content-type", "audio/wav"),
                "audio_base64": base64.b64encode(resp.content).decode("ascii"),
            }
