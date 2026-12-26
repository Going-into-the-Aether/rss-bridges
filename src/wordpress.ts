import type { FeedItem, SkippedRecord } from "./types";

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

/** Throws on a missing or invalid date, so that the caller skips the record. */
export function publishedGmt(value: string): string {
  const gmt = wordpressGmt(value);
  if (Number.isNaN(new Date(gmt).getTime())) throw new Error(`Invalid date_gmt: ${value}`);
  return gmt;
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

/** Map what can be mapped, and report the rest instead of failing the feed. */
export function mapRecords<T extends { id: number; link: string }>(
  records: T[],
  mapRecord: (record: T) => FeedItem,
): { items: FeedItem[]; skippedRecords: SkippedRecord[] } {
  const items: FeedItem[] = [];
  const skippedRecords: SkippedRecord[] = [];
  for (const record of records) {
    try {
      items.push(mapRecord(record));
    } catch (error) {
      skippedRecords.push({
        id: record.id,
        url: record.link,
        reason: error instanceof Error ? error.message : String(error),
      });
    }
  }
  return { items, skippedRecords };
}
