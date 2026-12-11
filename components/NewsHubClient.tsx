"use client";

import { useCallback, useEffect, useState } from "react";

interface NewsRow {
  rowNumber: number;
  date: string;
  source: string;
  sourceName: string;
  url: string | null;
  title: string;
  summary: string;
  status: string;
}

interface IntegrationStatus {
  sheets: boolean;
  telegram: boolean;
  gemini: boolean;
  cronProtected: boolean;
}

interface NewsApiResponse {
  ok: boolean;
  configured: IntegrationStatus;
  sheetTitle: string | null;
  rows: NewsRow[];
  message?: string;
  error?: string;
}

interface PipelineResult {
  ok: boolean;
  sheetTitle?: string;
  date?: string;
  addedCount?: number;
  publishedCount?: number;
  usedAi?: boolean;
  telegram?: { messageId: number; chat: string } | null;
  addedItems?: Array<{ title: string; source: string }>;
  warnings?: string[];
  error?: string;
}

interface NewsHubClientProps {
  telegramChannelUrl: string;
}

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

export default function NewsHubClient({ telegramChannelUrl }: NewsHubClientProps) {
  const [rows, setRows] = useState<NewsRow[]>([]);
  const [configured, setConfigured] = useState<IntegrationStatus | null>(null);
  const [sheetTitle, setSheetTitle] = useState<string | null>(null);
  const [feedLoading, setFeedLoading] = useState(true);
  const [feedError, setFeedError] = useState<string | null>(null);

  const [running, setRunning] = useState(false);
  const [pipelineResult, setPipelineResult] = useState<PipelineResult | null>(null);
  const [cronSecretInput, setCronSecretInput] = useState("");

  const loadFeed = useCallback(async () => {
    setFeedLoading(true);
    setFeedError(null);
    try {
      const res = await fetch("/api/news", { cache: "no-store" });
      const data = (await res.json()) as NewsApiResponse;
      setConfigured(data.configured);
      setSheetTitle(data.sheetTitle);
      setRows(data.rows ?? []);
      if (!data.ok && data.error) {
        setFeedError(data.error);
      }
    } catch (err) {
      setFeedError(err instanceof Error ? err.message : "Ошибка загрузки ленты");
    } finally {
      setFeedLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadFeed();
  }, [loadFeed]);

  async function handleRunPipeline() {
    setRunning(true);
    setPipelineResult(null);
    try {
      const headers: Record<string, string> = {};
      if (cronSecretInput.trim()) {
        headers["x-cron-secret"] = cronSecretInput.trim();
      }
      const res = await fetch("/api/pipeline/run", {
        method: "POST",
        headers,
      });
      const data = (await res.json()) as PipelineResult;
      setPipelineResult(data);
      if (data.ok) {
        await loadFeed();
      }
    } catch (err) {
      setPipelineResult({
        ok: false,
        error: err instanceof Error ? err.message : "Не удалось выполнить запрос",
      });
    } finally {
      setRunning(false);
    }
  }

  // Группируем новости по дате для Telegram-разделителей
  const groupedByDate: Array<{ date: string; items: NewsRow[] }> = [];
  for (const row of rows) {
    const key = row.date || "Без даты";
    const last = groupedByDate[groupedByDate.length - 1];
    if (last && last.date === key) {
      last.items.push(row);
    } else {
      groupedByDate.push({ date: key, items: [row] });
    }
  }

  return (
    <div className="min-h-screen bg-[#0e1621] text-slate-100">
      {/* Шапка канала в стиле Telegram */}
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
                {sheetTitle ? ` · лист ${sheetTitle}` : ""}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void loadFeed()}
            disabled={feedLoading || running}
            className="shrink-0 rounded-lg border border-slate-700/80 bg-slate-800/60 px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:bg-slate-700/80 hover:text-white disabled:opacity-50"
          >
            {feedLoading ? "Обновление…" : "Обновить"}
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-4 py-5 space-y-5">
        {/* Панель управления и статусы */}
        <section className="rounded-2xl border border-slate-800/90 bg-[#17212b] p-4 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-700/80 bg-slate-900/60 px-2.5 py-1 text-slate-300">
              <span
                className={`h-2 w-2 rounded-full ${
                  configured?.sheets ? "bg-emerald-400" : "bg-amber-400"
                }`}
              />
              Google Sheets: {configured?.sheets ? "подключён" : "не настроен"}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-700/80 bg-slate-900/60 px-2.5 py-1 text-slate-300">
              <span
                className={`h-2 w-2 rounded-full ${
                  configured?.telegram ? "bg-emerald-400" : "bg-amber-400"
                }`}
              />
              Telegram: {configured?.telegram ? "подключён" : "не настроен"}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-700/80 bg-slate-900/60 px-2.5 py-1 text-slate-300">
              <span
                className={`h-2 w-2 rounded-full ${
                  configured?.gemini ? "bg-sky-400" : "bg-slate-500"
                }`}
              />
              Выжимка: {configured?.gemini ? "Gemini AI" : "базовая"}
            </span>
          </div>

          {configured?.cronProtected && (
            <div className="flex items-center gap-2">
              <input
                type="password"
                value={cronSecretInput}
                onChange={(e) => setCronSecretInput(e.target.value)}
                placeholder="CRON_SECRET (для авторизованного запуска)"
                className="w-full rounded-xl border border-slate-700 bg-[#0e1621] px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
              />
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => void handleRunPipeline()}
              disabled={running}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-sky-500 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-sky-400 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {running ? (
                <>
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                  Выполняется…
                </>
              ) : (
                "Собрать и опубликовать"
              )}
            </button>

            <a
              href={telegramChannelUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-sky-500/40 bg-sky-500/10 px-4 py-2.5 text-sm font-medium text-sky-300 transition hover:bg-sky-500/20 hover:text-sky-200"
            >
              <svg
                className="h-4 w-4 shrink-0"
                viewBox="0 0 24 24"
                fill="currentColor"
                aria-hidden="true"
              >
                <path d="M21.94 4.66a1.5 1.5 0 0 0-1.64-.26L2.88 11.42a1.5 1.5 0 0 0 .14 2.82l4.46 1.4 1.72 5.18a1.2 1.2 0 0 0 2.04.44l2.58-2.66 4.46 3.24a1.5 1.5 0 0 0 2.34-.9l2.46-14.6a1.5 1.5 0 0 0-1.14-1.68ZM9.6 15.1l-.92 3.1-.92-2.78 9.86-7.08-8.02 6.76Z" />
              </svg>
              Открыть Telegram-канал
            </a>
          </div>

          {/* Статус выполнения пайплайна */}
          {running && (
            <div className="rounded-xl border border-sky-500/30 bg-sky-500/10 px-3.5 py-2.5 text-xs text-sky-200">
              Собираем свежие материалы с dev.to, Хабра и Hacker News, сохраняем в Google
              Sheets и отправляем дайджест в Telegram…
            </div>
          )}

          {pipelineResult && (
            <div
              className={`rounded-xl border px-3.5 py-3 text-xs space-y-1.5 ${
                pipelineResult.ok
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-100"
                  : "border-rose-500/30 bg-rose-500/10 text-rose-200"
              }`}
            >
              {pipelineResult.ok ? (
                <>
                  <p className="font-semibold text-emerald-300">
                    Пайплайн выполнен успешно
                  </p>
                  <p>
                    Добавлено новых новостей:{" "}
                    <strong>{pipelineResult.addedCount ?? 0}</strong> · Опубликовано в
                    Telegram: <strong>{pipelineResult.publishedCount ?? 0}</strong>
                    {pipelineResult.telegram
                      ? ` (${pipelineResult.telegram.chat}, #${pipelineResult.telegram.messageId})`
                      : ""}
                  </p>
                  {pipelineResult.addedCount === 0 &&
                    pipelineResult.publishedCount === 0 && (
                      <p className="text-emerald-200/80">
                        Новых уникальных новостей сейчас не найдено — все актуальные
                        материалы уже есть в таблице.
                      </p>
                    )}
                </>
              ) : (
                <>
                  <p className="font-semibold text-rose-300">Ошибка выполнения</p>
                  <p>{pipelineResult.error}</p>
                </>
              )}

              {pipelineResult.warnings && pipelineResult.warnings.length > 0 && (
                <ul className="list-disc pl-4 text-amber-200/90 space-y-0.5 pt-1">
                  {pipelineResult.warnings.map((w, idx) => (
                    <li key={idx}>{w}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </section>

        {/* Ошибка загрузки ленты */}
        {feedError && (
          <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-200">
            <p className="font-semibold text-rose-300">Не удалось загрузить таблицу</p>
            <p className="mt-1 text-xs">{feedError}</p>
          </div>
        )}

        {/* Лента новостей в стиле Telegram-колонки */}
        <section className="space-y-4 pb-10">
          {feedLoading && rows.length === 0 ? (
            <div className="space-y-3">
              {[1, 2, 3].map((n) => (
                <div
                  key={n}
                  className="animate-pulse rounded-2xl rounded-tl-sm border border-slate-800/80 bg-[#182533] p-4 space-y-3"
                >
                  <div className="flex justify-between">
                    <div className="h-4 w-28 rounded bg-slate-700" />
                    <div className="h-4 w-20 rounded bg-slate-700" />
                  </div>
                  <div className="h-4 w-4/5 rounded bg-slate-700" />
                  <div className="h-3 w-full rounded bg-slate-800" />
                  <div className="h-3 w-3/4 rounded bg-slate-800" />
                </div>
              ))}
            </div>
          ) : rows.length === 0 ? (
            <div className="rounded-2xl border border-slate-800/80 bg-[#17212b] p-6 text-center space-y-2">
              <p className="text-sm font-medium text-slate-200">Лента пока пуста</p>
              <p className="text-xs text-slate-400">
                {configured?.sheets
                  ? "Нажмите «Собрать и опубликовать», чтобы загрузить свежие новости."
                  : "Пропишите переменные окружения Google Sheets и Telegram в Vercel → Settings → Environment Variables."}
              </p>
            </div>
          ) : (
            groupedByDate.map((group) => (
              <div key={group.date} className="space-y-3">
                {/* Дата-разделитель как в Telegram */}
                <div className="flex justify-center">
                  <span className="rounded-full bg-[#182533]/90 px-3 py-1 text-xs font-medium text-slate-300 border border-slate-700/60">
                    {group.date}
                  </span>
                </div>

                {group.items.map((item) => {
                  const isPublished =
                    item.status.trim().toLowerCase() === "опубликовано";
                  return (
                    <article
                      key={item.rowNumber}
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
                        <span
                          className={`inline-flex items-center gap-1 text-[11px] font-medium ${
                            isPublished ? "text-emerald-400" : "text-amber-300"
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              isPublished ? "bg-emerald-400" : "bg-amber-400"
                            }`}
                          />
                          {item.status || "Без статуса"}
                        </span>
                      </div>

                      <h2 className="text-[15px] font-semibold leading-snug text-white">
                        {item.title}
                      </h2>

                      <p className="mt-2 text-sm leading-relaxed text-slate-300">
                        {item.summary}
                      </p>

                      <div className="mt-3 flex items-center justify-between gap-3 border-t border-slate-700/50 pt-2.5 text-xs">
                        {item.url ? (
                          <a
                            href={item.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-medium text-sky-400 hover:text-sky-300 hover:underline truncate"
                          >
                            Читать источник ↗
                          </a>
                        ) : (
                          <span className="text-slate-500">Ссылка не указана</span>
                        )}
                        <span className="shrink-0 text-[11px] text-slate-500">
                          строка #{item.rowNumber}
                        </span>
                      </div>
                    </article>
                  );
                })}
              </div>
            ))
          )}
        </section>
      </main>
    </div>
  );
}
