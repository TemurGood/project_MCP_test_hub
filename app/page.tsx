const sources = ["dev.to", "Хабр", "Hacker News"];

const statusItems = [
  { label: "Сайт", value: "Работает", ok: true },
  { label: "Google Sheets", value: "Будет подключено", ok: false },
  { label: "Telegram-бот", value: "Будет подключено", ok: false },
];

const placeholderCards = [1, 2, 3];

export default function Home() {
  return (
    <div className="flex min-h-screen flex-col">
      {/* Header */}
      <header className="border-b border-slate-800 bg-slate-900/60 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-500 text-lg font-bold">
              N
            </span>
            <span className="text-lg font-semibold">MCP News Hub</span>
          </div>
          <nav className="hidden gap-6 text-sm text-slate-400 sm:flex">
            <a href="#status" className="hover:text-slate-100">Статус</a>
            <a href="#feed" className="hover:text-slate-100">Лента</a>
            <a href="#about" className="hover:text-slate-100">О проекте</a>
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 space-y-12 px-6 py-12">
        {/* Hero */}
        <section className="space-y-4">
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
            Дайджест IT-новостей
          </h1>
          <p className="max-w-2xl text-slate-400">
            Ежедневная подборка главных новостей с {sources.join(", ")} — с краткими выжимками
            на русском языке.
          </p>
        </section>

        {/* Status */}
        <section id="status" className="space-y-4">
          <h2 className="text-xl font-semibold">Статус</h2>
          <div className="grid gap-4 sm:grid-cols-3">
            {statusItems.map((item) => (
              <div
                key={item.label}
                className="rounded-xl border border-slate-800 bg-slate-900 p-4"
              >
                <p className="text-sm text-slate-400">{item.label}</p>
                <p className="mt-2 flex items-center gap-2 font-medium">
                  <span
                    className={`h-2.5 w-2.5 rounded-full ${
                      item.ok ? "bg-emerald-400" : "bg-amber-400"
                    }`}
                  />
                  {item.value}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Feed placeholder */}
        <section id="feed" className="space-y-4">
          <h2 className="text-xl font-semibold">Лента новостей</h2>
          <div className="grid gap-4 md:grid-cols-3">
            {placeholderCards.map((n) => (
              <article
                key={n}
                className="animate-pulse space-y-3 rounded-xl border border-slate-800 bg-slate-900 p-5"
              >
                <div className="h-3 w-20 rounded bg-slate-700" />
                <div className="h-4 w-full rounded bg-slate-700" />
                <div className="h-4 w-4/5 rounded bg-slate-700" />
                <div className="h-3 w-full rounded bg-slate-800" />
                <div className="h-3 w-2/3 rounded bg-slate-800" />
              </article>
            ))}
          </div>
          <p className="text-sm text-slate-500">Здесь появятся карточки новостей.</p>
        </section>

        {/* About / env note */}
        <section
          id="about"
          className="rounded-xl border border-indigo-500/30 bg-indigo-500/10 p-6"
        >
          <h2 className="text-lg font-semibold text-indigo-200">Что дальше</h2>
          <p className="mt-2 text-sm text-slate-300">
            Это базовый шаблон для проверки сборки и деплоя. Интеграции (Google Sheets,
            Telegram) и переменные окружения будут подключены позже в настройках проекта на
            Vercel. Список нужных переменных — в файле <code>.env.example</code>.
          </p>
        </section>
      </main>

      <footer className="border-t border-slate-800 py-6 text-center text-sm text-slate-500">
        © {new Date().getFullYear()} MCP News Hub
      </footer>
    </div>
  );
}
