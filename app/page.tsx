import newsData from "@/data/news.json";

interface NewsItem {
  date: string;
  sourceName: string;
  url: string;
  title: string;
  summary: string;
  status: string;
}

const DEFAULT_TELEGRAM_CHANNEL_URL = "https://t.me/test_mcp_news_hub_good";

function getSourceBadgeColor(sourceName: string): string {
  const lower = sourceName.toLowerCase();
  if (lower.includes("habr") || lower.includes("хабр")) {
    return "bg-sky-500/15 text-sky-300 border-sky-500/30";
  }
  if (lower.includes("hacker") || lower.includes("ycombinator")) {
    return "bg-orange-500/15 text-orange-300 border-orange-500/30";
  }
  if (lower.includes("dev")) {
    return "bg-indigo-500/15 text-indigo-300 border-indigo-500/30";
  }
  return "bg-slate-700/50 text-slate-300 border-slate-600/50";
}

function formatUpdatedAt(iso: string): string {
  try {
    return new Intl.DateTimeFormat("ru-RU", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Asia/Tashkent",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export default function Home() {
  const telegramChannelUrl =
    process.env.NEXT_PUBLIC_TELEGRAM_CHANNEL_URL?.trim() ||
    newsData.channelUrl ||
    DEFAULT_TELEGRAM_CHANNEL_URL;

  const items: NewsItem[] = Array.isArray(newsData.items) ? newsData.items : [];

  // Группируем по дате для аккуратных разделителей как в Telegram
  const groupedByDate: Array<{ date: string; items: NewsItem[] }> = [];
  for (const item of items) {
    const key = item.date || "Без даты";
    const last = groupedByDate[groupedByDate.length - 1];
    if (last && last.date === key) {
      last.items.push(item);
    } else {
      groupedByDate.push({ date: key, items: [item] });
    }
  }

  return (
    <div className="min-h-screen bg-[#0e1621] text-slate-100">
      {/* Шапка канала */}
      <header className="sticky top-0 z-20 border-b border-slate-800/80 bg-[#17212b]/95 backdrop-blur">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-4 px-4 py-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-sky-400 to-indigo-500 text-base font-bold text-white shadow-sm">
              N
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-base font-semibold text-white">
                MCP News Hub
              </h1>
              <p className="truncate text-xs text-slate-400">
                dev.to · Хабр · Hacker News
              </p>
            </div>
          </div>

          <a
            href={telegramChannelUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-sky-500 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-sky-400"
          >
            <svg
              className="h-3.5 w-3.5 shrink-0"
              viewBox="0 0 24 24"
              fill="currentColor"
              aria-hidden="true"
            >
              <path d="M21.94 4.66a1.5 1.5 0 0 0-1.64-.26L2.88 11.42a1.5 1.5 0 0 0 .14 2.82l4.46 1.4 1.72 5.18a1.2 1.2 0 0 0 2.04.44l2.58-2.66 4.46 3.24a1.5 1.5 0 0 0 2.34-.9l2.46-14.6a1.5 1.5 0 0 0-1.14-1.68ZM9.6 15.1l-.92 3.1-.92-2.78 9.86-7.08-8.02 6.76Z" />
            </svg>
            Telegram-канал
          </a>
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-4 py-6 space-y-6">
        {/* Компактная информационная карточка */}
        <section className="rounded-2xl border border-slate-800/90 bg-[#17212b] p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <p className="text-sm font-medium text-white">
              Автоматический IT-дайджест каждые 5 часов
            </p>
            <p className="text-xs text-slate-400">
              Обновлено: {formatUpdatedAt(newsData.updatedAt)} · Записей в ленте:{" "}
              {items.length}
            </p>
          </div>
          <a
            href={telegramChannelUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs font-medium text-sky-400 hover:text-sky-300 hover:underline"
          >
            Открыть @test_mcp_news_hub_good ↗
          </a>
        </section>

        {/* Лента новостей из data/news.json */}
        <section className="space-y-4 pb-10">
          {items.length === 0 ? (
            <div className="rounded-2xl border border-slate-800/80 bg-[#17212b] p-6 text-center text-sm text-slate-400">
              Пока нет новостей в <code>data/news.json</code>.
            </div>
          ) : (
            groupedByDate.map((group) => (
              <div key={group.date} className="space-y-3">
                <div className="flex justify-center">
                  <span className="rounded-full bg-[#182533]/90 px-3 py-1 text-xs font-medium text-slate-300 border border-slate-700/60">
                    {group.date}
                  </span>
                </div>

                {group.items.map((item, idx) => (
                  <article
                    key={`${item.url}-${idx}`}
                    className="rounded-2xl rounded-tl-sm border border-slate-800/90 bg-[#182533] p-4 shadow-sm transition hover:border-slate-700"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                      <span
                        className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium ${getSourceBadgeColor(
                          item.sourceName
                        )}`}
                      >
                        {item.sourceName}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-400">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                        {item.status}
                      </span>
                    </div>

                    <h2 className="text-[15px] font-semibold leading-snug text-white">
                      {item.title}
                    </h2>

                    <p className="mt-2 text-sm leading-relaxed text-slate-300">
                      {item.summary}
                    </p>

                    <div className="mt-3 flex items-center justify-between gap-3 border-t border-slate-700/50 pt-2.5 text-xs">
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-medium text-sky-400 hover:text-sky-300 hover:underline truncate"
                      >
                        Читать источник ↗
                      </a>
                      <span className="shrink-0 text-[11px] text-slate-500">
                        {item.date}
                      </span>
                    </div>
                  </article>
                ))}
              </div>
            ))
          )}
        </section>
      </main>
    </div>
  );
}
