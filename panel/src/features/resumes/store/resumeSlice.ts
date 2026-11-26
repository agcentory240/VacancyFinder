import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import type {
  ResumeArchiveInput,
  ResumeCourse,
  ResumeCoursesReplaceInput,
  ResumeCreateInput,
  ResumeEducation,
  ResumeEducationsReplaceInput,
  ResumeExperience,
  ResumeExperiencesReplaceInput,
  ResumeLanguage,
  ResumeLanguagesReplaceInput,
  ResumeListItem,
  ResumeListQuery,
  ResumeProject,
  ResumeProjectsReplaceInput,
  ResumeSkill,
  ResumeSkillInput,
  ResumeSkillsReplaceInput,
  ResumeUpdateInput,
} from '@shared';

import { localStorageService, storageKeys } from '@/shared/lib/local-storage';

import { resumeService } from '../api/resume.service';

export type ResumeListStatus = 'idle' | 'loading' | 'succeeded' | 'failed';

export interface ResumeState {
  items: ResumeListItem[];
  status: ResumeListStatus;
  error: string | null;
  isCreating: boolean;
  createError: string | null;
  /** Идёт клонирование резюме. */
  isDuplicating: boolean;
  duplicateError: string | null;
  /** Показывать архивные резюме. Состояние сохраняется в localStorage. */
  showArchive: boolean;
  /** Детальное резюме текущей страницы. */
  detail: ResumeListItem | null;
  detailStatus: ResumeListStatus;
  detailError: string | null;
  /** Идёт сохранение изменений резюме. */
  isUpdating: boolean;
  updateError: string | null;
  /** Идёт сохранение персональных данных резюме. */
  isSavingProfile: boolean;
  profileError: string | null;
  /** Идёт смена статуса архива. */
  isArchiving: boolean;
  archiveError: string | null;
  /** Языки текущего резюме. */
  languages: ResumeLanguage[];
  /** ID резюме, к которому относятся загруженные языки. */
  languagesResumeId: number | null;
  languagesStatus: ResumeListStatus;
  languagesError: string | null;
  /** Идёт сохранение списка языков. */
  isSavingLanguages: boolean;
  saveLanguagesError: string | null;
  /** Образование текущего резюме. */
  educations: ResumeEducation[];
  /** ID резюме, к которому относится загруженное образование. */
  educationsResumeId: number | null;
  educationsStatus: ResumeListStatus;
  educationsError: string | null;
  /** Идёт сохранение списка образования. */
  isSavingEducations: boolean;
  saveEducationsError: string | null;
  /** Курсы и повышение квалификации текущего резюме. */
  courses: ResumeCourse[];
  /** ID резюме, к которому относятся загруженные курсы. */
  coursesResumeId: number | null;
  coursesStatus: ResumeListStatus;
  coursesError: string | null;
  /** Идёт сохранение списка курсов. */
  isSavingCourses: boolean;
  saveCoursesError: string | null;
  /** Опыт работы текущего резюме. */
  experiences: ResumeExperience[];
  /** ID резюме, к которому относится загруженный опыт работы. */
  experiencesResumeId: number | null;
  experiencesStatus: ResumeListStatus;
  experiencesError: string | null;
  /** Идёт сохранение списка опыта работы. */
  isSavingExperiences: boolean;
  saveExperiencesError: string | null;
  /** Проекты текущего резюме. */
  projects: ResumeProject[];
  /** ID резюме, к которому относятся загруженные проекты. */
  projectsResumeId: number | null;
  projectsStatus: ResumeListStatus;
  projectsError: string | null;
  /** Идёт сохранение списка проектов. */
  isSavingProjects: boolean;
  saveProjectsError: string | null;
  /** Навыки текущего резюме. */
  skills: ResumeSkill[];
  /** ID резюме, к которому относятся загруженные навыки. */
  skillsResumeId: number | null;
  skillsStatus: ResumeListStatus;
  skillsError: string | null;
  /** Идёт сохранение навыка (добавление или удаление). */
  isSavingSkill: boolean;
  saveSkillError: string | null;
  /** ID навыка, который сейчас удаляется. */
  deletingSkillId: number | null;
  /** Предложенные ИИ навыки (ещё не сохранены). */
  skillSuggestions: ResumeSkillInput[];
  /** Идёт запрос к ИИ на определение навыков. */
  isSuggestingSkills: boolean;
  suggestSkillsError: string | null;
}

