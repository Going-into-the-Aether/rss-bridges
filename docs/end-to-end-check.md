# End-to-end check

Use this to run the Worker on your machine against the live publisher sites and check what both feeds return. It needs no Cloudflare login and no secret. Run it from the repository root, in one shell, because later steps use `$out`.

## 1. Start the Worker

```bash
npm ci
curl -sS http://localhost:8787/build-info.json
out=$(mktemp -d)
npm run dev -- --persist-to "$out/state" > "$out/dev.log" 2>&1 &
curl -sS --retry 30 --retry-delay 1 --retry-connrefused http://localhost:8787/build-info.json
grep Ready "$out/dev.log"
```

- The first `curl` must fail to connect. If it answers, another server holds the port, and you would be testing that one.
- A few `Couldn't connect` lines from the second `curl` are normal while the Worker starts.
- `source_commit` in the second `curl` must equal `git rev-parse HEAD`. `source_dirty` is `true` if you have uncommitted changes.
- The log must say `Ready on http://localhost:8787`.

## 2. Request the feeds and status routes

Request each one once. These requests fetch the publisher sites, so do not loop over them.

```bash
for r in tidings the-christadelphian tidings/status the-christadelphian/status; do
  f="$out/$(echo "$r" | tr / -)"
  curl -sS -m 180 -D "$f.headers" -o "$f.body" -w "$r %{http_code} %{time_total}s\n" "http://localhost:8787/$r"
  grep -iE '^(content-type|cache-control|x-rss)' "$f.headers"
done
jq . "$out/tidings-status.body" "$out/the-christadelphian-status.body"
```

A good result:

- All four return `200`. Feeds are `application/rss+xml` and status routes are `application/json`.
- Each shows `X-RSS-Bridge-Cache: MISS`, and each feed shows `X-RSS-Bridge-Partial: false`.
- Both status bodies show `ok: true`, `partial: false` and `ok: true` for every source.
- Tidings: `mergedItems` equals `targetItems` (200) and `authorFallbacks` is 0.
- The Christadelphian: `skippedRecords` is empty. Most items fall back to `The Christadelphian Office` as author, so a high `authorFallbacks` is normal (54 of 55 on 2026-12-24).
- `newest` has a recent date for that publisher and a plausible title and author.
- `sources.posts.endpoint` is on `thechristadelphian.com`. A `raw.githubusercontent.com` endpoint means the run used the snapshot fallback, not the live source.

## 3. Check the RSS content

A `200` does not prove the feed is right. This parses both feeds.

```bash
python3 -I - "$out/tidings.body" tidings.org "$out/the-christadelphian.body" thechristadelphian.com <<'PY'
import sys, re, collections, email.utils as eu, xml.etree.ElementTree as ET
DC = "{http://purl.org/dc/elements/1.1/}creator"
BODY = "{http://purl.org/rss/1.0/modules/content/}encoded"
for path, host in zip(sys.argv[1::2], sys.argv[2::2]):
    root = ET.parse(path).getroot()  # fails on invalid XML
    items = root.find("channel").findall("item")
    links = [i.findtext("link") or "" for i in items]
    dates = [eu.parsedate_to_datetime(i.findtext("pubDate")) for i in items]
    authors = collections.Counter(c.text for i in items for c in i.findall(DC))
    bodies = [i.findtext(BODY) or "" for i in items]
    print(host, root.tag, root.get("version"))
    print("  items:", len(items), "unique guids:", len({i.findtext("guid") for i in items}))
    print("  off-site links:", sum(not l.startswith(f"https://{host}/") for l in links))
    print("  guid != link:", sum(i.findtext("guid") != i.findtext("link") for i in items))
    print("  dates:", min(dates).date(), "to", max(dates).date(), "newest first:", dates == sorted(dates, reverse=True))
    print("  no author:", sum(not i.findall(DC) for i in items), "fm_dev:", authors["fm_dev"])
    print("  top authors:", authors.most_common(4))
    print("  empty body:", sum(not b.strip() for b in bodies),
          "body != description:", sum(b != (i.findtext("description") or "") for b, i in zip(bodies, items)))
    print("  relative src/href:", sum(len(re.findall(r'\s(?:src|href)="(?![a-z]+:|#|//)', b)) for b in bodies))
    print("  first:", items[0].findtext("title"), links[0])
PY
```

A good result is `rss 2.0` for both, with:

- Item count equal to `mergedItems` in the status body, and the same number of unique GUIDs.
- `0` for off-site links, `guid != link`, no author, `fm_dev`, empty body, `body != description` and relative `src`/`href`.
- `newest first: True`, and no date in the future.

Then open the `first` link of each feed on the publisher's site. Compare the title, date and byline with the feed.

## 4. Check the cache, aliases and failures

```bash
for r in tidings tidings/feed the-christadelphian/feed; do
  echo "$r"; curl -sS -o /dev/null -D - "http://localhost:8787/$r" | grep -iE '^(HTTP|x-rss)'
done
curl -sS -i http://localhost:8787/nope; echo
curl -sS -i -X POST http://localhost:8787/tidings; echo
curl -sS -I http://localhost:8787/
curl -sS -I http://localhost:8787/tidings
```

In order: three `200` responses with `HIT`; `404` with `{"error": "Not found"}`; `405` with `{"error": "Method not allowed"}`; `302` to `/tidings`; and `200` headers with no body for `HEAD`.

## 5. Stop the server

```bash
pkill -f "$PWD/node_modules/.bin/wrangler dev"
sleep 3
curl -sS http://localhost:8787/build-info.json
```

The `curl` must fail to connect. The pattern includes this checkout's path, so it leaves servers from other checkouts running.

## Traps

- The local cache survives a restart. A plain `npm run dev` can serve a `HIT` built by older code for up to an hour. `--persist-to "$out/state"` gives each run an empty cache.
- After an edit, restart with a new `$out` before you trust a response. Otherwise a cached one can hide the change.
- `kill` on a saved `$!` PID from `setsid npm run dev &` did not stop the server. Use the `pkill` command above.

## What this does not prove

- That Cloudflare can reach the publishers. They can block Cloudflare's network while your machine gets through.
- The snapshot fallback or the `502` response. A healthy run uses neither. Unit tests cover the fallback and a total source failure with stubs, but none asserts the `502`.
- The custom domain, edge caching, version metadata and the settings of the deployed Worker.
- How Readwise Reader imports or shows the items.
