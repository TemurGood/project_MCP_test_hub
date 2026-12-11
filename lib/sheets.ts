import crypto from "node:crypto";

export interface SheetNewsRow {
  rowNumber: number;
  date: string;
  source: string;
  sourceName: string;
  url: string | null;
  title: string;
  summary: string;
  status: string;
}

export interface NewNewsRowInput {
  date: string;
  source: string;
  title: string;
  summary: string;
  status: string;
}

const SHEETS_SCOPE = "https://www.googleapis.com/auth/spreadsheets";
const TOKEN_URI = "https://oauth2.googleapis.com/token";
const SHEETS_API_BASE = "https://sheets.googleapis.com/v4/spreadsheets";

let cachedToken: { token: string; expiresAt: number } | null = null;
let cachedSheetTitle: { spreadsheetId: string; title: string } | null = null;

function getRequiredConfig() {
  const spreadsheetId = process.env.GOOGLE_SHEETS_ID?.trim();
  const clientEmail = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL?.trim();
  const rawPrivateKey = process.env.GOOGLE_PRIVATE_KEY?.trim();

  if (!spreadsheetId || !clientEmail || !rawPrivateKey) {
    const missing = [
      !spreadsheetId && "GOOGLE_SHEETS_ID",
      !clientEmail && "GOOGLE_SERVICE_ACCOUNT_EMAIL",
      !rawPrivateKey && "GOOGLE_PRIVATE_KEY",
    ].filter(Boolean);
    throw new Error(`Не заданы переменные окружения Google Sheets: ${missing.join(", ")}`);
  }

  const privateKey = rawPrivateKey
    .replace(/^["']|["']$/g, "")
    .replace(/\\n/g, "\n");

  return { spreadsheetId, clientEmail, privateKey };
}

export function isSheetsConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_SHEETS_ID?.trim() &&
      process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL?.trim() &&
      process.env.GOOGLE_PRIVATE_KEY?.trim()
  );
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

async function getAccessToken(): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  if (cachedToken && cachedToken.expiresAt > now + 60) {
    return cachedToken.token;
  }

  const { clientEmail, privateKey } = getRequiredConfig();

  const header = base64UrlEncode(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const payload = base64UrlEncode(
    JSON.stringify({
      iss: clientEmail,
      scope: SHEETS_SCOPE,
      aud: TOKEN_URI,
      iat: now,
      exp: now + 3600,
    })
  );

  const signingInput = `${header}.${payload}`;
  const signer = crypto.createSign("RSA-SHA256");
  signer.update(signingInput);
  signer.end();
  const signature = base64UrlEncode(signer.sign(privateKey));
  const assertion = `${signingInput}.${signature}`;

  const body = new URLSearchParams({
    grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
    assertion,
  });

  const res = await fetch(TOKEN_URI, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
    cache: "no-store",
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Ошибка авторизации Google Service Account (${res.status}): ${errText}`);
  }

  const data = (await res.json()) as { access_token?: string; expires_in?: number };
  if (!data.access_token) {
    throw new Error("Google OAuth не вернул access_token");
  }

  cachedToken = {
    token: data.access_token,
    expiresAt: now + (data.expires_in ?? 3500),
  };

  return data.access_token;
}

async function sheetsFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const token = await getAccessToken();
  const res = await fetch(`${SHEETS_API_BASE}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
    cache: "no-store",
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Google Sheets API ошибка (${res.status}): ${errText}`);
  }

  return (await res.json()) as T;
}

function escapeSheetName(name: string): string {
  if (/^[A-Za-z0-9_]+$/.test(name)) {
    return name;
  }
  return `'${name.replace(/'/g, "''")}'`;
}

export async function resolveSheetTitle(explicitSheetName?: string): Promise<string> {
  const fromArgOrEnv = explicitSheetName?.trim() || process.env.GOOGLE_SHEETS_TAB?.trim();
  if (fromArgOrEnv) {
    return fromArgOrEnv;
  }

  const { spreadsheetId } = getRequiredConfig();
  if (cachedSheetTitle && cachedSheetTitle.spreadsheetId === spreadsheetId) {
    return cachedSheetTitle.title;
  }

  const meta = await sheetsFetch<{
    sheets?: Array<{ properties?: { title?: string } }>;
  }>(`/${spreadsheetId}?fields=sheets.properties.title`);

  const firstTitle = meta.sheets?.[0]?.properties?.title?.trim() || "Sheet1";
  cachedSheetTitle = { spreadsheetId, title: firstTitle };
  return firstTitle;
}

function extractUrl(text: string): string | null {
  const match = text.match(/https?:\/\/[^\s)]+/i);
  return match ? match[0].replace(/[.,;]+$/, "") : null;
}