const initialState: ResumeState = {
  items: [],
  status: 'idle',
  error: null,
  isCreating: false,
  createError: null,
  isDuplicating: false,
  duplicateError: null,
  showArchive: localStorageService.getBoolean(storageKeys.resumesShowArchive),
  detail: null,
  detailStatus: 'idle',
  detailError: null,
  isUpdating: false,
  updateError: null,
  isSavingProfile: false,
  profileError: null,
  isArchiving: false,
  archiveError: null,
  languages: [],
  languagesResumeId: null,
  languagesStatus: 'idle',
  languagesError: null,
  isSavingLanguages: false,
  saveLanguagesError: null,
  educations: [],
  educationsResumeId: null,
  educationsStatus: 'idle',
  educationsError: null,
  isSavingEducations: false,
  saveEducationsError: null,
  courses: [],
  coursesResumeId: null,
  coursesStatus: 'idle',
  coursesError: null,
  isSavingCourses: false,
  saveCoursesError: null,
  experiences: [],
  experiencesResumeId: null,
  experiencesStatus: 'idle',
  experiencesError: null,
  isSavingExperiences: false,
  saveExperiencesError: null,
  projects: [],
  projectsResumeId: null,
  projectsStatus: 'idle',
  projectsError: null,
  isSavingProjects: false,
  saveProjectsError: null,
  skills: [],
  skillsResumeId: null,
  skillsStatus: 'idle',
  skillsError: null,
  isSavingSkill: false,
  saveSkillError: null,
  deletingSkillId: null,
  skillSuggestions: [],
  isSuggestingSkills: false,
  suggestSkillsError: null,
};

export const fetchResumes = createAsyncThunk<
  ResumeListItem[],
  ResumeListQuery | undefined,
  { rejectValue: string }
>('resumes/fetchList', async (query, { rejectWithValue }) => {
  try {
    return await resumeService.getList(query);
  } catch (error) {
    return rejectWithValue(
      error instanceof Error ? error.message : 'Не удалось загрузить список резюме',
    );
  }
});

export const fetchResumeById = createAsyncThunk<
  ResumeListItem,
  number,
  { rejectValue: string }
>('resumes/fetchById', async (id, { rejectWithValue }) => {
  try {
    return await resumeService.getById(id);
  } catch (error) {
    return rejectWithValue(
      error instanceof Error ? error.message : 'Не удалось загрузить резюме',
    );
  }
});

export const createResume = createAsyncThunk<
  ResumeListItem,
  ResumeCreateInput,
  { rejectValue: string }
>('resumes/create', async (input, { rejectWithValue }) => {
  try {
    return await resumeService.create(input);
  } catch (error) {
    return rejectWithValue(
      error instanceof Error ? error.message : 'Не удалось сохранить резюме',
    );
  }
});

/** Клонирует резюме со всеми связанными записями. */
export const duplicateResume = createAsyncThunk<
  ResumeListItem,
  number,
  { rejectValue: string }
>('resumes/duplicate', async (id, { rejectWithValue }) => {
  try {
    return await resumeService.duplicate(id);
  } catch (error) {
    return rejectWithValue(error instanceof Error ? error.message : 'Не удалось скопировать резюме');
  }
});

export const updateResumeName = createAsyncThunk<
  ResumeListItem,
  { id: number; input: ResumeUpdateInput },
  { rejectValue: string }
>('resumes/updateName', async ({ id, input }, { rejectWithValue }) => {
  try {
    return await resumeService.updateName(id, input);
  } catch (error) {
    return rejectWithValue(
      error instanceof Error ? error.message : 'Не удалось сохранить название',
    );
  }
});

export const updateResumeProfile = createAsyncThunk<
  ResumeListItem,
  { id: number; input: ResumeUpdateInput },
  { rejectValue: string }
>('resumes/updateProfile', async ({ id, input }, { rejectWithValue }) => {
  try {
    return await resumeService.update(id, input);
  } catch (error) {
    return rejectWithValue(
      error instanceof Error ? error.message : 'Не удалось сохранить данные резюме',
    );
  }
});

export const updateResumeArchive = createAsyncThunk<
  ResumeListItem,
  { id: number; input: ResumeArchiveInput },
  { rejectValue: string }
>('resumes/updateArchive', async ({ id, input }, { rejectWithValue }) => {
  try {
    return await resumeService.setArchive(id, input);
  } catch (error) {
    return rejectWithValue(
      error instanceof Error ? error.message : 'Не удалось изменить статус архива',
    );
  }
});

export const fetchResumeLanguages = createAsyncThunk<
  { resumeId: number; items: ResumeLanguage[] },
  number,
  { rejectValue: string }
