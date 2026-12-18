import re
from typing import Any, Dict, List, Optional
import numpy as np
from .nvidia_nim import NvidiaNimClient


def _tokenize(text: str) -> set[str]:
    return set(re.findall(r"[a-z0-9_]+", (text or "").lower()))


def _cosine(a: List[float], b: List[float]) -> float:
    va = np.array(a, dtype=np.float32)
    vb = np.array(b, dtype=np.float32)
    denom = float(np.linalg.norm(va) * np.linalg.norm(vb))
    if denom == 0.0:
        return 0.0
    return float(np.dot(va, vb) / denom)


class ScientificRagService:
    """Hybrid NVIDIA NeMo Embeddings + lexical retrieval over verified SOPs and reference docs."""

    def __init__(self, nim_client: NvidiaNimClient) -> None:
        self.nim_client = nim_client

    async def retrieve(
        self,
        query: str,
        chunks: List[Dict[str, Any]],
        top_k: int = 4,
    ) -> List[Dict[str, Any]]:
        if not chunks:
            return []

        q_tokens = _tokenize(query)
        scored: List[tuple[float, Dict[str, Any]]] = []

        # Optional live NVIDIA embeddings if NIM API key is configured
        q_vec: Optional[List[float]] = None
        doc_vecs: Optional[List[List[float]]] = None
        if self.nim_client.api_key and len(chunks) <= 25:
            try:
                q_vecs = await self.nim_client.embed_texts([query], input_type="query")
                d_vecs = await self.nim_client.embed_texts(
                    [f"{c.get('doc_title', '')} {c.get('section_title', '')} {c.get('content', '')}" for c in chunks],
                    input_type="passage",
                )
                if q_vecs and d_vecs and len(d_vecs) == len(chunks):
                    q_vec = q_vecs[0]
                    doc_vecs = d_vecs
            except Exception:
                q_vec = None
                doc_vecs = None

        for idx, chunk in enumerate(chunks):
            c_tokens = _tokenize(
                f"{chunk.get('doc_code', '')} {chunk.get('doc_title', '')} {chunk.get('section_title', '')} {chunk.get('content', '')}"
            )
            overlap = len(q_tokens.intersection(c_tokens))
            lexical = overlap / max(1, len(q_tokens))
            semantic = _cosine(q_vec, doc_vecs[idx]) if (q_vec and doc_vecs) else 0.0
            score = (0.65 * semantic + 0.35 * lexical) if (q_vec and doc_vecs) else lexical
            scored.append((score, chunk))

        scored.sort(key=lambda pair: pair[0], reverse=True)
        top = [
            {
                "doc_code": c.get("doc_code"),
                "doc_title": c.get("doc_title"),
                "doc_version": c.get("doc_version"),
                "section_title": c.get("section_title"),
                "discipline": c.get("discipline"),
                "relevance_score": round(float(s), 4),
                "excerpt": c.get("content", "")[:400],
            }
            for s, c in scored[:top_k]
            if s > 0
        ]
        if not top and chunks:
            first = chunks[0]
            top = [
                {
                    "doc_code": first.get("doc_code"),
                    "doc_title": first.get("doc_title"),
                    "doc_version": first.get("doc_version"),
                    "section_title": first.get("section_title"),
                    "discipline": first.get("discipline"),
                    "relevance_score": 0.1,
                    "excerpt": first.get("content", "")[:400],
                }
            ]
        return top
