import { configureStore } from '@reduxjs/toolkit';

import { resumeReducer } from '@/features/resumes/store/resumeSlice';

export const store = configureStore({
  reducer: {
    resumes: resumeReducer,
  },
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
