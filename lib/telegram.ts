import type { SheetNewsRow } from "./sheets";

const DEFAULT_CHANNEL_ID = "@test_mcp_news_hub_good";

export function isTelegramConfigured(): boolean {
  return Boolean(process.env.BOT_TOKEN?.trim());
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function buildDigestHtml(rows: SheetNewsRow[], dateLabel: string): string {
  const header = `📰 <b>MCP News Hub — дайджест за ${escapeHtml(dateLabel)}</b>\n\nСвежие IT-новости с dev.to, Хабра и Hacker News 👇`;

  const blocks = rows.map((row) => {
    const title = escapeHtml(row.title);
    const summary = escapeHtml(row.summary);
    const sourceLabel = escapeHtml(row.sourceName || "Источник");
    const linkLine = row.url
      ? `🔗 <a href="${escapeHtml(row.url)}">${sourceLabel}</a>`
      : `🔗 ${sourceLabel}`;

    return `🔹 <b>${title}</b>\n${summary}\n${linkLine}`;
  });

  const footer = "#дайджест #IT #MCPNewsHub";
  return `${header}\n\n${blocks.join("\n\n")}\n\n${footer}`;
}

export async function sendTelegramDigest(
  rows: SheetNewsRow[],
  dateLabel: string
): Promise<{ messageId: number; chat: string }> {
  const token = process.env.BOT_TOKEN?.trim();
  const chatId = process.env.CHANNEL_ID?.trim() || DEFAULT_CHANNEL_ID;

  if (!token) {
    throw new Error("Не задана переменная окружения BOT_TOKEN");
  }

  const text = buildDigestHtml(rows, dateLabel);

  const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: chatId,
      text,
      parse_mode: "HTML",
      disable_web_page_preview: true,
    }),
    cache: "no-store",
  });

  const payload = (await res.json()) as {
    ok?: boolean;
    description?: string;
    result?: { message_id?: number; chat?: { username?: string; id?: number } };
  };

  if (!res.ok || !payload.ok || !payload.result?.message_id) {
    throw new Error(
      `Telegram Bot API ошибка (${res.status}): ${payload.description ?? "неизвестная ошибка"}`
    );
  }

  const chat = payload.result.chat?.username
    ? `@${payload.result.chat.username}`
    : chatId;

  return {
    messageId: payload.result.message_id,
    chat,
  };
}
