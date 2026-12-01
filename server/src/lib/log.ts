const REDACTED_TOKEN = "<token>";

export function redactFeedToken(url: string): string {
  return url.replace(/^(\/api\/feed\/)[^/?#]+/, `$1${REDACTED_TOKEN}`);
}

export const LOG_REDACT = {
  paths: ["req.url"],
  censor: (value: unknown): unknown => (typeof value === "string" ? redactFeedToken(value) : value),
};
