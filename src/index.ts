import { buildTidingsFeed } from "./adapters/tidings";
import { buildChristadelphianFeed } from "./adapters/the-christadelphian";
import { renderRss, type FeedMetadata } from "./rss";
import type { FeedDiagnostic, FeedResult } from "./types";
import { buildInfo } from "../generated/build-info";

export interface Env {
  CF_VERSION_METADATA?: WorkerVersionMetadata;
  TIDINGS_MODE?: "bootstrap" | "rolling";
  TIDINGS_BOOTSTRAP_AFTER?: string;
  TIDINGS_ROLLING_LIMIT?: string;
  TIDINGS_AUTHOR_FALLBACK_THRESHOLD?: string;
  CHRISTADELPHIAN_MODE?: "bootstrap" | "rolling";
  CHRISTADELPHIAN_BOOTSTRAP_AFTER?: string;
  CHRISTADELPHIAN_ROLLING_LIMIT?: string;
  COMPLETE_CACHE_TTL?: string;
  PARTIAL_CACHE_TTL?: string;
}

interface CacheLike {
  match(request: Request): Promise<Response | undefined>;
  put(request: Request, response: Response): Promise<void>;
}

interface ExecutionContextLike {
  waitUntil(promise: Promise<unknown>): void;
}

function integerSetting(value: string | undefined, fallback: number, minimum = 1): number {
  const parsed = Number.parseInt(value ?? "", 10);
  return Number.isFinite(parsed) && parsed >= minimum ? parsed : fallback;
}

export function tidingsOptions(env: Env) {
  return {
    mode: env.TIDINGS_MODE === "bootstrap" ? ("bootstrap" as const) : ("rolling" as const),
    bootstrapAfter: env.TIDINGS_BOOTSTRAP_AFTER ?? "2025-01-01T00:00:00Z",
    rollingLimit: integerSetting(env.TIDINGS_ROLLING_LIMIT, 200),
    authorFallbackThreshold: integerSetting(env.TIDINGS_AUTHOR_FALLBACK_THRESHOLD, 0, 0),
  };
}

export function christadelphianOptions(env: Env) {
  return {
    mode: env.CHRISTADELPHIAN_MODE === "rolling" ? ("rolling" as const) : ("bootstrap" as const),
    bootstrapAfter: env.CHRISTADELPHIAN_BOOTSTRAP_AFTER ?? "2024-01-01T00:00:00Z",
    rollingLimit: integerSetting(env.CHRISTADELPHIAN_ROLLING_LIMIT, 200),
  };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body, null, 2), {
    status,
    headers: { "Content-Type": "application/json; charset=UTF-8" },
  });
}

interface Feed {
  path: string;
  metadata: Omit<FeedMetadata, "feedUrl">;
  build: (env: Env) => Promise<FeedResult>;
}

// Each feed serves <path>, <path>/feed and <path>/status.
const FEEDS: Feed[] = [
  {
    path: "/tidings",
    metadata: {
      title: "Tidings.org - All New Articles",
      homeUrl: "https://tidings.org/",
      description: "New Tidings.org articles aggregated from current WordPress content types.",
      language: "en-us",
    },
    build: (env) => buildTidingsFeed(tidingsOptions(env)),
  },
  {
    path: "/the-christadelphian",
    metadata: {
      title: "The Christadelphian Office - Blog",
      homeUrl: "https://thechristadelphian.com/category/blog/",
      description:
        "Full articles from The Christadelphian and Faith Alive blogs, linked to the original publisher.",
      language: "en-gb",
    },
    build: (env) => buildChristadelphianFeed(christadelphianOptions(env)),
  },
];

function cacheControl(env: Env, partial: boolean): string {
  const ttl = partial
    ? integerSetting(env.PARTIAL_CACHE_TTL, 300)
    : integerSetting(env.COMPLETE_CACHE_TTL, 3600);
  return `public, max-age=${ttl}`;
}

async function statusResponse(
  cacheKey: Request,
  env: Env,
  ctx: ExecutionContextLike,
  cache: CacheLike,
  feed: Feed,
): Promise<Response> {
  const cached = await cache.match(cacheKey);
  if (cached) {
    const payload = (await cached.json()) as FeedDiagnostic & { cacheStatus?: string };
    const response = jsonResponse({ ...payload, cacheStatus: "HIT" }, cached.status);
    const cachedControl = cached.headers.get("Cache-Control");
    if (cachedControl) response.headers.set("Cache-Control", cachedControl);
    response.headers.set("X-RSS-Bridge-Cache", "HIT");
    return response;
  }

  const { diagnostic } = await feed.build(env);
  const response = jsonResponse({ ...diagnostic, cacheStatus: "MISS" });
  response.headers.set("Cache-Control", cacheControl(env, diagnostic.partial));
  response.headers.set("X-RSS-Bridge-Cache", "MISS");
  ctx.waitUntil(cache.put(cacheKey, response.clone()));
  return response;
}

async function feedResponse(
  cacheKey: Request,
  env: Env,
  ctx: ExecutionContextLike,
  cache: CacheLike,
  feed: Feed,
): Promise<Response> {
  const cached = await cache.match(cacheKey);
  if (cached) {
    const response = new Response(cached.body, cached);
    response.headers.set("X-RSS-Bridge-Cache", "HIT");
    return response;
  }

  const { items, diagnostic } = await feed.build(env);
  const xml = renderRss(
    { ...feed.metadata, feedUrl: cacheKey.url },
    items,
    new Date(diagnostic.generatedAt),
  );
  const response = new Response(xml, {
    headers: {
      "Cache-Control": cacheControl(env, diagnostic.partial),
      "Content-Type": "application/rss+xml; charset=UTF-8",
      "X-RSS-Bridge-Items": String(items.length),
      "X-RSS-Bridge-Partial": String(diagnostic.partial),
      "X-RSS-Bridge-Cache": "MISS",
    },
  });
  ctx.waitUntil(cache.put(cacheKey, response.clone()));
  return response;
}

export async function handleRequest(
  request: Request,
  env: Env,
  ctx: ExecutionContextLike,
  cache?: CacheLike,
): Promise<Response> {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  const url = new URL(request.url);
  if (url.pathname === "/build-info.json") {
    const response = jsonResponse({
      ...buildInfo,
      cloudflare: {
        id: env.CF_VERSION_METADATA?.id || null,
        tag: env.CF_VERSION_METADATA?.tag || null,
        timestamp: env.CF_VERSION_METADATA?.timestamp || null,
      },
    });
    response.headers.set("Cache-Control", "no-store");
    return request.method === "HEAD" ? new Response(null, response) : response;
  }
  if (url.pathname === "/") return Response.redirect(new URL("/tidings", url).toString(), 302);

  cache ??= caches.default;

  const feed = FEEDS.find(({ path }) =>
    [path, `${path}/feed`, `${path}/status`].includes(url.pathname),
  );
  if (!feed) return jsonResponse({ error: "Not found" }, 404);

  const isStatus = url.pathname === `${feed.path}/status`;
  const canonicalPath = isStatus ? url.pathname : feed.path;
  const cacheKey = new Request(new URL(canonicalPath, url).toString(), { method: "GET" });
  try {
    const respond = isStatus ? statusResponse : feedResponse;
    const response = await respond(cacheKey, env, ctx, cache, feed);
    return request.method === "HEAD" ? new Response(null, response) : response;
  } catch (error) {
    return jsonResponse(
      { ok: false, error: error instanceof Error ? error.message : String(error) },
      502,
    );
  }
}

export default {
  fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    return handleRequest(request, env, ctx);
  },
};
