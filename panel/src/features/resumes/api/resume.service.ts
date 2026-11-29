// Сервис резюме: сетевые вызовы без состояния и без Redux.
import type {
  BrowserProfileCloseResult,
  BrowserProfileCreateResult,
  BrowserProfileStatus,
  ResumeArchiveInput,
  ResumeCourse,
  ResumeCourseInput,
  ResumeCoursesReplaceInput,
  ResumeCreateInput,
  ResumeEducation,
  ResumeEducationInput,
  ResumeEducationsReplaceInput,
  ResumeExperience,
  ResumeExperienceInput,
  ResumeExperiencesReplaceInput,
  ResumeLanguage,
  ResumeLanguageInput,
  ResumeLanguagesReplaceInput,
  ResumeListItem,
  ResumeListQuery,
  ResumeMarkdownResult,
  ResumeProject,
  ResumeProjectInput,
  ResumeProjectsReplaceInput,
  ResumeSearchPhrase,
  ResumeSearchPhraseInput,
  ResumeSearchPhrasesReplaceInput,
  ResumeSkill,
  ResumeSkillInput,
  ResumeSkillsReplaceInput,
  ResumeSkillSuggestionsResult,
  ResumeStopWord,
  ResumeStopWordInput,
  ResumeStopWordsReplaceInput,
  ResumeUpdateInput,
} from '@shared';

import { API_URL } from '@/lib/config';

/** Достаёт сообщение об ошибке из ответа сервера `{ ok: false, error }`. */
async function readErrorMessage(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { error?: unknown };

    if (typeof body.error === 'string' && body.error.trim()) {
      return body.error;
    }
  } catch {
    // Тело не JSON — используем статус.
  }

  return `Запрос не выполнен: ${response.status} ${response.statusText}`.trim();
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, init);

  if (!response.ok) {
    throw new Error(await readErrorMessage(response));
  }

  return (await response.json()) as T;
}

