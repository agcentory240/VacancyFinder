import { afterAll, beforeAll, describe, expect, it } from 'vitest';

process.env.DB_PATH = ':memory:';

const { migrate } = await import('../migrate.js');
const { closeDb, getDb } = await import('../client.js');
const {
  cancelJob,
  createJob,
  deleteJob,
  deleteJobsByResume,
  finishJob,
  getJobById,
  getNextQueuedJob,
  hasActiveJob,
  hasRunningJobForResume,
  listJobs,
  startJob,
  updateJobProgress,
  updateJobStats,
} = await import('./job.repository.js');
const { createResume } = await import('./resume.repository.js');

beforeAll(() => {
  migrate();
});

afterAll(() => {
  closeDb();
});

/** Резюме-фикстура для задач, привязанных к резюме. */
function createResumeFixture(): number {
  return createResume({
    name: 'Job fixture',
    lastName: 'Иванов',
    firstName: 'Иван',
    position: 'Backend-разработчик',
    specializations: 'Node.js, TypeScript',
    about: 'Опыт разработки серверных приложений.',
  }).id;
}

describe('job repository', () => {
  it('creates a queued vacancy search job', () => {
    const resumeId = createResumeFixture();
    const job = createJob({ type: 'vacancy_search', resumeId, searchPeriod: 7 });

    expect(job).toMatchObject({
      type: 'vacancy_search',
      status: 'queued',
      resumeId,
      searchPeriod: 7,
      progress: 0,
      currentPhrase: null,
      totalPages: null,
      processedPages: 0,
      stats: null,
      errorMessage: null,
      startedAt: null,
      finishedAt: null,
    });
    expect(job.createdAt).toMatch(/Z$/);
  });

  it('returns jobs newest first', () => {
    const first = createJob({ type: 'vacancy_search', resumeId: null, searchPeriod: 0 });
    const second = createJob({ type: 'vacancy_search', resumeId: null, searchPeriod: 1 });

    const ids = listJobs().map((job) => job.id);

    expect(ids.indexOf(second.id)).toBeLessThan(ids.indexOf(first.id));
  });

  it('returns null for a missing job', () => {
    expect(getJobById(999_999)).toBeNull();
  });

  it('updates parse progress for a phrase and pages', () => {
    const job = createJob({ type: 'vacancy_search', resumeId: null, searchPeriod: 7 });

    const updated = updateJobProgress(job.id, {
      currentPhrase: 'backend разработчик',
      totalPages: 20,
      processedPages: 5,
      progress: 25,
    });

    expect(updated).toMatchObject({
      currentPhrase: 'backend разработчик',
      totalPages: 20,
      processedPages: 5,
      progress: 25,
    });
    expect(getJobById(job.id)?.processedPages).toBe(5);
  });

  it('returns null when updating a missing job', () => {
    expect(updateJobProgress(999_999, { processedPages: 1 })).toBeNull();
  });

  it('reports an active job while one is queued', () => {
    createJob({ type: 'vacancy_search', resumeId: null, searchPeriod: 3 });

    expect(hasActiveJob()).toBe(true);
  });

  it('deletes a queued job', () => {
    const job = createJob({ type: 'vacancy_search', resumeId: null, searchPeriod: 1 });

    expect(deleteJob(job.id)).toBe('deleted');
    expect(getJobById(job.id)).toBeNull();
  });

  it('deletes a cancelled job', () => {
    const job = createJob({ type: 'vacancy_search', resumeId: null, searchPeriod: 1 });

    expect(cancelJob(job.id)).toBe('cancelled');
    expect(deleteJob(job.id)).toBe('deleted');
    expect(getJobById(job.id)).toBeNull();
  });

  it('returns not_found when deleting a missing job', () => {
    expect(deleteJob(999_999)).toBe('not_found');
  });

  it('does not delete a running job', () => {
    const job = createJob({ type: 'vacancy_search', resumeId: null, searchPeriod: 1 });

    getDb().prepare("UPDATE jobs SET status = 'running' WHERE id = ?").run(job.id);

    expect(deleteJob(job.id)).toBe('not_deletable');
    expect(getJobById(job.id)?.status).toBe('running');
  });

  it('does not delete a finished job', () => {
    const job = createJob({ type: 'vacancy_search', resumeId: null, searchPeriod: 1 });

    getDb().prepare("UPDATE jobs SET status = 'succeeded' WHERE id = ?").run(job.id);

    expect(deleteJob(job.id)).toBe('not_deletable');
    expect(getJobById(job.id)?.status).toBe('succeeded');
  });

  it('cancels a queued job and records the finish time', () => {
    const job = createJob({ type: 'vacancy_search', resumeId: null, searchPeriod: 1 });

    expect(cancelJob(job.id)).toBe('cancelled');

    const cancelled = getJobById(job.id);

    expect(cancelled).toMatchObject({
      status: 'cancelled',
      errorMessage: 'Отменено пользователем',
    });
    expect(cancelled?.finishedAt).toMatch(/Z$/);
  });

  it('does not cancel a running job', () => {
    const job = createJob({ type: 'vacancy_search', resumeId: null, searchPeriod: 1 });

    getDb().prepare("UPDATE jobs SET status = 'running' WHERE id = ?").run(job.id);

    expect(cancelJob(job.id)).toBe('not_cancellable');
    expect(getJobById(job.id)?.status).toBe('running');
  });

  it('returns not_found when cancelling a missing job', () => {
    expect(cancelJob(999_999)).toBe('not_found');
  });

  it('returns the oldest queued job', () => {
    const queued = listJobs().filter((job) => job.status === 'queued');
    const oldest = [...queued].sort((a, b) => a.id - b.id)[0];

    expect(getNextQueuedJob()?.id).toBe(oldest?.id);
  });

  it('starts a queued job only once', () => {
    const job = createJob({ type: 'vacancy_search', resumeId: null, searchPeriod: 1 });

    expect(startJob(job.id)).toBe(true);
    expect(getJobById(job.id)).toMatchObject({ status: 'running', progress: 0 });
    expect(getJobById(job.id)?.startedAt).toMatch(/Z$/);

    expect(startJob(job.id)).toBe(false);
  });

  it('finishes a job and stores stats', () => {
    const job = createJob({ type: 'vacancy_search', resumeId: null, searchPeriod: 1 });

    startJob(job.id);
    finishJob(job.id, 'succeeded', null, { pages: 2, inserted: 40 });

    const finished = getJobById(job.id);

    expect(finished).toMatchObject({
      status: 'succeeded',
      progress: 100,
      stats: { pages: 2, inserted: 40 },
    });
    expect(finished?.finishedAt).toMatch(/Z$/);
  });

  it('stores job stats separately', () => {
    const job = createJob({ type: 'vacancy_search', resumeId: null, searchPeriod: 1 });

    updateJobStats(job.id, { requests: 3, errors: 1 });

    expect(getJobById(job.id)?.stats).toEqual({ requests: 3, errors: 1 });
  });

  it('reports a running job for a resume', () => {
    const resumeId = createResumeFixture();
    const job = createJob({ type: 'vacancy_search', resumeId, searchPeriod: 7 });

    expect(hasRunningJobForResume(resumeId)).toBe(false);

    getDb().prepare("UPDATE jobs SET status = 'running' WHERE id = ?").run(job.id);

    expect(hasRunningJobForResume(resumeId)).toBe(true);
  });

  it('deletes jobs by resume but keeps running ones', () => {
    const resumeId = createResumeFixture();
    const queued = createJob({ type: 'vacancy_search', resumeId, searchPeriod: 7 });
    const cancelled = createJob({ type: 'vacancy_search', resumeId, searchPeriod: 1 });
    const running = createJob({ type: 'vacancy_search', resumeId, searchPeriod: 0 });

    getDb().prepare("UPDATE jobs SET status = 'cancelled' WHERE id = ?").run(cancelled.id);
    getDb().prepare("UPDATE jobs SET status = 'running' WHERE id = ?").run(running.id);

    expect(deleteJobsByResume(resumeId)).toBe(2);
    expect(getJobById(queued.id)).toBeNull();
    expect(getJobById(cancelled.id)).toBeNull();
    expect(getJobById(running.id)?.status).toBe('running');
  });
});
