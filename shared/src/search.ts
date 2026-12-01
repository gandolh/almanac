import { z } from "zod";
import { occurrenceSchema } from "./event.js";

export const SEARCH_QUERY_MAX = 100;
export const SEARCH_LIMIT = 50;

export const searchQuerySchema = z.object({
  q: z
    .string({ error: "type something to search for" })
    .trim()
    .min(1, { message: "type something to search for" })
    .max(SEARCH_QUERY_MAX, { message: `must be at most ${SEARCH_QUERY_MAX} characters` }),
});
export type SearchQuery = z.infer<typeof searchQuerySchema>;

export const searchResponseSchema = z.object({ results: z.array(occurrenceSchema) });
export type SearchResponse = z.infer<typeof searchResponseSchema>;
