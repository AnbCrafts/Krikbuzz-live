import { z } from 'zod';

export const sendChatMessageSchema = z.object({
  text: z
    .string()
    .trim()
    .min(1, 'Message cannot be empty')
    .max(500, 'Message must be at most 500 characters'),
});

export type SendChatMessageInput = z.infer<typeof sendChatMessageSchema>;
