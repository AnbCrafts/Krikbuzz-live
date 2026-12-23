import { z } from 'zod';

const booleanFromEnv = z
  .union([z.boolean(), z.enum(['true', 'false', '1', '0'])])
  .transform((value) => value === true || value === 'true' || value === '1');

export const envSchema = z.object({
  NODE_ENV: z
    .enum(['development', 'production', 'test'])
    .default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),

  DATABASE_URL: z.string().optional().default(''),

  JWT_SECRET: z.string().min(8).default('dev-only-jwt-secret-change-me'),
  JWT_EXPIRES_IN: z.string().min(1).default('7d'),

  SIMULATOR_ENABLED: booleanFromEnv.default(true),
  SIMULATOR_INTERVAL_MS: z.coerce.number().int().min(500).max(60000).default(3000),
  DEMO_MATCH_ID: z.string().min(1).default('demo'),

  REDIS_URL: z.string().optional().default(''),

  GEMINI_API_KEY: z.string().optional().default(''),
  GEMINI_MODEL: z.string().min(1).default('gemini-3.1-flash-lite'),

  // Dual-LLM split: isolated model/key/cooldown for Match/Balls vs Chat/Ask
  GEMINI_MATCH_API_KEY: z.string().optional().default(''),
  GEMINI_MATCH_MODEL: z.string().optional().default(''),
  GEMINI_CHAT_API_KEY: z.string().optional().default(''),
  GEMINI_CHAT_MODEL: z.string().optional().default(''),

  // Secondary LLM provider (automatic failover when Gemini hits 429/timeout/error)
  GROQ_API_KEY: z.string().optional().default(''),
  GROQ_MODEL: z.string().min(1).default('qwen/qwen3.8-27b'),

  AI_COMMENTARY_MODE: z
    .enum(['fallback', 'key_events', 'all'])
    .default('key_events'),

  OBSERVE_APP_KEY: z.string().optional().default(''),
  OBSERVE_APP_SECRET: z.string().optional().default(''),
});

export type EnvConfig = z.infer<typeof envSchema>;

export function validateEnv(raw: Record<string, unknown>): EnvConfig {
  const result = envSchema.safeParse(raw);
  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `${issue.path.join('.') || 'env'}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${details}`);
  }
  return result.data;
}
