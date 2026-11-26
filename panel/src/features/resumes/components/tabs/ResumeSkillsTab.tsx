import type { ResumeSkill, ResumeSkillInput } from '@shared';
import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { toast } from 'sonner';

import { useAppDispatch, useAppSelector } from '@/app/hooks';
import { Button } from '@/shared/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui/dialog';
import { Input } from '@/shared/ui/input';

import {
  addResumeSkill,
  clearSkillSuggestions,
  clearSkillsError,
  deleteResumeSkill,
  fetchResumeSkills,
  saveResumeSkills,
  suggestResumeSkills,
} from '../../store/resumeSlice';

const MAX_NAME_LENGTH = 100;

/** Навыки резюме: чипсы с удалением, поле добавления и определение навыков из резюме через ИИ. */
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
    skillSuggestions,
    isSuggestingSkills,
    suggestSkillsError,
  } = useAppSelector((state) => state.resumes);

  const resumeId = Number(id);
  const isValidId = Number.isInteger(resumeId) && resumeId > 0;

  const [name, setName] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [isSuggestOpen, setSuggestOpen] = useState(false);
  const [selectedNames, setSelectedNames] = useState<string[]>([]);

  const existingNames = new Set(skills.map((skill) => skill.name.toLowerCase()));
  const newSuggestions = skillSuggestions.filter(
    (item) => !existingNames.has(item.name.toLowerCase()),
  );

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

  async function handleSuggest() {
    if (!isValidId || isSuggestingSkills) {
      return;
    }

    setValidationError(null);
    dispatch(clearSkillsError());
    dispatch(clearSkillSuggestions());

    try {
      const result = await dispatch(suggestResumeSkills(resumeId)).unwrap();
      const fresh = result.items.filter(
        (item) => !skills.some((skill) => skill.name.toLowerCase() === item.name.toLowerCase()),
      );

      if (fresh.length === 0) {
        toast.info('ИИ не нашёл новых навыков');
        return;
      }

      setSelectedNames(fresh.map((item) => item.name));
      setSuggestOpen(true);
    } catch {
      // Ошибка в state.resumes.suggestSkillsError.
    }
  }

  function toggleSuggestion(itemName: string) {
    setSelectedNames((prev) =>
      prev.includes(itemName) ? prev.filter((value) => value !== itemName) : [...prev, itemName],
    );
  }

  async function handleSaveSuggestions() {
    if (!isValidId || selectedNames.length === 0) {
      return;
    }

    const merged: ResumeSkillInput[] = [];
    const seen = new Set<string>();

    for (const skill of [
      ...skills.map((item) => ({ name: item.name })),
      ...selectedNames.map((item) => ({ name: item })),
    ]) {
      const key = skill.name.toLowerCase();

      if (seen.has(key)) {
        continue;
      }

      seen.add(key);
      merged.push(skill);
    }

    dispatch(clearSkillsError());

    try {
      await dispatch(saveResumeSkills({ id: resumeId, input: { skills: merged } })).unwrap();
      toast.success(`Добавлено навыков: ${selectedNames.length}`);
      setSuggestOpen(false);
      setSelectedNames([]);
      dispatch(clearSkillSuggestions());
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
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium">Навыки</p>
        <Button
          type="button"
          size="sm"
          className="bg-blue-600 text-white hover:bg-blue-700"
          disabled={isSuggestingSkills}
          onClick={() => void handleSuggest()}
        >
          {isSuggestingSkills ? 'Определяем навыки…' : 'Определить навыки из резюме'}
        </Button>
      </div>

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
      {suggestSkillsError ? <p className="text-sm text-destructive">{suggestSkillsError}</p> : null}

      <Dialog
        open={isSuggestOpen}
        onOpenChange={(open) => {
          setSuggestOpen(open);

          if (!open) {
            setSelectedNames([]);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Навыки из резюме</DialogTitle>
            <DialogDescription>
              ИИ проанализировал резюме. Отметьте навыки, которые нужно добавить.
            </DialogDescription>
          </DialogHeader>

          {newSuggestions.length === 0 ? (
            <p className="text-sm text-muted-foreground">Новых навыков не найдено.</p>
          ) : (
            <ul className="grid max-h-80 grid-cols-1 gap-2 overflow-y-auto sm:grid-cols-2">
              {newSuggestions.map((item) => (
                <li key={item.name}>
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      className="size-4"
                      checked={selectedNames.includes(item.name)}
                      onChange={() => toggleSuggestion(item.name)}
                    />
                    <span>{item.name}</span>
                  </label>
                </li>
              ))}
            </ul>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setSuggestOpen(false)}>
              Отмена
            </Button>
            <Button
              type="button"
              disabled={selectedNames.length === 0 || isSavingSkill}
              onClick={() => void handleSaveSuggestions()}
            >
              {isSavingSkill ? 'Сохранение…' : `Сохранить (${selectedNames.length})`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
