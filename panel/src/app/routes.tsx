import { Navigate, Route, Routes } from 'react-router-dom';

import { AppLayout } from './layout/AppLayout';
import { ResumeAboutTab } from '@/features/resumes/components/tabs/ResumeAboutTab';
import { ResumeBrowserTab } from '@/features/resumes/components/tabs/ResumeBrowserTab';
import { ResumeCoursesTab } from '@/features/resumes/components/tabs/ResumeCoursesTab';
import { ResumeEducationTab } from '@/features/resumes/components/tabs/ResumeEducationTab';
import { ResumeExperienceTab } from '@/features/resumes/components/tabs/ResumeExperienceTab';
import { ResumeLanguagesTab } from '@/features/resumes/components/tabs/ResumeLanguagesTab';
import { ResumeMainTab } from '@/features/resumes/components/tabs/ResumeMainTab';
import { ResumePersonalTab } from '@/features/resumes/components/tabs/ResumePersonalTab';
import { ResumeProjectsTab } from '@/features/resumes/components/tabs/ResumeProjectsTab';
import { ResumeSearchSettingsTab } from '@/features/resumes/components/tabs/ResumeSearchSettingsTab';
import { ResumeSkillsTab } from '@/features/resumes/components/tabs/ResumeSkillsTab';
import { ResumeStatsTab } from '@/features/resumes/components/tabs/ResumeStatsTab';
import { DashboardPage } from '@/pages/DashboardPage';
import { ResumeDetailPage } from '@/pages/ResumeDetailPage';
import { ResumeListPage } from '@/pages/ResumeListPage';
import { ResumeNewPage } from '@/pages/ResumeNewPage';
import { VacancyAppliedPage } from '@/pages/VacancyAppliedPage';
import { VacancyCleanupPage } from '@/pages/VacancyCleanupPage';
import { VacancyFindPage } from '@/pages/VacancyFindPage';
import { VacancyJobsPage } from '@/pages/VacancyJobsPage';
import { VacancyListPage } from '@/pages/VacancyListPage';
import { VacancySuitablePage } from '@/pages/VacancySuitablePage';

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
            <Route path="personal" element={<ResumePersonalTab />} />
            <Route path="about" element={<ResumeAboutTab />} />
            <Route path="languages" element={<ResumeLanguagesTab />} />
            <Route path="skills" element={<ResumeSkillsTab />} />
            <Route path="education" element={<ResumeEducationTab />} />
            <Route path="courses" element={<ResumeCoursesTab />} />
            <Route path="projects" element={<ResumeProjectsTab />} />
            <Route path="experience" element={<ResumeExperienceTab />} />
            <Route path="stats" element={<ResumeStatsTab />} />
            <Route path="browser" element={<ResumeBrowserTab />} />
            <Route path="search" element={<ResumeSearchSettingsTab />} />
          </Route>
        </Route>
        <Route path="vacancies">
          <Route index element={<Navigate to="/vacancies/find" replace />} />
          <Route path="find" element={<VacancyFindPage />} />
          <Route path="list" element={<VacancyListPage />} />
          <Route path="suitable" element={<VacancySuitablePage />} />
          <Route path="applied" element={<VacancyAppliedPage />} />
          <Route path="jobs" element={<VacancyJobsPage />} />
          <Route path="cleanup" element={<VacancyCleanupPage />} />
        </Route>
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Route>
    </Routes>
  );
}
