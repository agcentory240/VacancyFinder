import type { ResumeSkill } from '@shared';
import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { toast } from 'sonner';

import { useAppDispatch, useAppSelector } from '@/app/hooks';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';

import {
  addResumeSkill,
  clearSkillsError,
  deleteResumeSkill,
  fetchResumeSkills,
} from '../../store/resumeSlice';

const MAX_NAME_LENGTH = 100;

/** Навыки резюме: чипсы с удалением и поле добавления с сохранением на сервере. */
export function ResumeSkillsTab() {
  const { id } = useParams<{ id: string }>();
  const dispatch = useAppDispatch();
  const {
    skills,
    skillsResumeId,
    skillsStatus,
    skillsError,
    isSavingSkill,
    saveSkillError,
    deletingSkillId,
  } = useAppSelector((state) => state.resumes);

  const resumeId = Number(id);
  const isValidId = Number.isInteger(resumeId) && resumeId > 0;

  const [name, setName] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (isValidId) {
      void dispatch(fetchResumeSkills(resumeId));
    }
  }, [dispatch, isValidId, resumeId]);

  async function handleAdd(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!isValidId) {
      return;
    }

    const trimmed = name.trim();

    if (!trimmed) {
      setValidationError('Введите название навыка');
      return;
    }

    if (trimmed.length > MAX_NAME_LENGTH) {
      setValidationError(`Название навыка не длиннее ${MAX_NAME_LENGTH} символов`);
      return;
    }

    const normalized = trimmed.toLowerCase();

    if (skills.some((skill) => skill.name.toLowerCase() === normalized)) {
      setValidationError(`Навык «${trimmed}» уже добавлен`);
      return;
    }

    setValidationError(null);
    dispatch(clearSkillsError());

    try {
      await dispatch(addResumeSkill({ resumeId, input: { name: trimmed } })).unwrap();
      setName('');
      toast.success('Навык добавлен');
    } catch {
      // Текст ошибки уже в state.resumes.saveSkillError.
    }
  }

  async function handleRemove(skill: ResumeSkill) {
    if (!isValidId) {
      return;
    }

    setValidationError(null);
    dispatch(clearSkillsError());

    try {
      await dispatch(deleteResumeSkill({ resumeId, skillId: skill.id })).unwrap();
      toast.success(`Навык «${skill.name}» удалён`);
    } catch {
      // Текст ошибки уже в state.resumes.saveSkillError.
    }
  }

  const isLoading =
    skillsStatus === 'loading' || skillsStatus === 'idle' || skillsResumeId !== resumeId;
  const formError = validationError ?? skillsError ?? saveSkillError;

  if (skillsStatus === 'failed') {
    return (
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-destructive">{skillsError ?? 'Не удалось загрузить навыки'}</p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void dispatch(fetchResumeSkills(resumeId))}
        >
          Повторить
        </Button>
      </div>
    );
  }

  if (isLoading) {
    return <p className="text-sm text-muted-foreground">Загрузка навыков…</p>;
  }

  return (
    <div className="space-y-3">
      <p className="text-sm font-medium">Навыки</p>

      {skills.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Навыки не добавлены. Введите название и нажмите «Добавить».
        </p>
      ) : (
        <ul className="flex flex-wrap gap-2">
          {skills.map((skill) => (
            <li key={skill.id}>
              <span className="inline-flex items-center gap-1 rounded-full border bg-muted px-3 py-1 text-sm">
                {skill.name}
                <button
                  type="button"
                  aria-label={`Удалить навык «${skill.name}»`}
                  title="Удалить навык"
                  className="inline-flex h-4 w-4 items-center justify-center rounded-full text-muted-foreground transition-colors hover:text-destructive disabled:opacity-50"
                  disabled={isSavingSkill}
                  onClick={() => void handleRemove(skill)}
                >
                  {deletingSkillId === skill.id ? '…' : '×'}
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}

      <form className="flex flex-wrap items-center gap-2" onSubmit={(event) => void handleAdd(event)}>
        <Input
          name="skillName"
          value={name}
          placeholder="Например, TypeScript"
          className="max-w-xs"
          disabled={isSavingSkill}
          onChange={(event) => {
            setName(event.target.value);
            setValidationError(null);
          }}
        />
        <Button type="submit" size="sm" disabled={isSavingSkill}>
          {isSavingSkill && deletingSkillId === null ? 'Сохранение…' : 'Добавить'}
        </Button>
      </form>

      {formError ? <p className="text-sm text-destructive">{formError}</p> : null}
    </div>
  );
}
