import { Navigate, Route, Routes } from 'react-router-dom';

import { AppLayout } from './layout/AppLayout';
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
          <Route path=":id" element={<ResumeDetailPage />} />
        </Route>
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Route>
    </Routes>
  );
}
