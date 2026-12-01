import { feedLinkSchema, feedStateSchema, type FeedLink, type FeedState } from "@almanac/shared";
import { apiRequest } from "../api";

export function getFeedState(): Promise<FeedState> {
  return apiRequest("/api/feed", { schema: feedStateSchema });
}

export function makeFeedLink(): Promise<FeedLink> {
  return apiRequest("/api/feed", { method: "POST", schema: feedLinkSchema });
}

export function turnFeedOff(): Promise<void> {
  return apiRequest("/api/feed", { method: "DELETE" });
}
