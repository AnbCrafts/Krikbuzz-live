import { GoogleGenAI } from '@google/genai';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface GenerateTextOptions {
  prompt: string;
  systemInstruction?: string;
  temperature?: number;
  maxOutputTokens?: number;
  timeoutMs?: number;
}

const DEFAULT_TIMEOUT_MS = 8_000;
const RATE_LIMIT_COOLDOWN_MS = 60_000;

@Injectable()
export class LlmService {
  private readonly logger = new Logger(LlmService.name);
  private readonly client: GoogleGenAI | null;
  private readonly model: string;
  private rateLimitedUntil = 0;

  constructor(private readonly configService: ConfigService) {
    const apiKey = this.configService.get<string>('GEMINI_API_KEY')?.trim();
    this.model =
      this.configService.get<string>('GEMINI_MODEL') ?? 'gemini-3.5-flash-lite';
    this.client = apiKey ? new GoogleGenAI({ apiKey }) : null;

    if (!this.client) {
      this.logger.warn(
        'GEMINI_API_KEY is not set; LlmService will return null and callers should use deterministic fallbacks.',
      );
    }
  }

  get isEnabled(): boolean {
    return this.client !== null && Date.now() >= this.rateLimitedUntil;
  }

  async generateText(options: GenerateTextOptions): Promise<string | null> {
    if (!this.client) return null;
    if (Date.now() < this.rateLimitedUntil) {
      return null;
    }

    const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    let timeoutHandle: NodeJS.Timeout | undefined;

    try {
      const requestPromise = this.client.models.generateContent({
        model: this.model,
        contents: options.prompt,
        config: {
          systemInstruction: options.systemInstruction,
          temperature: options.temperature ?? 0.3,
          maxOutputTokens: options.maxOutputTokens ?? 256,
        },
      });

      const timeoutPromise = new Promise<never>((_, reject) => {
        timeoutHandle = setTimeout(() => {
          reject(new Error(`Gemini timeout after ${timeoutMs}ms`));
        }, timeoutMs);
      });

      const response = await Promise.race([requestPromise, timeoutPromise]);
      const text = response.text?.trim();
      return text && text.length > 0 ? text : null;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      const status =
        typeof err === 'object' && err !== null && 'status' in err
          ? Number((err as { status?: unknown }).status)
          : undefined;

      if (status === 429 || message.includes('"code":429') || message.includes('Quota exceeded')) {
        this.rateLimitedUntil = Date.now() + RATE_LIMIT_COOLDOWN_MS;
        this.logger.warn(
          'Gemini rate/quota limit (429) hit — pausing LLM calls for 60s and using deterministic fallbacks.',
        );
      } else {
        this.logger.warn(`Gemini request failed: ${message.slice(0, 200)}`);
      }
      return null;
    } finally {
      if (timeoutHandle) clearTimeout(timeoutHandle);
    }
  }
}
