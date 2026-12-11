export type SourceKey = "devto" | "habr" | "hn";

export interface SourceNewsItem {
  sourceKey: SourceKey;
  sourceName: string;
  title: string;
  url: string;
  snippet: string;
}

export interface SourceFetchResult {
  sourceKey: SourceKey;
  sourceName: string;
  items: SourceNewsItem[];
  error?: string;
}

const REQUEST_TIMEOUT_MS = 9000;
const DEFAULT_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (compatible; MCPNewsHubBot/1.0; +https://github.com/TemurGood/project_MCP_test_hub)",
  Accept: "application/json, application/rss+xml, application/xml, text/html;q=0.9, */*;q=0.8",
};

async function fetchWithTimeout(
  url: string,
  timeoutMs = REQUEST_TIMEOUT_MS
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      headers: DEFAULT_HEADERS,
      signal: controller.signal,
      cache: "no-store",
    });
  } finally {
    clearTimeout(timer);
  }
}

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;|&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, (_, num) => String.fromCharCode(Number(num)))
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
}

function stripHtml(html: string): string {
  return decodeHtmlEntities(html)
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function parseRssItems(xml: string, limit = 10): Array<{ title: string; url: string; snippet: string }> {
  const items: Array<{ title: string; url: string; snippet: string }> = [];
  const itemMatches = xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi);

  for (const match of itemMatches) {
    if (items.length >= limit) break;
    const block = match[1];
    const titleMatch = block.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
    const linkMatch = block.match(/<link\b[^>]*>([\s\S]*?)<\/link>/i);
    const descMatch = block.match(/<description\b[^>]*>([\s\S]*?)<\/description>/i);

    const title = titleMatch ? stripHtml(titleMatch[1]) : "";
    const url = linkMatch ? stripHtml(linkMatch[1]) : "";
    const snippet = descMatch ? stripHtml(descMatch[1]).slice(0, 400) : "";

    if (title && url.startsWith("http")) {
      items.push({ title, url, snippet });
    }
  }

  return items;
}

async function fetchDevTo(): Promise<SourceFetchResult> {
  const sourceKey: SourceKey = "devto";
  const sourceName = "DEV Community (dev.to)";

  // 1. Primary: Official dev.to JSON API
  try {
    const res = await fetchWithTimeout("https://dev.to/api/articles?top=1&per_page=10");
    if (res.ok) {
      const articles = (await res.json()) as Array<{
        title?: string;
        url?: string;
        description?: string;
      }>;
      const items: SourceNewsItem[] = articles
        .filter((a) => a.title && a.url)
        .map((a) => ({
          sourceKey,
          sourceName,
          title: a.title!.trim(),
          url: a.url!.trim(),
          snippet: (a.description ?? "").trim().slice(0, 400),
        }));
      if (items.length > 0) {
        return { sourceKey, sourceName, items };
      }
    }
  } catch {
    // fallback below
  }

  // 2. Fallback: RSS feed
  try {
    const res = await fetchWithTimeout("https://dev.to/feed");
    if (res.ok) {
      const xml = await res.text();
      const parsed = parseRssItems(xml, 10);
      if (parsed.length > 0) {
        return {
          sourceKey,
          sourceName,
          items: parsed.map((p) => ({ sourceKey, sourceName, ...p })),
        };
      }
    }
  } catch (err) {
    return {
      sourceKey,
      sourceName,
      items: [],
      error: err instanceof Error ? err.message : "Не удалось загрузить dev.to",
    };
  }

  return { sourceKey, sourceName, items: [], error: "dev.to не вернул статьи" };
}

