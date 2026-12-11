import NewsHubClient from "@/components/NewsHubClient";

const DEFAULT_TELEGRAM_CHANNEL_URL = "https://t.me/test_mcp_news_hub_good";

export default function Home() {
  const telegramChannelUrl =
    process.env.NEXT_PUBLIC_TELEGRAM_CHANNEL_URL?.trim() ||
    DEFAULT_TELEGRAM_CHANNEL_URL;

  return <NewsHubClient telegramChannelUrl={telegramChannelUrl} />;
}
