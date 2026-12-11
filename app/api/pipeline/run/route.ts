import { NextRequest, NextResponse } from "next/server";
import {
  appendNewsRows,
  isDuplicateRow,
  isSheetsConfigured,
  readSheetRows,
  updateRowStatuses,
  type NewNewsRowInput,
} from "@/lib/sheets";
import { fetchAllSources, type SourceNewsItem } from "@/lib/sources";
import { summarizeNewsItem } from "@/lib/summarizer";
import { isTelegramConfigured, sendTelegramDigest } from "@/lib/telegram";

export const runtime = "nodejs";
export const maxDuration = 60;

function formatTodayDate(): string {
  const timeZone = process.env.APP_TIMEZONE?.trim() || "Asia/Tashkent";
  try {
    return new Intl.DateTimeFormat("ru-RU", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      timeZone,
    }).format(new Date());
  } catch {
    const now = new Date();
    const dd = String(now.getUTCDate()).padStart(2, "0");
    const mm = String(now.getUTCMonth() + 1).padStart(2, "0");
    const yyyy = now.getUTCFullYear();
    return `${dd}.${mm}.${yyyy}`;
  }
}

function isAuthorized(req: NextRequest): boolean {
  const cronSecret = process.env.CRON_SECRET?.trim();
  if (!cronSecret) {
    return true;
  }

  const authHeader = req.headers.get("authorization") ?? "";
  const bearerToken = authHeader.startsWith("Bearer ")
    ? authHeader.slice(7).trim()
    : "";
  const customHeader = req.headers.get("x-cron-secret")?.trim() ?? "";

  return bearerToken === cronSecret || customHeader === cronSecret;
}

async function runPipeline(req: NextRequest) {
  if (!isAuthorized(req)) {
    return NextResponse.json(
      {
        ok: false,
        error: "Требуется авторизация (передайте CRON_SECRET в заголовке Authorization: Bearer ... или x-cron-secret).",
      },
      { status: 401 }
    );
  }

  if (!isSheetsConfigured()) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "Google Sheets не настроен. Задайте GOOGLE_SHEETS_ID, GOOGLE_SERVICE_ACCOUNT_EMAIL и GOOGLE_PRIVATE_KEY в переменных окружения.",
      },
      { status: 500 }
    );
  }

  const warnings: string[] = [];

  try {
    // 1. Читаем текущие строки из Google Sheets
    const { sheetTitle, rows: existingRows } = await readSheetRows();

    // 2. Собираем свежие новости со всех 3 источников
    const sourceResults = await fetchAllSources();
    const selectedItems: SourceNewsItem[] = [];

    for (const source of sourceResults) {
      if (source.error) {
        warnings.push(`${source.sourceName}: ${source.error}`);
      }
      const freshItem = source.items.find(
        (candidate) => !isDuplicateRow(existingRows, candidate.url, candidate.title)
      );
      if (freshItem) {
        selectedItems.push(freshItem);
      }
    }

    // 3. Делаем выжимки и записываем новые строки со статусом «Готово»
    const today = formatTodayDate();
    let usedAiCount = 0;
    const rowsToAdd: NewNewsRowInput[] = [];

    if (selectedItems.length > 0) {
      const summaries = await Promise.all(
        selectedItems.map((item) => summarizeNewsItem(item))
      );

      selectedItems.forEach((item, idx) => {
        if (summaries[idx].usedAi) usedAiCount += 1;
        rowsToAdd.push({
          date: today,
          source: `${item.sourceName} — ${item.url}`,
          title: item.title,
          summary: summaries[idx].summary,
          status: "Готово",
        });
      });

      await appendNewsRows(rowsToAdd, sheetTitle);
    }

    // 4. Находим все строки со статусом «Готово» и публикуем в Telegram
    const refreshed = await readSheetRows(sheetTitle);
    const readyRows = refreshed.rows.filter(
      (r) => r.status.trim().toLowerCase() === "готово"
    );

    let telegramResult: { messageId: number; chat: string } | null = null;
    let publishedCount = 0;

    if (readyRows.length > 0) {
      if (!isTelegramConfigured()) {
        warnings.push(
          "BOT_TOKEN не задан — новые строки сохранены в Google Sheets со статусом «Готово», но не опубликованы в Telegram."
        );
      } else {
        telegramResult = await sendTelegramDigest(readyRows, today);
        await updateRowStatuses(
          readyRows.map((r) => r.rowNumber),
          "Опубликовано",
          sheetTitle
        );
        publishedCount = readyRows.length;
      }
    }

    return NextResponse.json({
      ok: true,
      sheetTitle,
      date: today,
      addedCount: rowsToAdd.length,
      publishedCount,
      usedAi: usedAiCount > 0,
      telegram: telegramResult,
      addedItems: rowsToAdd.map((r) => ({
        title: r.title,
        source: r.source,
      })),
      warnings,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Непредвиденная ошибка выполнения пайплайна";
    return NextResponse.json(
      {
        ok: false,
        error: message,
        warnings,
      },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  return runPipeline(req);
}

export async function GET(req: NextRequest) {
  // Поддержка Vercel Cron Jobs (они отправляют GET с Authorization: Bearer CRON_SECRET)
  return runPipeline(req);
}
