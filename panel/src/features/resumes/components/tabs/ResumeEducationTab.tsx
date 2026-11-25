import type { ResumeEducation, ResumeEducationInput, ResumeEducationLevel } from '@shared';
import { RESUME_EDUCATION_LEVELS } from '@shared';
import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { toast } from 'sonner';

import { useAppDispatch, useAppSelector } from '@/app/hooks';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/ui/select';

import {
  clearEducationsError,
  fetchResumeEducations,
  saveResumeEducations,
} from '../../store/resumeSlice';

const MIN_YEAR = 1900;
const MAX_YEAR = 2100;

/** Строка черновика: ключ нужен только для React, пустой уровень — не выбран. */
interface EducationDraftRow {
  key: string;
  name: string;
  specialty: string;
  level: ResumeEducationLevel | '';
  graduationYear: string;
}

function createKey(): string {
  return crypto.randomUUID();
}

function toDraft(items: ResumeEducation[]): EducationDraftRow[] {
  return items.map((item) => ({
    key: createKey(),
    name: item.name,
    specialty: item.specialty,
    level: item.level,
    graduationYear: item.graduationYear === null ? '' : String(item.graduationYear),
  }));
}

function levelLabel(level: ResumeEducationLevel | ''): string | null {
  if (!level) {
    return null;
  }

  return RESUME_EDUCATION_LEVELS.find((item) => item.code === level)?.label ?? null;
}

