// Точка входа API-сервера (express).
import express from 'express';
import { dashboardRouter } from './api/routes/dashboard.routes.js';
import { hhBrowserRouter } from './api/routes/hh-browser.routes.js';
import { jobsRouter } from './api/routes/jobs.routes.js';
import { resumeCoursesRouter } from './api/routes/resume-courses.routes.js';
import { resumeEducationsRouter } from './api/routes/resume-educations.routes.js';
import { resumeExperiencesRouter } from './api/routes/resume-experiences.routes.js';
import { resumeLanguagesRouter } from './api/routes/resume-languages.routes.js';
import { resumeProjectsRouter } from './api/routes/resume-projects.routes.js';
import { resumeSearchPhrasesRouter } from './api/routes/resume-search-phrases.routes.js';
import { resumeSkillsRouter } from './api/routes/resume-skills.routes.js';
import { resumeStopWordsRouter } from './api/routes/resume-stop-words.routes.js';
import { resumesRouter } from './api/routes/resumes.routes.js';
import { vacanciesRouter } from './api/routes/vacancies.routes.js';
import { migrate } from './db/migrate.js';
import { startJobScheduler } from './jobs/scheduler.js';

const PORT = 4999;

const app = express();

app.use(express.json());

app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.sendStatus(204);
    return;
  }

  next();
});

app.get('/', (_req, res) => {
  res.json(true);
});

app.use(dashboardRouter);
app.use(resumesRouter);
app.use(resumeLanguagesRouter);
app.use(resumeEducationsRouter);
app.use(resumeCoursesRouter);
app.use(resumeExperiencesRouter);
app.use(resumeProjectsRouter);
app.use(resumeSkillsRouter);
app.use(resumeSearchPhrasesRouter);
app.use(resumeStopWordsRouter);
app.use(hhBrowserRouter);
app.use(jobsRouter);
app.use(vacanciesRouter);

const applied = migrate();

startJobScheduler();

app.listen(PORT, () => {
  // eslint-disable-next-line no-console
  console.log(
    `server listening on http://localhost:${PORT}` +
      (applied.length ? ` | migrations: ${applied.join(', ')}` : ''),
  );
});
