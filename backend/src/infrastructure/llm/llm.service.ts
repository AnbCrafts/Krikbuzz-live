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

interface GroqChatResponse {
  choices?: {
    message?: {
      content?: string | null;
    };
  }[];
}

const DEFAULT_TIMEOUT_MS = 8_000;
const RATE_LIMIT_COOLDOWN_MS = 60_000;

@Injectable()
export class LlmService {
  private readonly logger = new Logger(LlmService.name);
  private readonly channels: Record<LlmChannel, ChannelState>;
  private readonly groqApiKey: string | null;
  private readonly groqModel: string;
  private groqRateLimitedUntil = 0;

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
      'gemini-3.1-flash-lite';

    const matchClient = matchKey ? new GoogleGenAI({ apiKey: matchKey }) : null;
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

    this.groqApiKey =
      this.configService.get<string>('GROQ_API_KEY')?.trim() || null;
    this.groqModel =
      this.configService.get<string>('GROQ_MODEL')?.trim() ||
      'qwen/qwen3.8-27b';

    if (!matchClient && !chatClient && !this.groqApiKey) {
      this.logger.warn(
        'No Gemini or Groq API key configured; LlmService will return null and callers should use deterministic fallbacks.',
      );
    } else {
      this.logger.log(
        `LLM ready — Gemini match="${matchModel}" (${matchClient ? 'on' : 'off'}), chat="${chatModel}" (${chatClient ? 'on' : 'off'}), Groq failover="${this.groqModel}" (${this.groqApiKey ? 'on' : 'off'})`,
      );
    }
  }

  get isEnabled(): boolean {
    return this.isChannelEnabled('chat') || this.isChannelEnabled('match');
  }

  isChannelEnabled(channel: LlmChannel): boolean {
    const state = this.channels[channel];
    const geminiReady =
      state.client !== null && Date.now() >= state.rateLimitedUntil;
    const groqReady =
      this.groqApiKey !== null && Date.now() >= this.groqRateLimitedUntil;
    return geminiReady || groqReady;
  }

  getChannelModel(channel: LlmChannel): string {
    return this.channels[channel].model;
  }

  async generateText(options: GenerateTextOptions): Promise<string | null> {
    const channel: LlmChannel = options.channel ?? 'chat';

    // 1. Primary: Gemini channel (match or chat, isolated cooldowns)
    const geminiReply = await this.callGemini(channel, options);
    if (geminiReply) return geminiReply;

    // 2. Secondary: Groq failover (ultra-fast OpenAI-compatible endpoint)
    const groqReply = await this.callGroq(channel, options);
    if (groqReply) return groqReply;

    // 3. Tertiary: Caller falls back to deterministic grounded engine
    return null;
  }

  private async callGemini(
    channel: LlmChannel,
    options: GenerateTextOptions,
  ): Promise<string | null> {
    const state = this.channels[channel];
    if (!state.client || Date.now() < state.rateLimitedUntil) {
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
      const text = this.cleanText(response.text);
      return text;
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
          `Gemini channel="${channel}" model="${state.model}" hit 429 quota — pausing channel for 60s and failing over to Groq.`,
        );
      } else {
        this.logger.warn(
          `Gemini channel="${channel}" model="${state.model}" failed: ${message.slice(0, 180)}`,
        );
      }
      return null;
    } finally {
      if (timeoutHandle) clearTimeout(timeoutHandle);
    }
  }

  private async callGroq(
    channel: LlmChannel,
    options: GenerateTextOptions,
  ): Promise<string | null> {
    if (!this.groqApiKey || Date.now() < this.groqRateLimitedUntil) {
      return null;
    }

    const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    const messages: { role: 'system' | 'user'; content: string }[] = [];

    if (options.systemInstruction) {
      messages.push({ role: 'system', content: options.systemInstruction });
    }
    messages.push({ role: 'user', content: options.prompt });

    try {
      const response = await fetch(
        'https://api.groq.com/openai/v1/chat/completions',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${this.groqApiKey}`,
          },
          body: JSON.stringify({
            model: this.groqModel,
            messages,
            temperature: options.temperature ?? 0.3,
            max_tokens: options.maxOutputTokens ?? 256,
          }),
          signal: AbortSignal.timeout(timeoutMs),
        },
      );

      if (response.status === 429) {
        this.groqRateLimitedUntil = Date.now() + RATE_LIMIT_COOLDOWN_MS;
        this.logger.warn(
          `Groq (${channel}) hit 429 quota — pausing Groq failover for 60s.`,
        );
        return null;
      }

      if (!response.ok) {
        this.logger.warn(
          `Groq (${channel}) returned HTTP ${response.status}`,
        );
        return null;
      }

      const data = (await response.json()) as GroqChatResponse;
      return this.cleanText(data.choices?.[0]?.message?.content);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.warn(`Groq (${channel}) failed: ${message.slice(0, 180)}`);
      return null;
    }
  }

  private cleanText(raw: string | null | undefined): string | null {
    if (!raw) return null;
    // Strip any accidental <think>...</think> blocks from reasoning models.
    const cleaned = raw.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
    return cleaned.length > 0 ? cleaned : null;
  }
}
