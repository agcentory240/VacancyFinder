const placeholders = [
  { title: 'Вакансий собрано', hint: 'Заглушка' },
  { title: 'В шорт-листе', hint: 'Заглушка' },
  { title: 'Прогонов за неделю', hint: 'Заглушка' },
];

export function Dashboard() {
  return (
    <section className="space-y-6 p-6">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">Дашборд</h1>
        <p className="text-sm text-muted-foreground">
          Заглушка. Здесь появятся метрики прогонов и отобранные вакансии.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {placeholders.map((item) => (
          <div key={item.title} className="rounded-xl border bg-card p-4 shadow-xs">
            <p className="text-sm text-muted-foreground">{item.title}</p>
            <p className="mt-2 text-2xl font-semibold">—</p>
            <p className="mt-1 text-xs text-muted-foreground">{item.hint}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
