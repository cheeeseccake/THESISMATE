import { GoogleGenAI } from '@google/genai';

export const GEMINI_MODEL = 'gemini-helium';

let cachedClient: GoogleGenAI | null = null;
let cachedApiKey = '';

function sanitizeErrorText(text: string): string {
  return text.replace(/AIza[0-9A-Za-z_-]{10,}/g, '[redacted]').slice(0, 260);
}

export function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in server environment. Add it in AI Studio Settings > Secrets (or Vercel Settings > Environment Variables, then redeploy).');
  }
  if (!cachedClient || cachedApiKey !== apiKey) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    cachedApiKey = apiKey;
  }
  return cachedClient;
}

export async function runStructuredJson<T>(params: {
  systemInstruction: string;
  input:
    | string
    | Array<
        | { type: 'text'; text: string }
        | { type: 'document'; mime_type: string; data: string }
        | { type: 'image'; mime_type: string; data: string }
      >;
  schema: Record<string, unknown>;
}): Promise<T> {
  const ai = getGeminiClient();

  const interaction = await ai.interactions.create({
    model: GEMINI_MODEL,
    system_instruction: params.systemInstruction,
    input: params.input,
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: params.schema,
    },
  });

  const raw = interaction.output_text?.trim();
  if (!raw) {
    throw new Error('Empty response received from Gemini API.');
  }
  return JSON.parse(raw) as T;
}

export function formatGeminiHttpError(error: unknown): { status: number; message: string } {
  const raw = error instanceof Error ? error.message : String(error);
  const safeRaw = sanitizeErrorText(raw);
  const lower = raw.toLowerCase();

  if (lower.includes('gemini_api_key is not configured')) {
    return {
      status: 503,
      message: safeRaw,
    };
  }
  if (lower.includes('api_key') || lower.includes('permission_denied') || lower.includes('403')) {
    return {
      status: 403,
      message: `Gemini API rejected the key or request (${safeRaw}). Check GEMINI_API_KEY in AI Studio Settings > Secrets or Vercel Environment Variables and redeploy.`,
    };
  }
  if (lower.includes('resource_exhausted') || lower.includes('429') || lower.includes('quota')) {
    return {
      status: 429,
      message: 'Gemini API rate limit or quota reached. Please wait a moment and try again or check Settings > Secrets.',
    };
  }
  if (lower.includes('not_found') || lower.includes('404')) {
    return {
      status: 404,
      message: `Configured Gemini model was not found (${safeRaw}). Please verify model availability for your API key.`,
    };
  }
  return {
    status: 500,
    message: safeRaw || 'Unexpected error calling Gemini API.',
  };
}