function extractSourceName(sourceCell: string): string {
  const cleaned = sourceCell.replace(/https?:\/\/[^\s)]+/gi, "").replace(/[—–\-|]+$/, "").trim();
  if (cleaned) return cleaned;
  const url = extractUrl(sourceCell);
  if (url) {
    try {
      return new URL(url).hostname.replace(/^www\./, "");
    } catch {
      return url;
    }
  }
  return "Источник";
}

export function normalizeUrl(url: string): string {
  try {
    const parsed = new URL(url.trim());
    parsed.hash = "";
    const normalizedPath = parsed.pathname.replace(/\/+$/, "");
    return `${parsed.protocol}//${parsed.hostname.toLowerCase()}${normalizedPath}${parsed.search}`.toLowerCase();
  } catch {
    return url.trim().toLowerCase().replace(/\/+$/, "");
  }
}

export function normalizeTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function isDuplicateRow(
  existingRows: SheetNewsRow[],
  candidateUrl: string,
  candidateTitle: string
): boolean {
  const normUrl = normalizeUrl(candidateUrl);
  const normTitle = normalizeTitle(candidateTitle);

  return existingRows.some((row) => {
    if (row.url && normalizeUrl(row.url) === normUrl) {
      return true;
    }
    if (row.title && normTitle.length > 0 && normalizeTitle(row.title) === normTitle) {
      return true;
    }
    return false;
  });
}

async function readRawValues(spreadsheetId: string, sheetTitle: string): Promise<string[][]> {
  const range = encodeURIComponent(`${escapeSheetName(sheetTitle)}!A1:E1000`);
  const data = await sheetsFetch<{ values?: string[][] }>(
    `/${spreadsheetId}/values/${range}`
  );
  return data.values ?? [];
}

export async function readSheetRows(
  sheetName?: string
): Promise<{ sheetTitle: string; rows: SheetNewsRow[]; nextEmptyRow: number }> {
  const { spreadsheetId } = getRequiredConfig();
  const sheetTitle = await resolveSheetTitle(sheetName);
  const values = await readRawValues(spreadsheetId, sheetTitle);

  const rows: SheetNewsRow[] = [];
  let lastPopulatedRow = 1;

  for (let i = 1; i < values.length; i++) {
    const raw = values[i] ?? [];
    const date = (raw[0] ?? "").trim();
    const source = (raw[1] ?? "").trim();
    const title = (raw[2] ?? "").trim();
    const summary = (raw[3] ?? "").trim();
    const status = (raw[4] ?? "").trim();

    // Пропускаем пустые строки (даже если в столбце E стоит FALSE от чекбокса)
    if (!date && !source && !title && !summary) {
      continue;
    }

    const rowNumber = i + 1;
    lastPopulatedRow = rowNumber;
    rows.push({
      rowNumber,
      date,
      source,
      sourceName: extractSourceName(source),
      url: extractUrl(source),
      title,
      summary,
      status,
    });
  }

  return {
    sheetTitle,
    rows,
    nextEmptyRow: lastPopulatedRow + 1,
  };
}

export async function appendNewsRows(
  newRows: NewNewsRowInput[],
  sheetName?: string
): Promise<{ sheetTitle: string; writtenRowNumbers: number[] }> {
  if (newRows.length === 0) {
    const sheetTitle = await resolveSheetTitle(sheetName);
    return { sheetTitle, writtenRowNumbers: [] };
  }

  const { spreadsheetId } = getRequiredConfig();
  const { sheetTitle, nextEmptyRow } = await readSheetRows(sheetName);

  const startRow = nextEmptyRow;
  const endRow = startRow + newRows.length - 1;
  const range = `${escapeSheetName(sheetTitle)}!A${startRow}:E${endRow}`;

  const body = {
    range,
    majorDimension: "ROWS",
    values: newRows.map((row) => [
      row.date,
      row.source,
      row.title,
      row.summary,
      row.status,
    ]),
  };

  await sheetsFetch(
    `/${spreadsheetId}/values/${encodeURIComponent(range)}?valueInputOption=USER_ENTERED`,
    {
      method: "PUT",
      body: JSON.stringify(body),
    }
  );

  const writtenRowNumbers = newRows.map((_, idx) => startRow + idx);
  return { sheetTitle, writtenRowNumbers };
}

export async function updateRowStatuses(
  rowNumbers: number[],
  newStatus: string,
  sheetName?: string
): Promise<void> {
  if (rowNumbers.length === 0) return;

  const { spreadsheetId } = getRequiredConfig();
  const sheetTitle = await resolveSheetTitle(sheetName);
  const escaped = escapeSheetName(sheetTitle);

  const body = {
    valueInputOption: "USER_ENTERED",
    data: rowNumbers.map((rowNumber) => ({
      range: `${escaped}!E${rowNumber}`,
      values: [[newStatus]],
    })),
  };

  await sheetsFetch(`/${spreadsheetId}/values:batchUpdate`, {
    method: "POST",
    body: JSON.stringify(body),
  });
}
