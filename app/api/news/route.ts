import { NextResponse } from "next/server";
import { isSheetsConfigured, readSheetRows } from "@/lib/sheets";
import { isTelegramConfigured } from "@/lib/telegram";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const sheetsConfigured = isSheetsConfigured();
  const telegramConfigured = isTelegramConfigured();
  const geminiConfigured = Boolean(process.env.GEMINI_API_KEY?.trim());
  const cronProtected = Boolean(process.env.CRON_SECRET?.trim());

  if (!sheetsConfigured) {
    return NextResponse.json({
      ok: true,
      configured: {
        sheets: false,
        telegram: telegramConfigured,
        gemini: geminiConfigured,
        cronProtected,
      },
      sheetTitle: null,
      rows: [],
      message: "Переменные Google Sheets ещё не заданы.",
    });
  }

  try {
    const { sheetTitle, rows } = await readSheetRows();
    return NextResponse.json({
      ok: true,
      configured: {
        sheets: true,
        telegram: telegramConfigured,
        gemini: geminiConfigured,
        cronProtected,
      },
      sheetTitle,
      rows: [...rows].reverse(), // свежие сверху
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        configured: {
          sheets: true,
          telegram: telegramConfigured,
          gemini: geminiConfigured,
          cronProtected,
        },
        sheetTitle: null,
        rows: [],
        error: err instanceof Error ? err.message : "Не удалось прочитать Google Sheets",
      },
      { status: 500 }
    );
  }
}
