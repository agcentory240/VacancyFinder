import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import type { ResumeCreateInput, ResumeListItem, ResumeListQuery } from '@shared';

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
}

const initialState: ResumeState = {
  items: [],
  status: 'idle',
  error: null,
  isCreating: false,
  createError: null,
  showArchive: localStorageService.getBoolean(storageKeys.resumesShowArchive),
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

const resumeSlice = createSlice({
  name: 'resumes',
  initialState,
  reducers: {
    /** Меняет флаг показа архивных и сохраняет его в localStorage. */
    setShowArchive(state, action: { payload: boolean }) {
      state.showArchive = action.payload;
      localStorageService.setBoolean(storageKeys.resumesShowArchive, action.payload);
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
      });
  },
});

export const { setShowArchive } = resumeSlice.actions;
export const resumeReducer = resumeSlice.reducer;
