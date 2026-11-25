import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';

import { useAppDispatch, useAppSelector } from '@/app/hooks';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';

import { createResume } from '../store/resumeSlice';

export function ResumeNew() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const { isCreating, createError } = useAppSelector((state) => state.resumes);

  const [name, setName] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const trimmedName = name.trim();

    if (!trimmedName) {
      setValidationError('Укажите название резюме');
      return;
    }

    setValidationError(null);

    try {
      await dispatch(createResume({ name: trimmedName })).unwrap();
      toast.success('Резюме сохранено');
      navigate('/resume/list');
    } catch {
      // Текст ошибки уже лежит в сторе: state.resumes.createError.
    }
  }

  const nameError = validationError ?? createError;

  return (
    <section className="space-y-6 p-6">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">Новое резюме</h1>
        <p className="text-sm text-muted-foreground">
          Укажите название резюме. Грейд, навыки и ожидания добавим позже.
        </p>
      </div>

      <form
        className="max-w-xl space-y-4 rounded-xl border bg-card p-4 shadow-xs"
        onSubmit={(event) => void handleSubmit(event)}
        noValidate
      >
        <div className="space-y-2">
          <label className="text-sm font-medium" htmlFor="resume-name">
            Название резюме <span className="text-destructive">*</span>
          </label>
          <Input
            id="resume-name"
            name="name"
            value={name}
            required
            autoComplete="off"
            placeholder="Например: Senior Frontend Developer"
            aria-invalid={Boolean(nameError)}
            aria-describedby={nameError ? 'resume-name-error' : undefined}
            onChange={(event) => {
              setName(event.target.value);
              setValidationError(null);
            }}
          />
          {nameError ? (
            <p id="resume-name-error" className="text-sm text-destructive">
              {nameError}
            </p>
          ) : (
            <p className="text-xs text-muted-foreground">
              Название видно только вам и используется в списке резюме.
            </p>
          )}
        </div>

        <div className="flex items-center gap-3">
          <Button type="submit" disabled={isCreating}>
            {isCreating ? 'Сохранение…' : 'Сохранить'}
          </Button>
          <Button
            type="button"
            variant="ghost"
            disabled={isCreating}
            onClick={() => navigate('/resume/list')}
          >
            Отмена
          </Button>
        </div>
      </form>
    </section>
  );
}
