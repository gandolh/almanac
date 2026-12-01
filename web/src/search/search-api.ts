import { SEARCH_QUERY_MAX, searchResponseSchema, type Occurrence } from "@almanac/shared";
import { apiRequest, type RequestOptions } from "../api";

export function normalizeQuery(raw: string): string {
  return raw.trim().slice(0, SEARCH_QUERY_MAX).trim();
}

export function searchPath(query: string): string {
  return `/api/search?${new URLSearchParams({ q: query }).toString()}`;
}

export async function searchEvents(query: string, options: Pick<RequestOptions, "signal"> = {}): Promise<Occurrence[]> {
  const answer = await apiRequest(searchPath(normalizeQuery(query)), {
    schema: searchResponseSchema,
    signal: options.signal,
  });
  return answer.results;
}
