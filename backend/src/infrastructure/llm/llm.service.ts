import { GoogleGenAI } from '@google/genai';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export type LlmChannel = 'match' | 'chat';

export interface GenerateTextOptions {
  prompt: string;
  systemInstruction?: string;
  temperature?: number;
  maxOutputTokens?: number;
  timeoutMs?: number;
  channel?: LlmChannel;
}

interface ChannelState {
  name: LlmChannel;
  client: GoogleGenAI | null;
  model: string;
  rateLimitedUntil: number;
}

const DEFAULT_TIMEOUT_MS = 8_000;
const RATE_LIMIT_COOLDOWN_MS = 60_000;

@Injectable()
export class LlmService {
  private readonly logger = new Logger(LlmService.name);
  private readonly channels: Record<LlmChannel, ChannelState>;

  constructor(private readonly configService: ConfigService) {
    const sharedKey = this.configService.get<string>('GEMINI_API_KEY')?.trim();
    const sharedModel =
      this.configService.get<string>('GEMINI_MODEL')?.trim() ||
      'gemini-3.1-flash-lite';

    const matchKey =
      this.configService.get<string>('GEMINI_MATCH_API_KEY')?.trim() ||
      sharedKey;
    const matchModel =
      this.configService.get<string>('GEMINI_MATCH_MODEL')?.trim() ||
      sharedModel;

    const chatKey =
      this.configService.get<string>('GEMINI_CHAT_API_KEY')?.trim() ||
      sharedKey;
    const chatModel =
      this.configService.get<string>('GEMINI_CHAT_MODEL')?.trim() ||
      'gemini-3.5-flash-lite';

    const matchClient = matchKey ? new GoogleGenAI({ apiKey: matchKey }) : null;
    // Reuse client instance when both channels share the same key.
    const chatClient = !chatKey
      ? null
      : chatKey === matchKey && matchClient
        ? matchClient
        : new GoogleGenAI({ apiKey: chatKey });

    this.channels = {
      match: {
        name: 'match',
        client: matchClient,
        model: matchModel,
        rateLimitedUntil: 0,
      },
      chat: {
        name: 'chat',
        client: chatClient,
        model: chatModel,
        rateLimitedUntil: 0,
      },
    };

    if (!matchClient && !chatClient) {
      this.logger.warn(
        'No Gemini API key configured; LlmService will return null and callers should use deterministic fallbacks.',
      );
    } else {
      this.logger.log(
        `LLM channels ready — match="${matchModel}" (${matchClient ? 'on' : 'off'}), chat="${chatModel}" (${chatClient ? 'on' : 'off'})`,
      );
    }
  }

  get isEnabled(): boolean {
    return this.isChannelEnabled('chat') || this.isChannelEnabled('match');
  }

  isChannelEnabled(channel: LlmChannel): boolean {
    const state = this.channels[channel];
    return state.client !== null && Date.now() >= state.rateLimitedUntil;
  }

  getChannelModel(channel: LlmChannel): string {
    return this.channels[channel].model;
  }

  async generateText(options: GenerateTextOptions): Promise<string | null> {
    const channel: LlmChannel = options.channel ?? 'chat';
    const state = this.channels[channel];

    if (!state.client) return null;
    if (Date.now() < state.rateLimitedUntil) {
      return null;
    }

    const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    let timeoutHandle: NodeJS.Timeout | undefined;

    try {
      const requestPromise = state.client.models.generateContent({
        model: state.model,
        contents: options.prompt,
        config: {
          systemInstruction: options.systemInstruction,
          temperature: options.temperature ?? 0.3,
          maxOutputTokens: options.maxOutputTokens ?? 256,
        },
      });

      const timeoutPromise = new Promise<never>((_, reject) => {
        timeoutHandle = setTimeout(() => {
          reject(new Error(`Gemini (${channel}) timeout after ${timeoutMs}ms`));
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

      if (
        status === 429 ||
        message.includes('"code":429') ||
        message.includes('Quota exceeded')
      ) {
        state.rateLimitedUntil = Date.now() + RATE_LIMIT_COOLDOWN_MS;
        this.logger.warn(
          `Gemini channel="${channel}" model="${state.model}" hit 429 quota — pausing ONLY "${channel}" for 60s.`,
        );
      } else {
        this.logger.warn(
          `Gemini channel="${channel}" model="${state.model}" failed: ${message.slice(0, 200)}`,
        );
      }
      return null;
    } finally {
      if (timeoutHandle) clearTimeout(timeoutHandle);
    }
  }
}