>('resumes/fetchLanguages', async (resumeId, { rejectWithValue }) => {
  try {
    return { resumeId, items: await resumeService.getLanguages(resumeId) };
  } catch (error) {
    return rejectWithValue(
      error instanceof Error ? error.message : 'Не удалось загрузить языки резюме',
    );
  }
});

export const saveResumeLanguages = createAsyncThunk<
  { resumeId: number; items: ResumeLanguage[] },
  { id: number; input: ResumeLanguagesReplaceInput },
  { rejectValue: string }
>('resumes/saveLanguages', async ({ id, input }, { rejectWithValue }) => {
  try {
    return { resumeId: id, items: await resumeService.replaceLanguages(id, input) };
  } catch (error) {
    return rejectWithValue(
      error instanceof Error ? error.message : 'Не удалось сохранить языки',
    );
  }
});

export const deleteResumeLanguages = createAsyncThunk<
  { resumeId: number; removed: number },
  number,
  { rejectValue: string }
>('resumes/deleteLanguages', async (resumeId, { rejectWithValue }) => {
  try {
    const response = await resumeService.deleteAllLanguages(resumeId);

    return { resumeId, removed: response.removed };
  } catch (error) {
    return rejectWithValue(
      error instanceof Error ? error.message : 'Не удалось удалить языки',
    );
  }
});

export const fetchResumeEducations = createAsyncThunk<
  { resumeId: number; items: ResumeEducation[] },
  number,
  { rejectValue: string }
>('resumes/fetchEducations', async (resumeId, { rejectWithValue }) => {
  try {
    return { resumeId, items: await resumeService.getEducations(resumeId) };
  } catch (error) {
    return rejectWithValue(
      error instanceof Error ? error.message : 'Не удалось загрузить образование',
    );
  }
});

export const saveResumeEducations = createAsyncThunk<
  { resumeId: number; items: ResumeEducation[] },
  { id: number; input: ResumeEducationsReplaceInput },
  { rejectValue: string }
>('resumes/saveEducations', async ({ id, input }, { rejectWithValue }) => {
  try {
    return { resumeId: id, items: await resumeService.replaceEducations(id, input) };
  } catch (error) {
    return rejectWithValue(
      error instanceof Error ? error.message : 'Не удалось сохранить образование',
    );
  }
});

export const deleteResumeEducations = createAsyncThunk<
  { resumeId: number; removed: number },
  number,
  { rejectValue: string }
>('resumes/deleteEducations', async (resumeId, { rejectWithValue }) => {
  try {
    const response = await resumeService.deleteAllEducations(resumeId);

    return { resumeId, removed: response.removed };
  } catch (error) {
    return rejectWithValue(
      error instanceof Error ? error.message : 'Не удалось удалить образование',
    );
  }
});

export const fetchResumeCourses = createAsyncThunk<
  { resumeId: number; items: ResumeCourse[] },
  number,
  { rejectValue: string }
>('resumes/fetchCourses', async (resumeId, { rejectWithValue }) => {
  try {
    return { resumeId, items: await resumeService.getCourses(resumeId) };
  } catch (error) {
    return rejectWithValue(
      error instanceof Error ? error.message : 'Не удалось загрузить курсы',
    );
  }
});

export const saveResumeCourses = createAsyncThunk<
  { resumeId: number; items: ResumeCourse[] },
  { id: number; input: ResumeCoursesReplaceInput },
  { rejectValue: string }
>('resumes/saveCourses', async ({ id, input }, { rejectWithValue }) => {
  try {
    return { resumeId: id, items: await resumeService.replaceCourses(id, input) };
  } catch (error) {
    return rejectWithValue(
      error instanceof Error ? error.message : 'Не удалось сохранить курсы',
    );
  }
});

export const deleteResumeCourses = createAsyncThunk<
  { resumeId: number; removed: number },
  number,
  { rejectValue: string }
>('resumes/deleteCourses', async (resumeId, { rejectWithValue }) => {
  try {
    const response = await resumeService.deleteAllCourses(resumeId);

    return { resumeId, removed: response.removed };
  } catch (error) {
    return rejectWithValue(
      error instanceof Error ? error.message : 'Не удалось удалить курсы',
    );
  }
});

export const fetchResumeExperiences = createAsyncThunk<
  { resumeId: number; items: ResumeExperience[] },
  number,
  { rejectValue: string }
>('resumes/fetchExperiences', async (resumeId, { rejectWithValue }) => {
  try {
    return { resumeId, items: await resumeService.getExperiences(resumeId) };
  } catch (error) {
    return rejectWithValue(
      error instanceof Error ? error.message : 'Не удалось загрузить опыт работы',
    );
  }
});