async function fetchHabr(): Promise<SourceFetchResult> {
  const sourceKey: SourceKey = "habr";
  const sourceName = "Хабр (habr.com)";

  // 1. Primary: Official Habr News RSS
  try {
    const res = await fetchWithTimeout("https://habr.com/ru/rss/news/?fl=ru");
    if (res.ok) {
      const xml = await res.text();
      const parsed = parseRssItems(xml, 10);
      if (parsed.length > 0) {
        return {
          sourceKey,
          sourceName,
          items: parsed.map((p) => ({ sourceKey, sourceName, ...p })),
        };
      }
    }
  } catch {
    // fallback below
  }

  // 2. Fallback: HTML parsing of habr.com/ru/news/
  try {
    const res = await fetchWithTimeout("https://habr.com/ru/news/");
    if (res.ok) {
      const html = await res.text();
      const items: SourceNewsItem[] = [];
      const matches = html.matchAll(
        /href="(\/ru\/(?:news|articles|companies\/[^"]+\/(?:news|articles))\/\d+\/)"[^>]*class="tm-title__link"[^>]*>\s*<span>([^<]+)<\/span>/gi
      );
      for (const m of matches) {
        if (items.length >= 10) break;
        const url = `https://habr.com${m[1]}`;
        const title = decodeHtmlEntities(m[2]).trim();
        if (title) {
          items.push({ sourceKey, sourceName, title, url, snippet: "" });
        }
      }
      if (items.length > 0) {
        return { sourceKey, sourceName, items };
      }
    }
  } catch (err) {
    return {
      sourceKey,
      sourceName,
      items: [],
      error: err instanceof Error ? err.message : "Не удалось загрузить Хабр",
    };
  }

  return { sourceKey, sourceName, items: [], error: "Хабр не вернул новости" };
}

async function fetchHackerNews(): Promise<SourceFetchResult> {
  const sourceKey: SourceKey = "hn";
  const sourceName = "Hacker News (news.ycombinator.com)";

  // 1. Primary: Official Hacker News Firebase API
  try {
    const idsRes = await fetchWithTimeout(
      "https://hacker-news.firebaseio.com/v0/topstories.json"
    );
    if (idsRes.ok) {
      const ids = ((await idsRes.json()) as number[]).slice(0, 10);
      const settled = await Promise.allSettled(
        ids.map(async (id) => {
          const itemRes = await fetchWithTimeout(
            `https://hacker-news.firebaseio.com/v0/item/${id}.json`,
            5000
          );
          if (!itemRes.ok) return null;
          return (await itemRes.json()) as {
            id?: number;
            title?: string;
            url?: string;
            score?: number;
          };
        })
      );

      const items: SourceNewsItem[] = [];
      for (const s of settled) {
        if (s.status !== "fulfilled") continue;
        const raw = s.value;
        if (!raw || !raw.title) continue;
        const title = raw.title.trim();
        if (!title) continue;
        const url = raw.url?.startsWith("http")
          ? raw.url
          : `https://news.ycombinator.com/item?id=${raw.id}`;
        items.push({
          sourceKey,
          sourceName,
          title,
          url,
          snippet: raw.score ? `Популярная публикация на Hacker News (рейтинг: ${raw.score}).` : "",
        });
      }
      if (items.length > 0) {
        return { sourceKey, sourceName, items };
      }
    }
  } catch {
    // fallback below
  }

  // 2. Fallback: HTML parsing of news.ycombinator.com
  try {
    const res = await fetchWithTimeout("https://news.ycombinator.com/");
    if (res.ok) {
      const html = await res.text();
      const items: SourceNewsItem[] = [];
      const matches = html.matchAll(
        /<span class="titleline"><a href="([^"]+)"[^>]*>([^<]+)<\/a>/gi
      );
      for (const m of matches) {
        if (items.length >= 10) break;
        const href = m[1];
        const url = href.startsWith("http")
          ? href
          : `https://news.ycombinator.com/${href.replace(/^\/+/, "")}`;
        const title = decodeHtmlEntities(m[2]).trim();
        if (title) {
          items.push({ sourceKey, sourceName, title, url, snippet: "" });
        }
      }
      if (items.length > 0) {
        return { sourceKey, sourceName, items };
      }
    }
  } catch (err) {
    return {
      sourceKey,
      sourceName,
      items: [],
      error: err instanceof Error ? err.message : "Не удалось загрузить Hacker News",
    };
  }

  return { sourceKey, sourceName, items: [], error: "Hacker News не вернул новости" };
}

export async function fetchAllSources(): Promise<SourceFetchResult[]> {
  const results = await Promise.all([fetchDevTo(), fetchHabr(), fetchHackerNews()]);
  return results;
}
