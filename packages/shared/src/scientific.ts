export const LAB_WORKFLOW_STAGES = [
  'SAMPLE_RECEIVED',
  'REGISTERED',
  'ACCEPTED',
  'ALLOCATED',
  'TESTING',
  'RESULT_ENTRY',
  'TECHNICAL_REVIEW',
  'APPROVED',
  'REPORT_GENERATED',
  'CLIENT_NOTIFIED',
  'REJECTED',
  'AMENDED',
  'DISPOSED',
] as const;

export type LabWorkflowStage = (typeof LAB_WORKFLOW_STAGES)[number];

export const LAB_DISCIPLINES = [
  'SOIL_AGRI',
  'FOOD_SAFETY',
  'ENVIRONMENTAL_WATER',
  'MICROBIOLOGY',
  'BIOTECH_RESEARCH',
  'GENERAL_MULTI',
] as const;

export type LabDiscipline = (typeof LAB_DISCIPLINES)[number];

export function isDisallowedOpenAiEndpoint(url?: string | null): boolean {
  return /api\.openai\.com|openai\.azure\.com|oai\.azure/i.test(String(url || ''));
}

export function isDisallowedOpenAiModel(model?: string | null): boolean {
  return /^(gpt-|o1-|o3-|o4-|text-embedding-|whisper-1|tts-1|dall-e)/i.test(
    String(model || '').trim()
  );
}

export function assertNvidiaOnlyConfig(baseUrl?: string | null, model?: string | null): void {
  if (isDisallowedOpenAiEndpoint(baseUrl)) {
    throw new Error(
      `SECURITY POLICY VIOLATION: Disallowed OpenAI endpoint detected (${baseUrl}). Louisa requires NVIDIA AI infrastructure.`
    );
  }
  if (isDisallowedOpenAiModel(model)) {
    throw new Error(
      `SECURITY POLICY VIOLATION: Disallowed OpenAI model detected (${model}). Louisa requires NVIDIA NIM / self-hosted open models.`
    );
  }
}

export function sanitizeTextInput(input: string): string {
  if (typeof input !== 'string') return '';
  return input
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/javascript\s*:/gi, '')
    .replace(/vbscript\s*:/gi, '')
    .replace(/\bon\w+\s*=\s*(?:["'][^"']*["']|[^\s>]+)/gi, '')
    .replace(/(?:\.\.\/|\.\.\\)+/g, '')
    .replace(/\0/g, '')
    .trim();
}