export const saveResumeExperiences = createAsyncThunk<
  { resumeId: number; items: ResumeExperience[] },
  { id: number; input: ResumeExperiencesReplaceInput },
  { rejectValue: string }
>('resumes/saveExperiences', async ({ id, input }, { rejectWithValue }) => {
  try {
    return { resumeId: id, items: await resumeService.replaceExperiences(id, input) };
  } catch (error) {
    return rejectWithValue(
      error instanceof Error ? error.message : 'Не удалось сохранить опыт работы',
    );
  }
});

export const deleteResumeExperiences = createAsyncThunk<
  { resumeId: number; removed: number },
  number,
  { rejectValue: string }
>('resumes/deleteExperiences', async (resumeId, { rejectWithValue }) => {
  try {
    const response = await resumeService.deleteAllExperiences(resumeId);

    return { resumeId, removed: response.removed };
  } catch (error) {
    return rejectWithValue(
      error instanceof Error ? error.message : 'Не удалось удалить опыт работы',
    );
  }
});

export const fetchResumeProjects = createAsyncThunk<
  { resumeId: number; items: ResumeProject[] },
  number,
  { rejectValue: string }
>('resumes/fetchProjects', async (resumeId, { rejectWithValue }) => {
  try {
    return { resumeId, items: await resumeService.getProjects(resumeId) };
  } catch (error) {
    return rejectWithValue(
      error instanceof Error ? error.message : 'Не удалось загрузить проекты',
    );
  }
});

export const saveResumeProjects = createAsyncThunk<
  { resumeId: number; items: ResumeProject[] },
  { id: number; input: ResumeProjectsReplaceInput },
  { rejectValue: string }
>('resumes/saveProjects', async ({ id, input }, { rejectWithValue }) => {
  try {
    return { resumeId: id, items: await resumeService.replaceProjects(id, input) };
  } catch (error) {
    return rejectWithValue(
      error instanceof Error ? error.message : 'Не удалось сохранить проекты',
    );
  }
});

export const deleteResumeProjects = createAsyncThunk<
  { resumeId: number; removed: number },
  number,
  { rejectValue: string }
>('resumes/deleteProjects', async (resumeId, { rejectWithValue }) => {
  try {
    const response = await resumeService.deleteAllProjects(resumeId);

    return { resumeId, removed: response.removed };
  } catch (error) {
    return rejectWithValue(
      error instanceof Error ? error.message : 'Не удалось удалить проекты',
    );
  }
});

export const fetchResumeSkills = createAsyncThunk<
  { resumeId: number; items: ResumeSkill[] },
  number,
  { rejectValue: string }
>('resumes/fetchSkills', async (resumeId, { rejectWithValue }) => {
  try {
    return { resumeId, items: await resumeService.getSkills(resumeId) };
  } catch (error) {
    return rejectWithValue(
      error instanceof Error ? error.message : 'Не удалось загрузить навыки',
    );
  }
});

export const addResumeSkill = createAsyncThunk<
  { resumeId: number; item: ResumeSkill },
  { resumeId: number; input: ResumeSkillInput },
  { rejectValue: string }
>('resumes/addSkill', async ({ resumeId, input }, { rejectWithValue }) => {
  try {
    return { resumeId, item: await resumeService.addSkill(resumeId, input) };
  } catch (error) {
    return rejectWithValue(
      error instanceof Error ? error.message : 'Не удалось добавить навык',
    );
  }
});

export const deleteResumeSkill = createAsyncThunk<
  { resumeId: number; skillId: number },
  { resumeId: number; skillId: number },
  { rejectValue: string }
>('resumes/deleteSkill', async ({ resumeId, skillId }, { rejectWithValue }) => {
  try {
    await resumeService.deleteSkill(resumeId, skillId);

    return { resumeId, skillId };
  } catch (error) {
    return rejectWithValue(
      error instanceof Error ? error.message : 'Не удалось удалить навык',
    );
  }
});

export const suggestResumeSkills = createAsyncThunk<
  { resumeId: number; items: ResumeSkillInput[] },
  number,
  { rejectValue: string }
>('resumes/suggestSkills', async (resumeId, { rejectWithValue }) => {
  try {
    const response = await resumeService.suggestSkills(resumeId);

    return { resumeId, items: response.skills };
  } catch (error) {
    return rejectWithValue(
      error instanceof Error ? error.message : 'Не удалось определить навыки',
    );
  }
});

export const saveResumeSkills = createAsyncThunk<
  { resumeId: number; items: ResumeSkill[] },
  { id: number; input: ResumeSkillsReplaceInput },
  { rejectValue: string }
