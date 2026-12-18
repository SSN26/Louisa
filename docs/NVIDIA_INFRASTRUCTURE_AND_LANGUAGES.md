# NVIDIA AI Infrastructure, GPU Requirements & Multilingual Support Matrix

## 1. Strict Zero-OpenAI Architecture
Louisa enforces a strict **NVIDIA-only AI policy** across all TypeScript and Python services:
- `assertNvidiaOnlyConfig` (`packages/shared`) and `assert_nvidia_only_config` (`services/ai-engine`) actively reject `api.openai.com`, `openai.azure.com`, `gpt-*`, `o1-*`, `o3-*`, `o4-*`, `whisper-1`, `tts-1`, and `text-embedding-*`.
- Automated CI tests (`test_zero_openai_dependencies_in_repo`) verify zero OpenAI packages exist in `package.json` or `requirements.txt`.

## 2. NVIDIA Models & GPU Requirements (Self-Hosted NIM Profile)
| Capability | NVIDIA Model / Service | Self-Hosted GPU Requirement | Cloud NIM Alternative |
| :--- | :--- | :--- | :--- |
| Reasoning LLM | `nvidia/llama-3.3-nemotron-super-49b-v1` | 2x A100 80GB or 1x H100 80GB (FP8/BF16) | `https://integrate.api.nvidia.com/v1` |
| Embeddings / RAG | `nvidia/nv-embedqa-e5-v5` | 1x L4 / A10G (24GB VRAM) + pgvector | `https://integrate.api.nvidia.com/v1` |
| Speech Recognition | `nvidia/parakeet-ctc-1.1b-asr` | 1x T4 / L4 (16-24GB VRAM) | Self-hosted Riva/NIM endpoint |
| Text-to-Speech | `nvidia/magpie-tts-multilingual` | 1x L4 / A10G (24GB VRAM) | Self-hosted Riva/NIM endpoint |
| Translation | `nvidia/riva-nmt-megatron` | 1x L4 / A10G (24GB VRAM) | Self-hosted Riva/NIM endpoint |
| Safety Guardrails | NVIDIA NeMo Guardrails (`infra/nim/guardrails/`) | CPU / Python middleware + LLM guardrail | Included in `services/ai-engine` |

## 3. Multilingual Support & Honest Verification Status
Louisa **does not** falsely claim native NVIDIA ASR/TTS coverage for Zimbabwean or regional African languages where NVIDIA's pretrained acoustic/TTS models lack native support:

| Language | Code | NVIDIA ASR / TTS Native Status | Louisa Runtime Behaviour |
| :--- | :--- | :--- | :--- |
| **English** | `en` | **Verified Supported** (Parakeet ASR, Magpie TTS, Nemotron) | Native NIM audio/text pipeline |
| **French** | `fr` | **Verified Supported** (Multilingual ASR, Magpie TTS, NMT) | Native NIM audio/text pipeline |
| **Portuguese** | `pt` | **Verified Supported** (Multilingual ASR, Magpie TTS, NMT) | Native NIM audio/text pipeline |
| **Shona (ChiShona)** | `sn` | **Not natively covered by NVIDIA Parakeet/Magpie** | Configurable Shona Lab Adapter (`LanguageAdapterTerm` glossary, `HUMAN_REVIEWED` tags, text/browser fallback, unreviewed translations flagged as DRAFT) |
| **Ndebele (isiNdebele)** | `nd` | **Not natively covered by NVIDIA Parakeet/Magpie** | Configurable Ndebele Lab Adapter (`LanguageAdapterTerm` glossary, `HUMAN_REVIEWED` tags, text/browser fallback) |
| **Swahili (Kiswahili)** | `sw` | **Partial LLM / Not native Magpie TTS** | Configurable Swahili Lab Adapter + text fallback; human review required for scientific text |
| **Zulu / Xhosa** | `zu`, `xh` | **Adapter-Assisted** | Regional terminology adapter + human-review requirement |

## 4. Model Licensing & Access Requirements
- **NVIDIA NGC / NIM**: Requires an active NVIDIA Developer / NVIDIA AI Enterprise NGC API key (`NGC_API_KEY` or `NVIDIA_API_KEY`). Production commercial deployment of self-hosted NIM containers requires an **NVIDIA AI Enterprise** license per GPU/node.
- **Open-Weight Base Licenses**: Llama-derived Nemotron models are governed by the NVIDIA Open Model License & Llama Community License; Parakeet/Magpie NIM containers are governed by NVIDIA AI Product Terms.
