const placeholders = [
  { title: 'Резюме не добавлены', hint: 'Заглушка списка резюме' },
];

export function ResumeList() {
  return (
    <section className="space-y-6 p-6">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">Мои резюме</h1>
        <p className="text-sm text-muted-foreground">
          Заглушка. Здесь появится список резюме с профилями и статусами отбора.
        </p>
      </div>

      <div className="space-y-3">
        {placeholders.map((item) => (
          <div key={item.title} className="rounded-xl border bg-card p-4 shadow-xs">
            <p className="text-sm font-medium">{item.title}</p>
            <p className="mt-1 text-xs text-muted-foreground">{item.hint}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
