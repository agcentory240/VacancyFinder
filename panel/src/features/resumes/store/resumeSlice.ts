import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import type {
  ResumeArchiveInput,
  ResumeCreateInput,
  ResumeListItem,
  ResumeListQuery,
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
}

const initialState: ResumeState = {
  items: [],
  status: 'idle',
  error: null,
  isCreating: false,
  createError: null,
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
      });
  },
});

export const { setShowArchive, clearUpdateError, clearProfileError, clearArchiveError } =
  resumeSlice.actions;
export const resumeReducer = resumeSlice.reducer;
