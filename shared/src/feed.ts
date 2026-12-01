import { z } from "zod";

export const feedStateSchema = z.object({
  on: z.boolean(),
  createdAt: z.string().nullable(),
});
export type FeedState = z.infer<typeof feedStateSchema>;

export const feedLinkSchema = z.object({
  url: z.string(),
  createdAt: z.string(),
});
export type FeedLink = z.infer<typeof feedLinkSchema>;
