export type LanguageCode = 'en' | 'sn' | 'nd' | 'fr' | 'pt' | 'sw' | 'zu' | 'xh';

export type NvidiaSupportTier =
  | 'VERIFIED_NVIDIA_NIM'
  | 'ADAPTER_ASSISTED'
  | 'UNVERIFIED_FALLBACK';

export interface LabLanguageCapability {
  code: LanguageCode;
  label: string;
  nativeLabel: string;
  region: string;
  speechLocale: string;
  fallbackSpeechLocales: string[];
  asrTier: NvidiaSupportTier;
  ttsTier: NvidiaSupportTier;
  nmtTier: NvidiaSupportTier;
  llmTier: NvidiaSupportTier;
  nvidiaSupportNote: string;
  requiresHumanReviewForScientificText: boolean;
  greeting: string;
}

export const LOUISA_LANGUAGES: LabLanguageCapability[] = [
  {
    code: 'en',
    label: 'English',
    nativeLabel: 'English',
    region: 'Zimbabwe / International',
    speechLocale: 'en-US',
    fallbackSpeechLocales: ['en-GB', 'en-ZA', 'en'],
    asrTier: 'VERIFIED_NVIDIA_NIM',
    ttsTier: 'VERIFIED_NVIDIA_NIM',
    nmtTier: 'VERIFIED_NVIDIA_NIM',
    llmTier: 'VERIFIED_NVIDIA_NIM',
    nvidiaSupportNote:
      'Natively supported by NVIDIA Parakeet ASR NIM, Magpie TTS NIM, and Nemotron LLMs.',
    requiresHumanReviewForScientificText: false,
    greeting:
      'Hello, I am Louisa, your NVIDIA-powered AI Laboratory Intelligence Assistant. How can I assist with samples, results, QMS, or executive analytics?',
  },
  {
    code: 'sn',
    label: 'Shona (ChiShona)',
    nativeLabel: 'ChiShona',
    region: 'Zimbabwe',
    speechLocale: 'sn-ZW',
    fallbackSpeechLocales: ['en-ZW', 'en-GB'],
    asrTier: 'ADAPTER_ASSISTED',
    ttsTier: 'ADAPTER_ASSISTED',
    nmtTier: 'ADAPTER_ASSISTED',
    llmTier: 'ADAPTER_ASSISTED',
    nvidiaSupportNote:
      'NVIDIA NIM ASR/TTS does NOT natively support ChiShona. Uses Louisa configurable Shona laboratory terminology adapter with human-reviewed glossary verification; unreviewed outputs are flagged as DRAFT.',
    requiresHumanReviewForScientificText: true,
    greeting:
      'Mhoro! Ndini Louisa. Ndinokubatsirai nezvemisampuli, ongororo dzesainzi, nemishumo yerabhoritari (Shona adapter mode — reviewed glossary active).',
  },
  {
    code: 'nd',
    label: 'Ndebele (isiNdebele)',
    nativeLabel: 'isiNdebele',
    region: 'Zimbabwe',
    speechLocale: 'nd-ZW',
    fallbackSpeechLocales: ['zu-ZA', 'en-ZW', 'en-ZA'],
    asrTier: 'ADAPTER_ASSISTED',
    ttsTier: 'ADAPTER_ASSISTED',
    nmtTier: 'ADAPTER_ASSISTED',
    llmTier: 'ADAPTER_ASSISTED',
    nvidiaSupportNote:
      'NVIDIA NIM ASR/TTS does NOT natively support isiNdebele. Uses Louisa configurable Ndebele laboratory terminology adapter with human-reviewed glossary verification; unreviewed outputs are flagged as DRAFT.',
    requiresHumanReviewForScientificText: true,
    greeting:
      'Sawubona! NginguLouisa. Ngingakusiza ngezampuli, ukuhlolwa kwesayensi, lemibiko yelabhorethri (Ndebele adapter mode).',
  },
  {
    code: 'fr',
    label: 'French (Français)',
    nativeLabel: 'Français',
    region: 'Francophone Africa / International',
    speechLocale: 'fr-FR',
    fallbackSpeechLocales: ['fr-CA', 'fr'],
    asrTier: 'VERIFIED_NVIDIA_NIM',
    ttsTier: 'VERIFIED_NVIDIA_NIM',
    nmtTier: 'VERIFIED_NVIDIA_NIM',
    llmTier: 'VERIFIED_NVIDIA_NIM',
    nvidiaSupportNote:
      'Supported by NVIDIA Parakeet/Riva Multilingual ASR, Magpie Multilingual TTS, NMT, and Nemotron LLMs.',
    requiresHumanReviewForScientificText: false,
    greeting:
      'Bonjour ! Je suis Louisa, votre assistante intelligente de laboratoire propulsée par NVIDIA.',
  },
  {
    code: 'pt',
    label: 'Portuguese (Português)',
    nativeLabel: 'Português',
    region: 'Mozambique / Angola / Lusophone',
    speechLocale: 'pt-PT',
    fallbackSpeechLocales: ['pt-BR', 'pt'],
    asrTier: 'VERIFIED_NVIDIA_NIM',
    ttsTier: 'VERIFIED_NVIDIA_NIM',
    nmtTier: 'VERIFIED_NVIDIA_NIM',
    llmTier: 'VERIFIED_NVIDIA_NIM',
    nvidiaSupportNote:
      'Supported by NVIDIA Riva Multilingual ASR, Magpie Multilingual TTS, NMT, and Nemotron LLMs.',
    requiresHumanReviewForScientificText: false,
    greeting:
      'Olá! Sou a Louisa, a sua assistente inteligente de laboratório com tecnologia NVIDIA.',
  },
  {
    code: 'sw',
    label: 'Swahili (Kiswahili)',
    nativeLabel: 'Kiswahili',
    region: 'East Africa',
    speechLocale: 'sw-KE',
    fallbackSpeechLocales: ['sw-TZ', 'en-KE'],
    asrTier: 'ADAPTER_ASSISTED',
    ttsTier: 'UNVERIFIED_FALLBACK',
    nmtTier: 'ADAPTER_ASSISTED',
    llmTier: 'ADAPTER_ASSISTED',
    nvidiaSupportNote:
      'Swahili speech recognition/TTS is not natively covered by standard NVIDIA Magpie/Parakeet models; operates in Swahili laboratory adapter + text fallback mode.',
    requiresHumanReviewForScientificText: true,
    greeting:
      'Habari! Mimi ni Louisa. Ninaweza kukusaidia na sampuli, vipimo vya maabara, na ripoti.',
  },
  {
    code: 'zu',
    label: 'Zulu (isiZulu)',
    nativeLabel: 'isiZulu',
    region: 'Southern Africa',
    speechLocale: 'zu-ZA',
    fallbackSpeechLocales: ['en-ZA'],
    asrTier: 'ADAPTER_ASSISTED',
    ttsTier: 'UNVERIFIED_FALLBACK',
    nmtTier: 'ADAPTER_ASSISTED',
    llmTier: 'ADAPTER_ASSISTED',
    nvidiaSupportNote:
      'isiZulu runs via Louisa regional terminology adapter and requires human verification for scientific interpretations.',
    requiresHumanReviewForScientificText: true,
    greeting:
      'Sawubona! NginguLouisa. Ngingakusiza ngezampuli nemiphumela yelabhorethri.',
  },
  {
    code: 'xh',
    label: 'Xhosa (isiXhosa)',
    nativeLabel: 'isiXhosa',
    region: 'Southern Africa',
    speechLocale: 'xh-ZA',
    fallbackSpeechLocales: ['zu-ZA', 'en-ZA'],
    asrTier: 'ADAPTER_ASSISTED',
    ttsTier: 'UNVERIFIED_FALLBACK',
    nmtTier: 'ADAPTER_ASSISTED',
    llmTier: 'ADAPTER_ASSISTED',
    nvidiaSupportNote:
      'isiXhosa runs via Louisa regional terminology adapter and requires human verification for scientific interpretations.',
    requiresHumanReviewForScientificText: true,
    greeting:
      'Molo! NdinguLouisa. Ndingakunceda ngezampuli neziphumo zelabhoratri.',
  },
];

export function getLanguageCapability(code?: string | null): LabLanguageCapability {
  const norm = String(code || 'en').trim().toLowerCase();
  return LOUISA_LANGUAGES.find((l) => l.code === norm) || LOUISA_LANGUAGES[0];
}
