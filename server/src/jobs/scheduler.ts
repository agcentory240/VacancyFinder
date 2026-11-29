// Планировщик очереди задач.
// Раз в минуту проверяет jobs: если нет выполняющейся задачи, берёт первую
// из очереди и запускает её обработчик. Длительная работа не блокирует HTTP.
import { getNextQueuedJob, hasRunningJob, startJob } from '../db/repositories/job.repository.js';
import { runUnviewedVacanciesAiFilter } from '../services/vacancy-ai-filter-job.service.js';
import { runVacancyAiAnalysis } from '../services/vacancy-ai-analysis-job.service.js';
import { runVacancySearch } from '../services/vacancy-search.service.js';

/** Период опроса очереди, мс. */
const TICK_MS = 60_000;

let timer: ReturnType<typeof setInterval> | null = null;

/** Защита от наложения запусков, если предыдущая задача ещё выполняется. */
let busy = false;

function log(message: string): void {
  process.stdout.write(`[scheduler] ${message}\n`);
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Один цикл: забрать задачу и выполнить её обработчик. */
async function tick(): Promise<void> {
  if (busy) {
    return;
  }

  busy = true;

  try {
    if (hasRunningJob()) {
      return;
    }

    const job = getNextQueuedJob();

    if (!job) {
      return;
    }

    if (!startJob(job.id)) {
      return;
    }

    log(`start job ${job.id} (${job.type})`);

    if (job.type === 'vacancy_search') {
      await runVacancySearch(job.id);
    } else if (job.type === 'vacancy_ai_filter') {
      await runUnviewedVacanciesAiFilter(job.id);
    } else if (job.type === 'vacancy_ai_analysis') {
      await runVacancyAiAnalysis(job.id);
    } else {
      log(`unknown job type: ${job.type}`);
    }

    log(`finished job ${job.id}`);
  } catch (error) {
    log(`error: ${errorMessage(error)}`);
  } finally {
    busy = false;
  }
}

/** Запускает планировщик: первый цикл сразу, далее раз в минуту. */
export function startJobScheduler(): void {
  if (timer) {
    return;
  }

  timer = setInterval(() => {
    void tick();
  }, TICK_MS);

  void tick();
}

/** Останавливает планировщик (тесты, корректное завершение процесса). */
export function stopJobScheduler(): void {
  if (!timer) {
    return;
  }

  clearInterval(timer);
  timer = null;
}
