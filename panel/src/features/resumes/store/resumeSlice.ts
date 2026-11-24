import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import type { ResumeListItem } from '@shared';

import { resumeService } from '../api/resume.service';

export type ResumeListStatus = 'idle' | 'loading' | 'succeeded' | 'failed';

export interface ResumeState {
  items: ResumeListItem[];
  status: ResumeListStatus;
  error: string | null;
}

const initialState: ResumeState = {
  items: [],
  status: 'idle',
  error: null,
};

export const fetchResumes = createAsyncThunk<ResumeListItem[], void, { rejectValue: string }>(
  'resumes/fetchList',
  async (_, { rejectWithValue }) => {
    try {
      return await resumeService.getList();
    } catch (error) {
      return rejectWithValue(
        error instanceof Error ? error.message : 'Не удалось загрузить список резюме',
      );
    }
  },
);

const resumeSlice = createSlice({
  name: 'resumes',
  initialState,
  reducers: {},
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
      });
  },
});

export const resumeReducer = resumeSlice.reducer;
