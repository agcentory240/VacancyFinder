export function ResumeNew() {
  return (
    <section className="space-y-6 p-6">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">Новое резюме</h1>
        <p className="text-sm text-muted-foreground">
          Заглушка. Здесь появится форма создания резюме: название, грейд, навыки и ожидания.
        </p>
      </div>

      <div className="max-w-xl space-y-4 rounded-xl border bg-card p-4 shadow-xs">
        <div className="space-y-2">
          <p className="text-sm font-medium">Название</p>
          <div className="h-9 rounded-md border bg-muted/40" />
        </div>
        <div className="space-y-2">
          <p className="text-sm font-medium">Навыки</p>
          <div className="h-24 rounded-md border bg-muted/40" />
        </div>
      </div>
    </section>
  );
}