export function ResumeEducationTab() {
  const { id } = useParams<{ id: string }>();
  const dispatch = useAppDispatch();
  const {
    educations,
    educationsResumeId,
    educationsStatus,
    educationsError,
    isSavingEducations,
    saveEducationsError,
  } = useAppSelector((state) => state.resumes);

  const resumeId = Number(id);
  const isValidId = Number.isInteger(resumeId) && resumeId > 0;

  const [isEditing, setIsEditing] = useState(false);
  const [draftRows, setDraftRows] = useState<EducationDraftRow[]>([]);
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (isValidId) {
      void dispatch(fetchResumeEducations(resumeId));
    }
  }, [dispatch, isValidId, resumeId]);

  useEffect(() => {
    if (educationsResumeId === resumeId && !isEditing) {
      setDraftRows(toDraft(educations));
    }
  }, [educations, educationsResumeId, resumeId, isEditing]);

  function startEditing() {
    setDraftRows(toDraft(educations));
    setValidationError(null);
    dispatch(clearEducationsError());
    setIsEditing(true);
  }

  function cancelEditing() {
    setDraftRows(toDraft(educations));
    setValidationError(null);
    setIsEditing(false);
  }

  function addRow() {
    setDraftRows((prev) => [
      ...prev,
      { key: createKey(), name: '', specialty: '', level: '', graduationYear: '' },
    ]);
    setValidationError(null);
  }

  function removeRow(key: string) {
    setDraftRows((prev) => prev.filter((row) => row.key !== key));
    setValidationError(null);
  }

  function updateRow(key: string, patch: Partial<Omit<EducationDraftRow, 'key'>>) {
    setDraftRows((prev) => prev.map((row) => (row.key === key ? { ...row, ...patch } : row)));
    setValidationError(null);
  }

  /** Проверяет черновик и возвращает входные данные или текст ошибки. */
  function collectInput():
    | { ok: true; items: ResumeEducationInput[] }
    | { ok: false; error: string } {
    const items: ResumeEducationInput[] = [];

    for (const row of draftRows) {
      const name = row.name.trim();
      const specialty = row.specialty.trim();

      if (!name) {
        return { ok: false, error: 'Укажите название учебного заведения во всех строках' };
      }

      if (!specialty) {
        return { ok: false, error: `Укажите специальность для «${name}»` };
      }

      if (!row.level) {
        return { ok: false, error: `Выберите уровень образования для «${name}»` };
      }

      const yearText = row.graduationYear.trim();
      let graduationYear: number | null = null;

      if (yearText) {
        const year = Number(yearText);

        if (!Number.isInteger(year) || year < MIN_YEAR || year > MAX_YEAR) {
          return {
            ok: false,
            error: `Год окончания должен быть целым числом от ${MIN_YEAR} до ${MAX_YEAR}`,
          };
        }

        graduationYear = year;
      }

      items.push({ name, specialty, level: row.level, graduationYear });
    }

    return { ok: true, items };
  }

  async function handleSave() {
    if (!isValidId) {
      return;
    }

    const collected = collectInput();

    if (!collected.ok) {
      setValidationError(collected.error);
      return;
    }

    setValidationError(null);

    try {
      await dispatch(
        saveResumeEducations({ id: resumeId, input: { educations: collected.items } }),
      ).unwrap();
      toast.success('Образование сохранено');
      setIsEditing(false);
    } catch {
      // Текст ошибки уже в state.resumes.saveEducationsError.
    }
  }

  const isLoading =
    educationsStatus === 'loading' ||
    educationsStatus === 'idle' ||
    educationsResumeId !== resumeId;
  const formError = validationError ?? educationsError ?? saveEducationsError;

  if (educationsStatus === 'failed') {
    return (
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-destructive">
          {educationsError ?? 'Не удалось загрузить образование'}
        </p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void dispatch(fetchResumeEducations(resumeId))}
        >
          Повторить
        </Button>
      </div>
    );
  }

  if (isLoading) {
    return <p className="text-sm text-muted-foreground">Загрузка образования…</p>;
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium">Образование</p>
        {isEditing ? null : (
          <Button type="button" size="sm" variant="outline" onClick={startEditing}>
            Изменить
          </Button>
        )}
      </div>

      {isEditing ? (
        <div className="space-y-3">
          {draftRows.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Образование не добавлено. Нажмите «Добавить образование», чтобы заполнить список.
            </p>
          ) : (
            <ul className="space-y-3">
              {draftRows.map((row, index) => (
                <li key={row.key} className="rounded-lg border p-3">
                  <div className="space-y-3">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-2">
                        <label
                          className="text-xs text-muted-foreground"
                          htmlFor={`education-name-${row.key}`}
                        >
                          Название учебного заведения <span className="text-destructive">*</span>
                        </label>
                        <Input
                          id={`education-name-${row.key}`}
                          name={`educations[${index}].name`}
                          value={row.name}
                          placeholder="МГУ им. М. В. Ломоносова"
                          disabled={isSavingEducations}
                          onChange={(event) => updateRow(row.key, { name: event.target.value })}
                        />
                      </div>

                      <div className="space-y-2">
                        <label
                          className="text-xs text-muted-foreground"
                          htmlFor={`education-specialty-${row.key}`}
                        >
                          Специальность <span className="text-destructive">*</span>
                        </label>
                        <Input
                          id={`education-specialty-${row.key}`}
                          name={`educations[${index}].specialty`}
                          value={row.specialty}
                          placeholder="Прикладная математика"
                          disabled={isSavingEducations}
                          onChange={(event) =>
                            updateRow(row.key, { specialty: event.target.value })
                          }
                        />
                      </div>

                      <div className="space-y-2">
                        <label
                          className="text-xs text-muted-foreground"
                          htmlFor={`education-level-${row.key}`}
                        >
                          Уровень образования <span className="text-destructive">*</span>
                        </label>
                        <Select
                          value={row.level || undefined}
                          disabled={isSavingEducations}
                          onValueChange={(value) =>
                            updateRow(row.key, { level: value as ResumeEducationLevel })
                          }
                        >
                          <SelectTrigger id={`education-level-${row.key}`}>
                            <SelectValue placeholder="Выберите уровень" />
                          </SelectTrigger>
                          <SelectContent>
                            {RESUME_EDUCATION_LEVELS.map((level) => (
                              <SelectItem key={level.code} value={level.code}>
                                {level.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="space-y-2">
                        <label
                          className="text-xs text-muted-foreground"
                          htmlFor={`education-year-${row.key}`}
                        >
                          Год окончания
                        </label>
                        <Input
                          id={`education-year-${row.key}`}
                          name={`educations[${index}].graduationYear`}
                          type="number"
                          min={MIN_YEAR}
                          max={MAX_YEAR}
                          step={1}
                          value={row.graduationYear}
                          placeholder="2018"
                          disabled={isSavingEducations}
                          onChange={(event) =>
                            updateRow(row.key, { graduationYear: event.target.value })
                          }
                        />
                      </div>
                    </div>

                    <div className="flex justify-end">
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={isSavingEducations}
                        onClick={() => removeRow(row.key)}
                      >
                        Удалить
                      </Button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}

          {formError ? <p className="text-sm text-destructive">{formError}</p> : null}

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={isSavingEducations}
              onClick={addRow}
            >
              Добавить образование
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={isSavingEducations}
              onClick={() => void handleSave()}
            >
              {isSavingEducations ? 'Сохранение…' : 'Сохранить'}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={isSavingEducations}
              onClick={cancelEditing}
            >
              Отмена
            </Button>
          </div>
        </div>
      ) : (
        <>
          {educations.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Образование не добавлено. Нажмите «Изменить», чтобы заполнить список.
            </p>
          ) : (
            <dl className="space-y-3 text-sm">
              {educations.map((item) => (
                <div key={item.id} className="rounded-lg border p-3">
                  <dt className="font-medium">{item.name}</dt>
                  <dd className="text-muted-foreground">{item.specialty}</dd>
                  <dd className="text-xs text-muted-foreground">
                    {levelLabel(item.level) ?? item.level}
                    {item.graduationYear === null ? null : ` · ${item.graduationYear}`}
                  </dd>
                </div>
              ))}
            </dl>
          )}

          {formError ? <p className="text-sm text-destructive">{formError}</p> : null}
        </>
      )}
    </div>
  );
}
