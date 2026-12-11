import type { SourceNewsItem } from "./sources";

const GEMINI_TIMEOUT_MS = 12000;

function buildFallbackSummary(item: SourceNewsItem): string {
  const cleanSnippet = item.snippet.replace(/\s+/g, " ").trim();
  const hasCyrillic = /[а-яё]/i.test(cleanSnippet);

  if (cleanSnippet && hasCyrillic && cleanSnippet.length >= 40) {
    const trimmed =
      cleanSnippet.length > 260 ? `${cleanSnippet.slice(0, 257).trimEnd()}...` : cleanSnippet;
    return `${trimmed} Источник: ${item.sourceName}.`;
  }

  if (cleanSnippet && cleanSnippet.length >= 40) {
    const trimmed =
      cleanSnippet.length > 200 ? `${cleanSnippet.slice(0, 197).trimEnd()}...` : cleanSnippet;
    return `Материал «${item.title}» на ${item.sourceName}. Кратко: ${trimmed}`;
  }

  return `Свежая публикация на ${item.sourceName}: «${item.title}». Подробности доступны по ссылке на оригинальный материал.`;
}

export async function summarizeNewsItem(
  item: SourceNewsItem
): Promise<{ summary: string; usedAi: boolean }> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return { summary: buildFallbackSummary(item), usedAi: false };
  }

  const model = process.env.GEMINI_MODEL?.trim() || "gemini-2.5-flash";
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const prompt = [
    "Сделай краткую, информативную выжимку IT-новости на русском языке (строго 2–3 предложения, без markdown-разметки, без вводных фраз вроде «В этой статье»).",
    `Источник: ${item.sourceName}`,
    `Заголовок: ${item.title}`,
    item.snippet ? `Фрагмент/описание: ${item.snippet}` : "",
    `Ссылка: ${item.url}`,
  ]
    .filter(Boolean)
    .join("\n");

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), GEMINI_TIMEOUT_MS);

  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.3,
          maxOutputTokens: 240,
        },
      }),
      signal: controller.signal,
      cache: "no-store",
    });

    if (!res.ok) {
      return { summary: buildFallbackSummary(item), usedAi: false };
    }

    const data = (await res.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
      }>;
    };

    const text = data.candidates?.[0]?.content?.parts
      ?.map((p) => p.text ?? "")
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();

    if (text && text.length >= 20) {
      return { summary: text, usedAi: true };
    }
  } catch {
    // Fallback below
  } finally {
    clearTimeout(timer);
  }

  return { summary: buildFallbackSummary(item), usedAi: false };
}