>('resumes/saveSkills', async ({ id, input }, { rejectWithValue }) => {
  try {
    return { resumeId: id, items: await resumeService.replaceSkills(id, input) };
  } catch (error) {
    return rejectWithValue(
      error instanceof Error ? error.message : 'Не удалось сохранить навыки',
    );
  }
});

const resumeSlice = createSlice({
  name: 'resumes',
  initialState,
  reducers: {
    /** Меняет флаг показа архивных и сохраняет его в localStorage. */
    setShowArchive(state, action: { payload: boolean }) {
      state.showArchive = action.payload;
      localStorageService.setBoolean(storageKeys.resumesShowArchive, action.payload);
    },
    /** Сбрасывает ошибку сохранения названия при новой попытке редактирования. */
    clearUpdateError(state) {
      state.updateError = null;
    },
    /** Сбрасывает ошибку сохранения персональных данных. */
    clearProfileError(state) {
      state.profileError = null;
    },
    /** Сбрасывает ошибку смены статуса архива. */
    clearArchiveError(state) {
      state.archiveError = null;
    },
    /** Сбрасывает ошибку клонирования резюме. */
    clearDuplicateError(state) {
      state.duplicateError = null;
    },
    /** Сбрасывает ошибку сохранения языков. */
    clearLanguagesError(state) {
      state.languagesError = null;
      state.saveLanguagesError = null;
    },
    /** Сбрасывает ошибку сохранения образования. */
    clearEducationsError(state) {
      state.educationsError = null;
      state.saveEducationsError = null;
    },
    /** Сбрасывает ошибку сохранения курсов. */
    clearCoursesError(state) {
      state.coursesError = null;
      state.saveCoursesError = null;
    },
    /** Сбрасывает ошибку сохранения опыта работы. */
    clearExperiencesError(state) {
      state.experiencesError = null;
      state.saveExperiencesError = null;
    },
    /** Сбрасывает ошибку сохранения проектов. */
    clearProjectsError(state) {
      state.projectsError = null;
      state.saveProjectsError = null;
    },
    /** Сбрасывает ошибку сохранения навыков. */
    clearSkillsError(state) {
      state.skillsError = null;
      state.saveSkillError = null;
    },
    /** Сбрасывает предложенные ИИ навыки и ошибку их получения. */
    clearSkillSuggestions(state) {
      state.skillSuggestions = [];
      state.isSuggestingSkills = false;
      state.suggestSkillsError = null;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchResumes.pending, (state) => {
        state.status = 'loading';
        state.error = null;
      })
      .addCase(fetchResumes.fulfilled, (state, action) => {
        state.status = 'succeeded';
        state.items = action.payload;
      })
      .addCase(fetchResumes.rejected, (state, action) => {
        state.status = 'failed';
        state.error = action.payload ?? 'Не удалось загрузить список резюме';
      })
      .addCase(fetchResumeById.pending, (state) => {
        state.detailStatus = 'loading';
        state.detailError = null;
      })
      .addCase(fetchResumeById.fulfilled, (state, action) => {
        state.detailStatus = 'succeeded';
        state.detail = action.payload;
      })
      .addCase(fetchResumeById.rejected, (state, action) => {
        state.detailStatus = 'failed';
        state.detail = null;
        state.detailError = action.payload ?? 'Не удалось загрузить резюме';
      })
      .addCase(createResume.pending, (state) => {
        state.isCreating = true;
        state.createError = null;
      })
      .addCase(createResume.fulfilled, (state, action) => {
        state.isCreating = false;
        state.items = [action.payload, ...state.items];
      })
      .addCase(createResume.rejected, (state, action) => {
        state.isCreating = false;
        state.createError = action.payload ?? 'Не удалось сохранить резюме';
      })
      .addCase(duplicateResume.pending, (state) => {
        state.isDuplicating = true;
        state.duplicateError = null;
      })
      .addCase(duplicateResume.fulfilled, (state, action) => {
        state.isDuplicating = false;
        state.items = [action.payload, ...state.items];
      })
      .addCase(duplicateResume.rejected, (state, action) => {
        state.isDuplicating = false;
        state.duplicateError = action.payload ?? 'Не удалось скопировать резюме';
      })
      .addCase(updateResumeName.pending, (state) => {
        state.isUpdating = true;
        state.updateError = null;
      })
      .addCase(updateResumeName.fulfilled, (state, action) => {
        const updated = action.payload;

        state.isUpdating = false;

        if (state.detail?.id === updated.id) {
          state.detail = updated;
        }

        state.items = state.items.map((item) => (item.id === updated.id ? updated : item));
      })
      .addCase(updateResumeName.rejected, (state, action) => {
        state.isUpdating = false;
        state.updateError = action.payload ?? 'Не удалось сохранить название';
      })
      .addCase(updateResumeProfile.pending, (state) => {
        state.isSavingProfile = true;
        state.profileError = null;
      })
      .addCase(updateResumeProfile.fulfilled, (state, action) => {
        const updated = action.payload;

        state.isSavingProfile = false;

        if (state.detail?.id === updated.id) {
          state.detail = updated;
        }

        state.items = state.items.map((item) => (item.id === updated.id ? updated : item));
      })
      .addCase(updateResumeProfile.rejected, (state, action) => {
        state.isSavingProfile = false;
        state.profileError = action.payload ?? 'Не удалось сохранить данные резюме';
      })
      .addCase(updateResumeArchive.pending, (state) => {
        state.isArchiving = true;
        state.archiveError = null;
      })
      .addCase(updateResumeArchive.fulfilled, (state, action) => {
        const updated = action.payload;

        state.isArchiving = false;

        if (state.detail?.id === updated.id) {
          state.detail = updated;
        }

        state.items = state.items.map((item) => (item.id === updated.id ? updated : item));
      })
      .addCase(updateResumeArchive.rejected, (state, action) => {
        state.isArchiving = false;
        state.archiveError = action.payload ?? 'Не удалось изменить статус архива';
      })
      .addCase(fetchResumeLanguages.pending, (state) => {
        state.languagesStatus = 'loading';
        state.languagesError = null;
      })
      .addCase(fetchResumeLanguages.fulfilled, (state, action) => {
        state.languagesStatus = 'succeeded';
        state.languagesResumeId = action.payload.resumeId;
        state.languages = action.payload.items;
      })
      .addCase(fetchResumeLanguages.rejected, (state, action) => {
        state.languagesStatus = 'failed';
        state.languages = [];
        state.languagesError = action.payload ?? 'Не удалось загрузить языки резюме';
      })
      .addCase(saveResumeLanguages.pending, (state) => {
        state.isSavingLanguages = true;
        state.saveLanguagesError = null;
      })
      .addCase(saveResumeLanguages.fulfilled, (state, action) => {
        state.isSavingLanguages = false;
        state.languagesStatus = 'succeeded';
        state.languagesResumeId = action.payload.resumeId;
        state.languages = action.payload.items;
      })
      .addCase(saveResumeLanguages.rejected, (state, action) => {
        state.isSavingLanguages = false;
        state.saveLanguagesError = action.payload ?? 'Не удалось сохранить языки';
      })
      .addCase(deleteResumeLanguages.pending, (state) => {
        state.isSavingLanguages = true;
        state.saveLanguagesError = null;
      })
      .addCase(deleteResumeLanguages.fulfilled, (state, action) => {
        state.isSavingLanguages = false;
        state.languagesResumeId = action.payload.resumeId;
        state.languages = [];
      })
      .addCase(deleteResumeLanguages.rejected, (state, action) => {
        state.isSavingLanguages = false;
        state.saveLanguagesError = action.payload ?? 'Не удалось удалить языки';
      })
      .addCase(fetchResumeEducations.pending, (state) => {
        state.educationsStatus = 'loading';
        state.educationsError = null;
      })
      .addCase(fetchResumeEducations.fulfilled, (state, action) => {
        state.educationsStatus = 'succeeded';
        state.educationsResumeId = action.payload.resumeId;
        state.educations = action.payload.items;
      })
      .addCase(fetchResumeEducations.rejected, (state, action) => {
        state.educationsStatus = 'failed';
        state.educations = [];
        state.educationsError = action.payload ?? 'Не удалось загрузить образование';
      })
      .addCase(saveResumeEducations.pending, (state) => {
        state.isSavingEducations = true;
        state.saveEducationsError = null;
      })
      .addCase(saveResumeEducations.fulfilled, (state, action) => {
        state.isSavingEducations = false;
        state.educationsStatus = 'succeeded';
        state.educationsResumeId = action.payload.resumeId;
        state.educations = action.payload.items;
      })
      .addCase(saveResumeEducations.rejected, (state, action) => {
        state.isSavingEducations = false;
        state.saveEducationsError = action.payload ?? 'Не удалось сохранить образование';
      })
      .addCase(deleteResumeEducations.pending, (state) => {
        state.isSavingEducations = true;
        state.saveEducationsError = null;
      })
      .addCase(deleteResumeEducations.fulfilled, (state, action) => {
        state.isSavingEducations = false;
        state.educationsResumeId = action.payload.resumeId;
        state.educations = [];
      })
      .addCase(deleteResumeEducations.rejected, (state, action) => {
        state.isSavingEducations = false;
        state.saveEducationsError = action.payload ?? 'Не удалось удалить образование';
      })
      .addCase(fetchResumeCourses.pending, (state) => {
        state.coursesStatus = 'loading';
        state.coursesError = null;
      })
      .addCase(fetchResumeCourses.fulfilled, (state, action) => {
        state.coursesStatus = 'succeeded';
        state.coursesResumeId = action.payload.resumeId;
        state.courses = action.payload.items;
      })
      .addCase(fetchResumeCourses.rejected, (state, action) => {
        state.coursesStatus = 'failed';
        state.courses = [];
        state.coursesError = action.payload ?? 'Не удалось загрузить курсы';
      })
      .addCase(saveResumeCourses.pending, (state) => {
        state.isSavingCourses = true;
        state.saveCoursesError = null;
      })
      .addCase(saveResumeCourses.fulfilled, (state, action) => {
        state.isSavingCourses = false;
        state.coursesStatus = 'succeeded';
        state.coursesResumeId = action.payload.resumeId;
        state.courses = action.payload.items;
      })
      .addCase(saveResumeCourses.rejected, (state, action) => {
        state.isSavingCourses = false;
        state.saveCoursesError = action.payload ?? 'Не удалось сохранить курсы';
      })
      .addCase(deleteResumeCourses.pending, (state) => {
        state.isSavingCourses = true;
        state.saveCoursesError = null;
      })
      .addCase(deleteResumeCourses.fulfilled, (state, action) => {
        state.isSavingCourses = false;
        state.coursesResumeId = action.payload.resumeId;
        state.courses = [];
      })
      .addCase(deleteResumeCourses.rejected, (state, action) => {
        state.isSavingCourses = false;
        state.saveCoursesError = action.payload ?? 'Не удалось удалить курсы';
      })
      .addCase(fetchResumeExperiences.pending, (state) => {
        state.experiencesStatus = 'loading';
        state.experiencesError = null;
      })
      .addCase(fetchResumeExperiences.fulfilled, (state, action) => {
        state.experiencesStatus = 'succeeded';
        state.experiencesResumeId = action.payload.resumeId;
        state.experiences = action.payload.items;
      })
      .addCase(fetchResumeExperiences.rejected, (state, action) => {
        state.experiencesStatus = 'failed';
        state.experiences = [];
        state.experiencesError = action.payload ?? 'Не удалось загрузить опыт работы';
      })
      .addCase(saveResumeExperiences.pending, (state) => {
        state.isSavingExperiences = true;
        state.saveExperiencesError = null;
      })
      .addCase(saveResumeExperiences.fulfilled, (state, action) => {
        state.isSavingExperiences = false;
        state.experiencesStatus = 'succeeded';
        state.experiencesResumeId = action.payload.resumeId;
        state.experiences = action.payload.items;
      })
      .addCase(saveResumeExperiences.rejected, (state, action) => {
        state.isSavingExperiences = false;
        state.saveExperiencesError = action.payload ?? 'Не удалось сохранить опыт работы';
      })
      .addCase(deleteResumeExperiences.pending, (state) => {
        state.isSavingExperiences = true;
        state.saveExperiencesError = null;
      })
      .addCase(deleteResumeExperiences.fulfilled, (state, action) => {
        state.isSavingExperiences = false;
        state.experiencesResumeId = action.payload.resumeId;
        state.experiences = [];
      })
      .addCase(deleteResumeExperiences.rejected, (state, action) => {
        state.isSavingExperiences = false;
        state.saveExperiencesError = action.payload ?? 'Не удалось удалить опыт работы';
      })
      .addCase(fetchResumeProjects.pending, (state) => {
        state.projectsStatus = 'loading';
        state.projectsError = null;
      })
      .addCase(fetchResumeProjects.fulfilled, (state, action) => {
        state.projectsStatus = 'succeeded';
        state.projectsResumeId = action.payload.resumeId;
        state.projects = action.payload.items;
      })
      .addCase(fetchResumeProjects.rejected, (state, action) => {
        state.projectsStatus = 'failed';
        state.projects = [];
        state.projectsError = action.payload ?? 'Не удалось загрузить проекты';
      })
      .addCase(saveResumeProjects.pending, (state) => {
        state.isSavingProjects = true;
        state.saveProjectsError = null;
      })
      .addCase(saveResumeProjects.fulfilled, (state, action) => {
        state.isSavingProjects = false;
        state.projectsStatus = 'succeeded';
        state.projectsResumeId = action.payload.resumeId;
        state.projects = action.payload.items;
      })
      .addCase(saveResumeProjects.rejected, (state, action) => {
        state.isSavingProjects = false;
        state.saveProjectsError = action.payload ?? 'Не удалось сохранить проекты';
      })
      .addCase(deleteResumeProjects.pending, (state) => {
        state.isSavingProjects = true;
        state.saveProjectsError = null;
      })
      .addCase(deleteResumeProjects.fulfilled, (state, action) => {
        state.isSavingProjects = false;
        state.projectsResumeId = action.payload.resumeId;
        state.projects = [];
      })
      .addCase(deleteResumeProjects.rejected, (state, action) => {
        state.isSavingProjects = false;
        state.saveProjectsError = action.payload ?? 'Не удалось удалить проекты';
      })
      .addCase(fetchResumeSkills.pending, (state) => {
        state.skillsStatus = 'loading';
        state.skillsError = null;
      })
      .addCase(fetchResumeSkills.fulfilled, (state, action) => {
        state.skillsStatus = 'succeeded';
        state.skillsResumeId = action.payload.resumeId;
        state.skills = action.payload.items;
      })
      .addCase(fetchResumeSkills.rejected, (state, action) => {
        state.skillsStatus = 'failed';
        state.skills = [];
        state.skillsError = action.payload ?? 'Не удалось загрузить навыки';
      })
      .addCase(addResumeSkill.pending, (state) => {
        state.isSavingSkill = true;
        state.saveSkillError = null;
      })
      .addCase(addResumeSkill.fulfilled, (state, action) => {
        const { resumeId, item } = action.payload;
        const sameResume = state.skillsResumeId === resumeId;

        state.isSavingSkill = false;
        state.skillsStatus = 'succeeded';
        state.skillsResumeId = resumeId;

        if (!sameResume) {
          state.skills = [item];
        } else if (!state.skills.some((skill) => skill.id === item.id)) {
          state.skills = [...state.skills, item];
        }
      })
      .addCase(addResumeSkill.rejected, (state, action) => {
        state.isSavingSkill = false;
        state.saveSkillError = action.payload ?? 'Не удалось добавить навык';
      })
      .addCase(deleteResumeSkill.pending, (state, action) => {
        state.isSavingSkill = true;
        state.deletingSkillId = action.meta.arg.skillId;
        state.saveSkillError = null;
      })
      .addCase(deleteResumeSkill.fulfilled, (state, action) => {
        state.isSavingSkill = false;
        state.deletingSkillId = null;
        state.skills = state.skills.filter((item) => item.id !== action.payload.skillId);
      })
      .addCase(deleteResumeSkill.rejected, (state, action) => {
        state.isSavingSkill = false;
        state.deletingSkillId = null;
        state.saveSkillError = action.payload ?? 'Не удалось удалить навык';
      })
      .addCase(suggestResumeSkills.pending, (state) => {
        state.isSuggestingSkills = true;
        state.suggestSkillsError = null;
      })
      .addCase(suggestResumeSkills.fulfilled, (state, action) => {
        state.isSuggestingSkills = false;
        state.skillSuggestions = action.payload.items;
      })
      .addCase(suggestResumeSkills.rejected, (state, action) => {
        state.isSuggestingSkills = false;
        state.skillSuggestions = [];
        state.suggestSkillsError = action.payload ?? 'Не удалось определить навыки';
      })
      .addCase(saveResumeSkills.pending, (state) => {
        state.isSavingSkill = true;
        state.saveSkillError = null;
      })
      .addCase(saveResumeSkills.fulfilled, (state, action) => {
        state.isSavingSkill = false;
        state.skillsStatus = 'succeeded';
        state.skillsResumeId = action.payload.resumeId;
        state.skills = action.payload.items;
      })
      .addCase(saveResumeSkills.rejected, (state, action) => {
        state.isSavingSkill = false;
        state.saveSkillError = action.payload ?? 'Не удалось сохранить навыки';
      });
  },
});

export const {
  setShowArchive,
  clearUpdateError,
  clearProfileError,
  clearArchiveError,
  clearDuplicateError,
  clearLanguagesError,
  clearEducationsError,
  clearCoursesError,
  clearExperiencesError,
  clearProjectsError,
  clearSkillsError,
  clearSkillSuggestions,
} = resumeSlice.actions;
export const resumeReducer = resumeSlice.reducer;
