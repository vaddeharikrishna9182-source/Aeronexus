import { GoogleGenAI } from '@google/genai';
import type { z } from 'zod';

const DEFAULT_PRIMARY_MODEL = 'gemini-helium';
const DEFAULT_TIMEOUT_MS = 25_000;
const MAX_RETRIES = 2;

let cachedClient: GoogleGenAI | null = null;

function getClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in the server environment.');
  }
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return cachedClient;
}

export function isGeminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0);
}

export interface GeminiJsonResult<T> {
  ok: true;
  data: T;
  modelUsed: string;
  durationMs: number;
}

export interface GeminiJsonFailure {
  ok: false;
  error: string;
  modelAttempted: string;
  durationMs: number;
}

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error(`Gemini request timed out after ${timeoutMs}ms`)),
          timeoutMs,
        );
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRetryableError(message: string): boolean {
  const lower = message.toLowerCase();
  return (
    lower.includes('429') ||
    lower.includes('rate limit') ||
    lower.includes('resource_exhausted') ||
    lower.includes('503') ||
    lower.includes('502') ||
    lower.includes('500') ||
    lower.includes('timeout') ||
    lower.includes('temporarily unavailable')
  );
}

export async function testGeminiConnection(model = DEFAULT_PRIMARY_MODEL): Promise<{
  connected: boolean;
  model: string;
  latencyMs: number;
  message: string;
}> {
  const start = Date.now();
  if (!isGeminiConfigured()) {
    return {
      connected: false,
      model,
      latencyMs: 0,
      message: 'GEMINI_API_KEY is not set in the server environment.',
    };
  }
  try {
    const ai = getClient();
    const interaction = await withTimeout(
      ai.interactions.create({
        model,
        input: 'Reply with OK.',
        generation_config: { thinking_level: 'minimal' },
        store: false,
      }),
      12_000,
    );
    const text = interaction.output_text?.trim() ?? '';
    return {
      connected: text.length > 0,
      model,
      latencyMs: Date.now() - start,
      message: text ? 'Connection verified.' : 'Model returned an empty response.',
    };
  } catch (err) {
    return {
      connected: false,
      model,
      latencyMs: Date.now() - start,
      message: err instanceof Error ? err.message : 'Connection failed.',
    };
  }
}

/**
 * Generates schema-validated JSON via Google Gemini Interactions API.
 * Never fabricates fallback AI outputs on failure.
 */
export async function generateStructuredJson<T>(options: {
  prompt: string;
  systemInstruction: string;
  jsonSchema: Record<string, unknown>;
  zodSchema: z.ZodType<T>;
  primaryModel?: string;
  secondaryModel?: string;
  thinkingLevel?: 'minimal' | 'low' | 'medium' | 'high';
}): Promise<GeminiJsonResult<T> | GeminiJsonFailure> {
  const start = Date.now();
  const primary = options.primaryModel || DEFAULT_PRIMARY_MODEL;
  const modelsToTry = options.secondaryModel && options.secondaryModel !== primary
    ? [primary, options.secondaryModel]
    : [primary];

  if (!isGeminiConfigured()) {
    return {
      ok: false,
      error: 'GEMINI_API_KEY is not configured on the server.',
      modelAttempted: primary,
      durationMs: Date.now() - start,
    };
  }

  let lastError = 'Unknown Gemini API error';
  const ai = getClient();

  for (const model of modelsToTry) {
    for (let attempt = 0; attempt <= MAX_RETRIES; attempt += 1) {
      try {
        const generationConfig =
          model === 'gemini-3.5-flash-lite'
            ? { thinking_level: 'minimal' as const }
            : options.thinkingLevel
              ? { thinking_level: options.thinkingLevel }
              : { thinking_level: 'low' as const };

        const interaction = await withTimeout(
          ai.interactions.create({
            model,
            input: options.prompt,
            system_instruction: options.systemInstruction,
            generation_config: generationConfig,
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: options.jsonSchema,
            },
            store: false,
          }),
          DEFAULT_TIMEOUT_MS,
        );

        const rawText = interaction.output_text?.trim();
        if (!rawText) {
          throw new Error('Model returned an empty response payload.');
        }

        let parsedJson: unknown;
        try {
          parsedJson = JSON.parse(rawText);
        } catch {
          throw new Error('Model output was not valid JSON.');
        }

        const validated = options.zodSchema.safeParse(parsedJson);
        if (!validated.success) {
          throw new Error(
            `Schema validation failed: ${validated.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}`,
          );
        }

        return {
          ok: true,
          data: validated.data,
          modelUsed: model,
          durationMs: Date.now() - start,
        };
      } catch (err) {
        lastError = err instanceof Error ? err.message : String(err);
        if (attempt < MAX_RETRIES && isRetryableError(lastError)) {
          await sleep(600 * (attempt + 1));
          continue;
        }
        break;
      }
    }
  }

  return {
    ok: false,
    error: lastError,
    modelAttempted: modelsToTry[modelsToTry.length - 1],
    durationMs: Date.now() - start,
  };
}
