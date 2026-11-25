import { useNavigate, useParams } from 'react-router-dom';

import { Button } from '@/shared/ui/button';

export function ResumeDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  return (
    <section className="space-y-6 p-6">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">Редактирование резюме</h1>
        <p className="text-sm text-muted-foreground">ID: {id}</p>
      </div>
      <Button variant="ghost" onClick={() => navigate('/resume/list')}>
        Назад к списку
      </Button>
      <div className="rounded-xl border bg-card p-4 shadow-xs">
        <p className="text-sm font-medium">Форма редактирования в разработке</p>
        <p className="mt-1 text-xs text-muted-foreground">
          Здесь будут поля резюме: название, грейд, навыки и ожидания.
        </p>
      </div>


    </section>
  );
}
