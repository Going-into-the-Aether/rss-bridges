export interface RenderedField {
  rendered?: string | null;
}

/** WordPress `after` is exclusive, so step back one millisecond to keep the start itself. */
export function exclusiveAfter(inclusiveStart: string): string {
  const start = new Date(inclusiveStart);
  if (Number.isNaN(start.getTime())) throw new Error(`Invalid bootstrap start: ${inclusiveStart}`);
  return new Date(start.getTime() - 1).toISOString();
}

export function wordpressGmt(value: string): string {
  return /(?:Z|[+-]\d{2}:\d{2})$/i.test(value) ? value : `${value}Z`;
}

/** The result is the RSS GUID. A change here gives readers duplicate items. */
export function normalizeCanonicalUrl(value: string): string {
  const url = new URL(value);
  url.hash = "";
  for (const key of [...url.searchParams.keys()]) {
    if (/^(?:utm_|fbclid$|gclid$)/i.test(key)) url.searchParams.delete(key);
  }
  url.pathname = url.pathname === "/" ? "/" : `${url.pathname.replace(/\/+$/, "")}/`;
  return url.toString();
}
