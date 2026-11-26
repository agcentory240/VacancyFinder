import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useParams } from 'react-router-dom';
import { toast } from 'sonner';

import { useAppDispatch, useAppSelector } from '@/app/hooks';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';

import {
  clearArchiveError,
  clearProfileError,
  clearUpdateError,
  updateResumeArchive,
  updateResumeName,
  updateResumeProfile,
} from '../../store/resumeSlice';

export function ResumeMainTab() {
  const { id } = useParams<{ id: string }>();
  const dispatch = useAppDispatch();
  const {
    detail,
    isUpdating,
    updateError,
    isArchiving,
    archiveError,
    isSavingProfile,
    profileError,
  } = useAppSelector((state) => state.resumes);

  const resumeId = Number(id);
  const resume = detail && detail.id === resumeId ? detail : null;

  const [isEditing, setIsEditing] = useState(false);
  const [draftName, setDraftName] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);

  /** Редактирование должности и специализаций. */
  const [isSummaryEditing, setIsSummaryEditing] = useState(false);
  const [draftPosition, setDraftPosition] = useState('');
  const [draftSpecializations, setDraftSpecializations] = useState('');
  const [summaryValidationError, setSummaryValidationError] = useState<string | null>(null);
  /** Название, ожидающее подтверждения в диалоге. */
  const [pendingName, setPendingName] = useState<string | null>(null);
  /** Целевой статус архива, ожидающий подтверждения в диалоге. */
  const [pendingArchive, setPendingArchive] = useState<boolean | null>(null);

  const dialogRef = useRef<HTMLDialogElement>(null);
  const archiveDialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;

    if (!dialog) {
      return;
    }

    if (pendingName && !dialog.open) {
      dialog.showModal();
    } else if (!pendingName && dialog.open) {
      dialog.close();
    }
  }, [pendingName]);

  useEffect(() => {
    const dialog = archiveDialogRef.current;

    if (!dialog) {
      return;
    }

    if (pendingArchive !== null && !dialog.open) {
      dialog.showModal();
    } else if (pendingArchive === null && dialog.open) {
      dialog.close();
    }
  }, [pendingArchive]);

  function startEditing() {
    setDraftName(resume?.name ?? '');
    setValidationError(null);
    dispatch(clearUpdateError());
    setIsEditing(true);
  }

  function cancelEditing() {
    setIsEditing(false);
    setValidationError(null);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!resume) {
      return;
    }

    const nextName = draftName.trim();

    if (!nextName) {
      setValidationError('Укажите название резюме');
      return;
    }

    setValidationError(null);

    if (nextName === resume.name) {
      setIsEditing(false);
      return;
    }

    setPendingName(nextName);
  }

  async function handleConfirm() {
    if (!resume || !pendingName) {
      return;
    }

    try {
      await dispatch(
        updateResumeName({ id: resume.id, input: { name: pendingName } }),
      ).unwrap();
      toast.success('Название резюме обновлено');
      setPendingName(null);
      setIsEditing(false);
    } catch {
      // Текст ошибки уже в state.resumes.updateError.
      setPendingName(null);
    }
  }

  /** Приводит специализации к единому виду: через запятую с пробелом. */
  function normalizeSpecializations(value: string): string {
    return value
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean)
      .join(', ');
  }

  function startSummaryEditing() {
    setDraftPosition(resume?.position ?? '');
    setDraftSpecializations(resume?.specializations ?? '');
    setSummaryValidationError(null);
    dispatch(clearProfileError());
    setIsSummaryEditing(true);
  }

  function cancelSummaryEditing() {
    setIsSummaryEditing(false);
    setSummaryValidationError(null);
  }

  async function handleSummarySave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!resume) {
      return;
    }

    const position = draftPosition.trim();
    const specializations = normalizeSpecializations(draftSpecializations);

    if (!position) {
      setSummaryValidationError('Укажите должность');
      return;
    }

    if (!specializations) {
      setSummaryValidationError('Укажите специализации через запятую');
      return;
    }

    setSummaryValidationError(null);

    if (position === resume.position && specializations === resume.specializations) {
      setIsSummaryEditing(false);
      return;
    }

    try {
      await dispatch(
        updateResumeProfile({ id: resume.id, input: { position, specializations } }),
      ).unwrap();
      toast.success('Должность и специализации обновлены');
      setIsSummaryEditing(false);
    } catch {
      // Текст ошибки уже в state.resumes.profileError.
    }
  }

  async function handleArchiveConfirm() {
    if (!resume || pendingArchive === null) {
      return;
    }

    try {
      await dispatch(
        updateResumeArchive({ id: resume.id, input: { archive: pendingArchive } }),
      ).unwrap();
      toast.success(
        pendingArchive ? 'Резюме отправлено в архив' : 'Резюме возвращено из архива',
      );
      setPendingArchive(null);
    } catch {
      // Текст ошибки уже в state.resumes.archiveError.
      setPendingArchive(null);
    }
  }

  const nameError = validationError ?? updateError;

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <p className="text-sm font-medium">Название резюме</p>

        {isEditing ? (
          <form
            className="max-w-xl space-y-2"
            onSubmit={handleSubmit}
            noValidate
          >
            <Input
              id="resume-name"
              name="name"
              value={draftName}
              autoFocus
              autoComplete="off"
              placeholder="Например: Senior Frontend Developer"
              aria-invalid={Boolean(nameError)}
              aria-describedby={nameError ? 'resume-name-error' : undefined}
              disabled={isUpdating}
              onChange={(event) => {
                setDraftName(event.target.value);
                setValidationError(null);
              }}
            />
            {nameError ? (
              <p id="resume-name-error" className="text-sm text-destructive">
                {nameError}
              </p>
            ) : null}
            <div className="flex items-center gap-2">
              <Button type="submit" size="sm" disabled={isUpdating}>
                {isUpdating ? 'Сохранение…' : 'Сохранить'}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={isUpdating}
                onClick={cancelEditing}
              >
                Отмена
              </Button>
            </div>
          </form>
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-sm">{resume?.name ?? '—'}</span>
            <Button type="button" size="sm" variant="outline" onClick={startEditing}>
              Изменить
            </Button>
          </div>
        )}
      </div>

      <div className="space-y-2 border-t pt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-medium">Должность и специализации</p>
          {isSummaryEditing ? null : (
            <Button type="button" size="sm" variant="outline" onClick={startSummaryEditing}>
              Изменить
            </Button>
          )}
        </div>

        {isSummaryEditing ? (
          <form className="max-w-xl space-y-3" onSubmit={handleSummarySave} noValidate>
            <div className="space-y-2">
              <label className="text-sm font-medium" htmlFor="resume-position">
                Должность <span className="text-destructive">*</span>
              </label>
              <Input
                id="resume-position"
                name="position"
                value={draftPosition}
                required
                autoComplete="organization-title"
                placeholder="Например: Senior Frontend Developer"
                disabled={isSavingProfile}
                onChange={(event) => {
                  setDraftPosition(event.target.value);
                  setSummaryValidationError(null);
                }}
              />
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium" htmlFor="resume-specializations">
                Специализации <span className="text-destructive">*</span>
              </label>
              <Input
                id="resume-specializations"
                name="specializations"
                value={draftSpecializations}
                required
                autoComplete="off"
                placeholder="Например: Frontend, TypeScript, React"
                disabled={isSavingProfile}
                onChange={(event) => {
                  setDraftSpecializations(event.target.value);
                  setSummaryValidationError(null);
                }}
              />
              <p className="text-xs text-muted-foreground">Перечисляйте через запятую.</p>
            </div>

            {summaryValidationError ?? profileError ? (
              <p className="text-sm text-destructive">
                {summaryValidationError ?? profileError}
              </p>
            ) : null}

            <div className="flex items-center gap-2">
              <Button type="submit" size="sm" disabled={isSavingProfile}>
                {isSavingProfile ? 'Сохранение…' : 'Сохранить'}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={isSavingProfile}
                onClick={cancelSummaryEditing}
              >
                Отмена
              </Button>
            </div>
          </form>
        ) : (
          <dl className="space-y-2 text-sm">
            <div>
              <dt className="text-xs text-muted-foreground">Должность</dt>
              <dd>{resume?.position || '—'}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Специализации</dt>
              <dd>{resume?.specializations || '—'}</dd>
            </div>
          </dl>
        )}
      </div>

      <div className="space-y-2 border-t pt-4">
        <p className="text-sm font-medium">Архив</p>
        <p className="text-xs text-muted-foreground">
          {resume?.archive ? 'Резюме находится в архиве.' : 'Резюме активно.'}
        </p>
        <Button
          type="button"
          size="sm"
          variant={resume?.archive ? 'outline' : 'destructive'}
          disabled={isArchiving || !resume}
          onClick={() => {
            dispatch(clearArchiveError());
            setPendingArchive(!(resume?.archive ?? false));
          }}
        >
          {isArchiving
            ? 'Сохранение…'
            : resume?.archive
              ? 'Вернуть из архива'
              : 'Отправить в архив'}
        </Button>
        {archiveError ? <p className="text-sm text-destructive">{archiveError}</p> : null}
      </div>

      <dialog
        ref={dialogRef}
        aria-labelledby="resume-rename-title"
        className="m-auto w-full max-w-md rounded-xl border bg-card p-4 text-card-foreground shadow-lg backdrop:bg-black/50"
        onCancel={() => setPendingName(null)}
        onClose={() => setPendingName(null)}
      >
        <div className="space-y-3">
          <h2 id="resume-rename-title" className="text-base font-semibold">
            Изменить название резюме?
          </h2>
          <div className="space-y-1 text-sm text-muted-foreground">
            <p>
              Было: <span className="text-foreground">{resume?.name}</span>
            </p>
            <p>
              Станет: <span className="text-foreground">{pendingName}</span>
            </p>
          </div>
          <div className="flex items-center justify-end gap-2">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setPendingName(null)}
            >
              Отмена
            </Button>
            <Button type="button" size="sm" onClick={() => void handleConfirm()}>
              Подтвердить
            </Button>
          </div>
        </div>
      </dialog>

      <dialog
        ref={archiveDialogRef}
        aria-labelledby="resume-archive-title"
        className="m-auto w-full max-w-md rounded-xl border bg-card p-4 text-card-foreground shadow-lg backdrop:bg-black/50"
        onCancel={() => setPendingArchive(null)}
        onClose={() => setPendingArchive(null)}
      >
        <div className="space-y-3">
          <h2 id="resume-archive-title" className="text-base font-semibold">
            {pendingArchive ? 'Отправить резюме в архив?' : 'Вернуть резюме из архива?'}
          </h2>
          <p className="text-sm text-muted-foreground">{resume?.name}</p>
          <div className="flex items-center justify-end gap-2">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setPendingArchive(null)}
            >
              Отмена
            </Button>
            <Button
              type="button"
              size="sm"
              variant={pendingArchive ? 'destructive' : 'default'}
              onClick={() => void handleArchiveConfirm()}
            >
              Подтвердить
            </Button>
          </div>
        </div>
      </dialog>
    </div>
  );
}
