const REDACTED_TOKEN = "<token>";

function withoutQuery(url: string): string {
  return url.split("?", 1)[0] ?? url;
}

function redactFeedToken(url: string): string {
  return url.replace(/^(\/api\/feed\/)[^/?#]+/, `$1${REDACTED_TOKEN}`);
}

export function loggedPath(url: string): string {
  return redactFeedToken(withoutQuery(url));
}