export const resumeService = {
  /** Загружает список резюме с сервера. */
  getList(query?: ResumeListQuery): Promise<ResumeListItem[]> {
    const search = query?.withArchive ? '?with_archive=true' : '';

    return request<ResumeListItem[]>(`/resume${search}`);
  },

  /** Загружает детальное резюме по ID. */
  getById(id: number): Promise<ResumeListItem> {
    return request<ResumeListItem>(`/resume/${id}`);
  },

  /** Формирует на сервере файл markdown резюме и возвращает его содержимое. */
  getMarkdown(id: number): Promise<ResumeMarkdownResult> {
    return request<ResumeMarkdownResult>(`/resume/${id}/markdown`);
  },

  /** Возвращает статус браузерного профиля резюме. */
  getBrowserProfile(id: number): Promise<BrowserProfileStatus> {
    return request<BrowserProfileStatus>(`/resume/${id}/browser-profile`);
  },

  /** Создаёт профиль и открывает браузер для ручной авторизации. */
  createBrowserProfile(id: number): Promise<BrowserProfileCreateResult> {
    return request<BrowserProfileCreateResult>(`/resume/${id}/browser-profile`, {
      method: 'POST',
    });
  },

  /** Закрывает открытый браузер профиля (данные профиля сохраняются). */
  closeBrowserProfile(id: number): Promise<BrowserProfileCloseResult> {
    return request<BrowserProfileCloseResult>(`/resume/${id}/browser-profile/close`, {
      method: 'POST',
    });
  },

  /** Создаёт резюме и возвращает сохранённую запись. */
  create(input: ResumeCreateInput): Promise<ResumeListItem> {
    return request<ResumeListItem>('/resume', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
  },

  /** Клонирует резюме со всеми связанными записями и возвращает копию. */
  duplicate(id: number): Promise<ResumeListItem> {
    return request<ResumeListItem>(`/dublicate-resume/${id}`, {
      method: 'POST',
    });
  },

  /** Обновляет название резюме и возвращает сохранённую запись. */
  updateName(id: number, input: ResumeUpdateInput): Promise<ResumeListItem> {
    return request<ResumeListItem>(`/resume/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
  },

  /** Частично обновляет резюме: отправляются только изменённые поля. */
  update(id: number, input: ResumeUpdateInput): Promise<ResumeListItem> {
    return request<ResumeListItem>(`/resume/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
  },

  /** Отправляет резюме в архив или возвращает из него. */
  setArchive(id: number, input: ResumeArchiveInput): Promise<ResumeListItem> {
    return request<ResumeListItem>(`/resume/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
  },

  /** Загружает языки резюме. */
  getLanguages(id: number): Promise<ResumeLanguage[]> {
    return request<ResumeLanguage[]>(`/resume/${id}/languages`);
  },

  /** Добавляет язык к резюме. */
  addLanguage(id: number, input: ResumeLanguageInput): Promise<ResumeLanguage> {
    return request<ResumeLanguage>(`/resume/${id}/languages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
  },

  /** Удаляет один язык резюме. */
  deleteLanguage(id: number, languageId: number): Promise<{ ok: true }> {
    return request<{ ok: true }>(`/resume/${id}/languages/${languageId}`, {
      method: 'DELETE',
    });
  },

  /** Удаляет все языки резюме. */
  deleteAllLanguages(id: number): Promise<{ ok: true; removed: number }> {
    return request<{ ok: true; removed: number }>(`/resume/${id}/languages`, {
      method: 'DELETE',
    });
  },

  /** Заменяет список языков резюме целиком. */
  replaceLanguages(id: number, input: ResumeLanguagesReplaceInput): Promise<ResumeLanguage[]> {
    return request<ResumeLanguage[]>(`/resume/${id}/languages`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
  },

  /** Загружает образование резюме. */
  getEducations(id: number): Promise<ResumeEducation[]> {
    return request<ResumeEducation[]>(`/resume/${id}/educations`);
  },

  /** Добавляет запись об образовании. */
  addEducation(id: number, input: ResumeEducationInput): Promise<ResumeEducation> {
    return request<ResumeEducation>(`/resume/${id}/educations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
  },

  /** Удаляет одну запись об образовании. */
  deleteEducation(id: number, educationId: number): Promise<{ ok: true }> {
    return request<{ ok: true }>(`/resume/${id}/educations/${educationId}`, {
      method: 'DELETE',
    });
  },

  /** Удаляет всё образование резюме. */
  deleteAllEducations(id: number): Promise<{ ok: true; removed: number }> {
    return request<{ ok: true; removed: number }>(`/resume/${id}/educations`, {
      method: 'DELETE',
    });
  },

  /** Заменяет список образования резюме целиком. */
  replaceEducations(id: number, input: ResumeEducationsReplaceInput): Promise<ResumeEducation[]> {
    return request<ResumeEducation[]>(`/resume/${id}/educations`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
  },

  /** Загружает курсы резюме. */
  getCourses(id: number): Promise<ResumeCourse[]> {
    return request<ResumeCourse[]>(`/resume/${id}/courses`);
  },

  /** Добавляет курс к резюме. */
  addCourse(id: number, input: ResumeCourseInput): Promise<ResumeCourse> {
    return request<ResumeCourse>(`/resume/${id}/courses`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
  },

  /** Удаляет один курс. */
  deleteCourse(id: number, courseId: number): Promise<{ ok: true }> {
    return request<{ ok: true }>(`/resume/${id}/courses/${courseId}`, {
      method: 'DELETE',
    });
  },

  /** Удаляет все курсы резюме. */
  deleteAllCourses(id: number): Promise<{ ok: true; removed: number }> {
    return request<{ ok: true; removed: number }>(`/resume/${id}/courses`, {
      method: 'DELETE',
    });
  },

  /** Заменяет список курсов резюме целиком. */
  replaceCourses(id: number, input: ResumeCoursesReplaceInput): Promise<ResumeCourse[]> {
    return request<ResumeCourse[]>(`/resume/${id}/courses`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
  },

  /** Загружает проекты резюме. */
  getProjects(id: number): Promise<ResumeProject[]> {
    return request<ResumeProject[]>(`/resume/${id}/projects`);
  },

  /** Добавляет проект к резюме. */
  addProject(id: number, input: ResumeProjectInput): Promise<ResumeProject> {
    return request<ResumeProject>(`/resume/${id}/projects`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
  },

  /** Удаляет один проект. */
  deleteProject(id: number, projectId: number): Promise<{ ok: true }> {
    return request<{ ok: true }>(`/resume/${id}/projects/${projectId}`, {
      method: 'DELETE',
    });
  },

  /** Удаляет все проекты резюме. */
  deleteAllProjects(id: number): Promise<{ ok: true; removed: number }> {
    return request<{ ok: true; removed: number }>(`/resume/${id}/projects`, {
      method: 'DELETE',
    });
  },

  /** Заменяет список проектов резюме целиком. */
  replaceProjects(id: number, input: ResumeProjectsReplaceInput): Promise<ResumeProject[]> {
    return request<ResumeProject[]>(`/resume/${id}/projects`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
  },

  /** Загружает опыт работы резюме (отсортирован по позиции). */
  getExperiences(id: number): Promise<ResumeExperience[]> {
    return request<ResumeExperience[]>(`/resume/${id}/experiences`);
  },

  /** Добавляет запись об опыте работы. */
  addExperience(id: number, input: ResumeExperienceInput): Promise<ResumeExperience> {
    return request<ResumeExperience>(`/resume/${id}/experiences`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
  },

  /** Удаляет одну запись об опыте работы. */
  deleteExperience(id: number, experienceId: number): Promise<{ ok: true }> {
    return request<{ ok: true }>(`/resume/${id}/experiences/${experienceId}`, {
      method: 'DELETE',
    });
  },

  /** Удаляет весь опыт работы резюме. */
  deleteAllExperiences(id: number): Promise<{ ok: true; removed: number }> {
    return request<{ ok: true; removed: number }>(`/resume/${id}/experiences`, {
      method: 'DELETE',
    });
  },

  /** Заменяет список опыта работы резюме целиком. */
  replaceExperiences(
    id: number,
    input: ResumeExperiencesReplaceInput,
  ): Promise<ResumeExperience[]> {
    return request<ResumeExperience[]>(`/resume/${id}/experiences`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
  },

  /** Загружает навыки резюме. */
  getSkills(id: number): Promise<ResumeSkill[]> {
    return request<ResumeSkill[]>(`/resume/${id}/skills`);
  },

  /** Добавляет навык к резюме и сохраняет его. */
  addSkill(id: number, input: ResumeSkillInput): Promise<ResumeSkill> {
    return request<ResumeSkill>(`/resume/${id}/skills`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
  },

  /** Удаляет один навык резюме. */
  deleteSkill(id: number, skillId: number): Promise<{ ok: true }> {
    return request<{ ok: true }>(`/resume/${id}/skills/${skillId}`, {
      method: 'DELETE',
    });
  },

  /** Удаляет все навыки резюме. */
  deleteAllSkills(id: number): Promise<{ ok: true; removed: number }> {
    return request<{ ok: true; removed: number }>(`/resume/${id}/skills`, {
      method: 'DELETE',
    });
  },

  /** Заменяет список навыков резюме целиком. */
  replaceSkills(id: number, input: ResumeSkillsReplaceInput): Promise<ResumeSkill[]> {
    return request<ResumeSkill[]>(`/resume/${id}/skills`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
  },

  /** Просит ИИ определить навыки по данным резюме (ничего не сохраняет). */
  suggestSkills(id: number): Promise<ResumeSkillSuggestionsResult> {
    return request<ResumeSkillSuggestionsResult>(`/resume/${id}/skills/ai-suggest`, {
      method: 'POST',
    });
  },

  /** Загружает поисковые фразы резюме. */
  getSearchPhrases(id: number): Promise<ResumeSearchPhrase[]> {
    return request<ResumeSearchPhrase[]>(`/resume/${id}/search-phrases`);
  },

  /** Добавляет поисковую фразу к резюме. */
  addSearchPhrase(id: number, input: ResumeSearchPhraseInput): Promise<ResumeSearchPhrase> {
    return request<ResumeSearchPhrase>(`/resume/${id}/search-phrases`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
  },

  /** Удаляет одну поисковую фразу. */
  deleteSearchPhrase(id: number, phraseId: number): Promise<{ ok: true }> {
    return request<{ ok: true }>(`/resume/${id}/search-phrases/${phraseId}`, {
      method: 'DELETE',
    });
  },

  /** Заменяет список поисковых фраз резюме целиком. */
  replaceSearchPhrases(
    id: number,
    input: ResumeSearchPhrasesReplaceInput,
  ): Promise<ResumeSearchPhrase[]> {
    return request<ResumeSearchPhrase[]>(`/resume/${id}/search-phrases`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
  },

  /** Загружает стоп-слова резюме. */
  getStopWords(id: number): Promise<ResumeStopWord[]> {
    return request<ResumeStopWord[]>(`/resume/${id}/stop-words`);
  },

  /** Добавляет стоп-слово к резюме. */
  addStopWord(id: number, input: ResumeStopWordInput): Promise<ResumeStopWord> {
    return request<ResumeStopWord>(`/resume/${id}/stop-words`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
  },

  /** Удаляет одно стоп-слово. */
  deleteStopWord(id: number, wordId: number): Promise<{ ok: true }> {
    return request<{ ok: true }>(`/resume/${id}/stop-words/${wordId}`, {
      method: 'DELETE',
    });
  },

  /** Заменяет список стоп-слов резюме целиком. */
  replaceStopWords(id: number, input: ResumeStopWordsReplaceInput): Promise<ResumeStopWord[]> {
    return request<ResumeStopWord[]>(`/resume/${id}/stop-words`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
  },
};
