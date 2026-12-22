import { GoogleGenAI } from '@google/genai';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface GenerateTextOptions {
  prompt: string;
  systemInstruction?: string;
  temperature?: number;
  maxOutputTokens?: number;
}

@Injectable()
export class LlmService {
  private readonly logger = new Logger(LlmService.name);
  private readonly client: GoogleGenAI | null;
  private readonly model: string;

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
    return this.client !== null;
  }

  async generateText(options: GenerateTextOptions): Promise<string | null> {
    if (!this.client) return null;

    try {
      const response = await this.client.models.generateContent({
        model: this.model,
        contents: options.prompt,
        config: {
          systemInstruction: options.systemInstruction,
          temperature: options.temperature ?? 0.3,
          maxOutputTokens: options.maxOutputTokens ?? 256,
        },
      });

      const text = response.text?.trim();
      return text && text.length > 0 ? text : null;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.warn(`Gemini request failed: ${message}`);
      return null;
    }
  }
}
