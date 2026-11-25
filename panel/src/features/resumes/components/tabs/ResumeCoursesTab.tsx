import type { ResumeCourse, ResumeCourseInput } from '@shared';
import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { toast } from 'sonner';

import { useAppDispatch, useAppSelector } from '@/app/hooks';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';

import {
  clearCoursesError,
  fetchResumeCourses,
  saveResumeCourses,
} from '../../store/resumeSlice';

const MIN_YEAR = 1900;
const MAX_YEAR = 2100;

/** Строка черновика: ключ нужен только для React. */
interface CourseDraftRow {
  key: string;
  name: string;
  organization: string;
  specialty: string;
  graduationYear: string;
}

function createKey(): string {
  return crypto.randomUUID();
}

function toDraft(items: ResumeCourse[]): CourseDraftRow[] {
  return items.map((item) => ({
    key: createKey(),
    name: item.name,
    organization: item.organization ?? '',
    specialty: item.specialty ?? '',
    graduationYear: item.graduationYear === null ? '' : String(item.graduationYear),
  }));
}

/** Обрезает значение и превращает пустую строку в null. */
function optionalText(value: string): string | null {
  const trimmed = value.trim();

  return trimmed ? trimmed : null;
}

export function ResumeCoursesTab() {
  const { id } = useParams<{ id: string }>();
  const dispatch = useAppDispatch();
  const {
    courses,
    coursesResumeId,
    coursesStatus,
    coursesError,
    isSavingCourses,
    saveCoursesError,
  } = useAppSelector((state) => state.resumes);

  const resumeId = Number(id);
  const isValidId = Number.isInteger(resumeId) && resumeId > 0;

  const [isEditing, setIsEditing] = useState(false);
  const [draftRows, setDraftRows] = useState<CourseDraftRow[]>([]);
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (isValidId) {
      void dispatch(fetchResumeCourses(resumeId));
    }
  }, [dispatch, isValidId, resumeId]);

  useEffect(() => {
    if (coursesResumeId === resumeId && !isEditing) {
      setDraftRows(toDraft(courses));
    }
  }, [courses, coursesResumeId, resumeId, isEditing]);

  function startEditing() {
    setDraftRows(toDraft(courses));
    setValidationError(null);
    dispatch(clearCoursesError());
    setIsEditing(true);
  }

  function cancelEditing() {
    setDraftRows(toDraft(courses));
    setValidationError(null);
    setIsEditing(false);
  }

  function addRow() {
    setDraftRows((prev) => [
      ...prev,
      { key: createKey(), name: '', organization: '', specialty: '', graduationYear: '' },
    ]);
    setValidationError(null);
  }

  function removeRow(key: string) {
    setDraftRows((prev) => prev.filter((row) => row.key !== key));
    setValidationError(null);
  }

  function updateRow(key: string, patch: Partial<Omit<CourseDraftRow, 'key'>>) {
    setDraftRows((prev) => prev.map((row) => (row.key === key ? { ...row, ...patch } : row)));
    setValidationError(null);
  }

  /** Проверяет черновик и возвращает входные данные или текст ошибки. */
  function collectInput(): { ok: true; items: ResumeCourseInput[] } | { ok: false; error: string } {
    const items: ResumeCourseInput[] = [];

    for (const row of draftRows) {
      const name = row.name.trim();

      if (!name) {
        return { ok: false, error: 'Укажите название курса во всех строках' };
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

      items.push({
        name,
        organization: optionalText(row.organization),
        specialty: optionalText(row.specialty),
        graduationYear,
      });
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
        saveResumeCourses({ id: resumeId, input: { courses: collected.items } }),
      ).unwrap();
      toast.success('Курсы сохранены');
      setIsEditing(false);
    } catch {
      // Текст ошибки уже в state.resumes.saveCoursesError.
    }
  }

  const isLoading =
    coursesStatus === 'loading' || coursesStatus === 'idle' || coursesResumeId !== resumeId;
  const formError = validationError ?? coursesError ?? saveCoursesError;

  if (coursesStatus === 'failed') {
    return (
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-destructive">{coursesError ?? 'Не удалось загрузить курсы'}</p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void dispatch(fetchResumeCourses(resumeId))}
        >
          Повторить
        </Button>
      </div>
    );
  }

  if (isLoading) {
    return <p className="text-sm text-muted-foreground">Загрузка курсов…</p>;
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium">Повышение квалификации и курсы</p>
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
              Курсы не добавлены. Нажмите «Добавить курс», чтобы заполнить список.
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
                          htmlFor={`course-name-${row.key}`}
                        >
                          Название <span className="text-destructive">*</span>
                        </label>
                        <Input
                          id={`course-name-${row.key}`}
                          name={`courses[${index}].name`}
                          value={row.name}
                          placeholder="Продвинутый TypeScript"
                          disabled={isSavingCourses}
                          onChange={(event) => updateRow(row.key, { name: event.target.value })}
                        />
                      </div>

                      <div className="space-y-2">
                        <label
                          className="text-xs text-muted-foreground"
                          htmlFor={`course-organization-${row.key}`}
                        >
                          Проводившая организация
                        </label>
                        <Input
                          id={`course-organization-${row.key}`}
                          name={`courses[${index}].organization`}
                          value={row.organization}
                          placeholder="Otus"
                          disabled={isSavingCourses}
                          onChange={(event) =>
                            updateRow(row.key, { organization: event.target.value })
                          }
                        />
                      </div>

                      <div className="space-y-2">
                        <label
                          className="text-xs text-muted-foreground"
                          htmlFor={`course-specialty-${row.key}`}
                        >
                          Специализация
                        </label>
                        <Input
                          id={`course-specialty-${row.key}`}
                          name={`courses[${index}].specialty`}
                          value={row.specialty}
                          placeholder="Frontend"
                          disabled={isSavingCourses}
                          onChange={(event) =>
                            updateRow(row.key, { specialty: event.target.value })
                          }
                        />
                      </div>

                      <div className="space-y-2">
                        <label
                          className="text-xs text-muted-foreground"
                          htmlFor={`course-year-${row.key}`}
                        >
                          Год окончания
                        </label>
                        <Input
                          id={`course-year-${row.key}`}
                          name={`courses[${index}].graduationYear`}
                          type="number"
                          min={MIN_YEAR}
                          max={MAX_YEAR}
                          step={1}
                          value={row.graduationYear}
                          placeholder="2024"
                          disabled={isSavingCourses}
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
                        disabled={isSavingCourses}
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
              disabled={isSavingCourses}
              onClick={addRow}
            >
              Добавить курс
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={isSavingCourses}
              onClick={() => void handleSave()}
            >
              {isSavingCourses ? 'Сохранение…' : 'Сохранить'}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={isSavingCourses}
              onClick={cancelEditing}
            >
              Отмена
            </Button>
          </div>
        </div>
      ) : (
        <>
          {courses.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Курсы не добавлены. Нажмите «Изменить», чтобы заполнить список.
            </p>
          ) : (
            <dl className="space-y-3 text-sm">
              {courses.map((item) => {
                const details = [item.organization, item.specialty].filter(
                  (value): value is string => Boolean(value),
                );

                return (
                  <div key={item.id} className="rounded-lg border p-3">
                    <dt className="font-medium">{item.name}</dt>
                    {details.length ? (
                      <dd className="text-muted-foreground">{details.join(' · ')}</dd>
                    ) : null}
                    {item.graduationYear === null ? null : (
                      <dd className="text-xs text-muted-foreground">{item.graduationYear}</dd>
                    )}
                  </div>
                );
              })}
            </dl>
          )}

          {formError ? <p className="text-sm text-destructive">{formError}</p> : null}
        </>
      )}
    </div>
  );
}
