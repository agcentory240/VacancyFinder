import { useState, type FormEvent } from 'react';
import { useParams } from 'react-router-dom';
import { toast } from 'sonner';

import { useAppDispatch, useAppSelector } from '@/app/hooks';
import { Button } from '@/shared/ui/button';
import { Textarea } from '@/shared/ui/textarea';

import { clearProfileError, updateResumeProfile } from '../../store/resumeSlice';

export function ResumeAboutTab() {
  const { id } = useParams<{ id: string }>();
  const dispatch = useAppDispatch();
  const { detail, isSavingProfile, profileError } = useAppSelector((state) => state.resumes);

  const resumeId = Number(id);
  const resume = detail && detail.id === resumeId ? detail : null;

  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);

  function startEditing() {
    setDraft(resume?.about ?? '');
    setValidationError(null);
    dispatch(clearProfileError());
    setIsEditing(true);
  }

  function cancelEditing() {
    setIsEditing(false);
    setValidationError(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!resume) {
      return;
    }

    const about = draft.trim();

    if (!about) {
      setValidationError('Заполните блок «Обо мне»');
      return;
    }

    setValidationError(null);

    if (about === resume.about) {
      setIsEditing(false);
      return;
    }

    try {
      await dispatch(updateResumeProfile({ id: resume.id, input: { about } })).unwrap();
      toast.success('Блок «Обо мне» обновлён');
      setIsEditing(false);
    } catch {
      // Текст ошибки уже в state.resumes.profileError.
    }
  }

  const formError = validationError ?? profileError;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium">Обо мне</p>
        {isEditing ? null : (
          <Button type="button" size="sm" variant="outline" onClick={startEditing}>
            Изменить
          </Button>
        )}
      </div>

      {isEditing ? (
        <form className="space-y-3" onSubmit={(event) => void handleSubmit(event)} noValidate>
          <div className="space-y-2">
            <label className="text-sm font-medium" htmlFor="resume-about">
              Текст блока <span className="text-destructive">*</span>
            </label>
            <Textarea
              id="resume-about"
              name="about"
              value={draft}
              required
              rows={10}
              className="min-h-48"
              placeholder="Расскажите о себе: опыт, ключевые компетенции, цели."
              disabled={isSavingProfile}
              onChange={(event) => {
                setDraft(event.target.value);
                setValidationError(null);
              }}
            />
          </div>

          {formError ? <p className="text-sm text-destructive">{formError}</p> : null}

          <div className="flex items-center gap-2">
            <Button type="submit" size="sm" disabled={isSavingProfile}>
              {isSavingProfile ? 'Сохранение…' : 'Сохранить'}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={isSavingProfile}
              onClick={cancelEditing}
            >
              Отмена
            </Button>
          </div>
        </form>
      ) : (
        <p className="text-sm whitespace-pre-wrap">{resume?.about || '—'}</p>
      )}
    </div>
  );
}
