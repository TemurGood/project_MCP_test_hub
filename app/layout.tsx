import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "MCP News Hub",
  description: "Базовый шаблон MCP News Hub — дайджест IT-новостей",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru">
      <body className="min-h-screen bg-slate-950 text-slate-100 antialiased">{children}</body>
    </html>
  );
}
