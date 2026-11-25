import { Navigate, Route, Routes } from 'react-router-dom';

import { AppLayout } from './layout/AppLayout';
import { ResumeArchiveTab } from '@/features/resumes/components/tabs/ResumeArchiveTab';
import { ResumeExperienceTab } from '@/features/resumes/components/tabs/ResumeExperienceTab';
import { ResumeMainTab } from '@/features/resumes/components/tabs/ResumeMainTab';
import { ResumeStatsTab } from '@/features/resumes/components/tabs/ResumeStatsTab';
import { DashboardPage } from '@/pages/DashboardPage';
import { ResumeDetailPage } from '@/pages/ResumeDetailPage';
import { ResumeListPage } from '@/pages/ResumeListPage';
import { ResumeNewPage } from '@/pages/ResumeNewPage';

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route index element={<Navigate to="/dashboard" replace />} />
        <Route path="dashboard" element={<DashboardPage />} />
        <Route path="resume">
          <Route index element={<Navigate to="/resume/list" replace />} />
          <Route path="list" element={<ResumeListPage />} />
          <Route path="new" element={<ResumeNewPage />} />
          <Route path=":id" element={<ResumeDetailPage />}>
            <Route index element={<ResumeMainTab />} />
            <Route path="experience" element={<ResumeExperienceTab />} />
            <Route path="stats" element={<ResumeStatsTab />} />
            <Route path="archive" element={<ResumeArchiveTab />} />
          </Route>
        </Route>
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Route>
    </Routes>
  );
}
