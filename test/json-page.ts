/** A WordPress REST list response. */
export function jsonPage(records: unknown[], totalPages = 1): Response {
  return Response.json(records, { headers: { "X-WP-TotalPages": String(totalPages) } });
}
