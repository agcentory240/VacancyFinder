import { afterAll, beforeAll, describe, expect, it } from 'vitest';

process.env.DB_PATH = ':memory:';

const { migrate } = await import('../migrate.js');
const { closeDb, getDb } = await import('../client.js');
const { createResume, duplicateResume, getResumeById, setResumeArchive } = await import(
  './resume.repository.js'
);

beforeAll(() => {
  migrate();
});

afterAll(() => {
  closeDb();
});

/** Заполняет все связанные таблицы резюме одной записью. */
function seedChildRows(resumeId: number): void {
  const db = getDb();

  db.prepare('INSERT INTO resume_languages (resume_id, language, level) VALUES (?, ?, ?)').run(
    resumeId,
    'Английский',
    'C1',
  );
  db.prepare(
    'INSERT INTO resume_educations (resume_id, name, specialty, level, graduation_year) VALUES (?, ?, ?, ?, ?)',
  ).run(resumeId, 'МГУ', 'Прикладная математика', 'HIGHER', 2015);
  db.prepare(
    'INSERT INTO resume_courses (resume_id, name, organization, specialty, graduation_year) VALUES (?, ?, ?, ?, ?)',
  ).run(resumeId, 'Node.js', 'OTUS', 'Backend', 2022);
  db.prepare('INSERT INTO resume_skills (resume_id, name) VALUES (?, ?)').run(resumeId, 'TypeScript');
  db.prepare(
    'INSERT INTO resume_projects (resume_id, name, url, description, stack, role, ai_description) VALUES (?, ?, ?, ?, ?, ?, ?)',
  ).run(
    resumeId,
    'VacancyFinder',
    'https://example.com',
    'Система поиска вакансий',
    'TypeScript, Node.js',
    'Автор',
    'Расширенное описание',
  );
  db.prepare(
    `INSERT INTO resume_experiences (
       resume_id, position, company, title, start_month, start_year,
       end_month, end_year, responsibilities, achievements, ai_description, stack
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    resumeId,
    'Backend',
    'ООО Ромашка',
    'Backend-разработчик',
    1,
    2020,
    12,
    2023,
    'Разработка API',
    'Ускорил отчёты',
    'AI-описание',
    'Node.js, SQL',
  );
}

/** Возвращает строки связанной таблицы без служебных id. */
function childRows(table: string, resumeId: number): unknown[] {
  return getDb()
    .prepare(`SELECT * FROM ${table} WHERE resume_id = ? ORDER BY id`)
    .all(resumeId);
}

describe('duplicateResume', () => {
  it('copies the resume and all related tables into a new active record', () => {
    const source = createResume({
      name: 'Backend Node.js',
      lastName: 'Иванов',
      firstName: 'Иван',
      middleName: 'Иванович',
      city: 'Москва',
      age: 32,
      contactTelegram: '@ivan',
    });

    seedChildRows(source.id);
    setResumeArchive(source.id, true);

    const copy = duplicateResume(source.id);

    expect(copy).not.toBeNull();
    expect(copy?.id).not.toBe(source.id);
    expect(copy?.name).toMatch(/^Backend Node\.js \(Копия от \d{2}\.\d{2}\.\d{4} \d{2}:\d{2}\)$/);
    expect(copy?.lastName).toBe('Иванов');
    expect(copy?.firstName).toBe('Иван');
    expect(copy?.middleName).toBe('Иванович');
    expect(copy?.city).toBe('Москва');
    expect(copy?.age).toBe(32);
    expect(copy?.contactTelegram).toBe('@ivan');
    expect(copy?.archive).toBe(false);

    const copyId = copy?.id ?? 0;

    for (const table of [
      'resume_languages',
      'resume_educations',
      'resume_courses',
      'resume_skills',
      'resume_projects',
      'resume_experiences',
    ]) {
      expect(childRows(table, copyId)).toHaveLength(1);
    }

    const sourceLanguages = childRows('resume_languages', source.id) as Array<{
      language: string;
      level: string;
    }>;
    const copyLanguages = childRows('resume_languages', copyId) as Array<{
      language: string;
      level: string;
    }>;

    expect(copyLanguages[0]?.language).toBe(sourceLanguages[0]?.language);
    expect(copyLanguages[0]?.level).toBe(sourceLanguages[0]?.level);

    const sourceExperiences = childRows('resume_experiences', source.id) as Array<{
      company: string;
      ai_description: string | null;
    }>;
    const copyExperiences = childRows('resume_experiences', copyId) as Array<{
      company: string;
      ai_description: string | null;
    }>;

    expect(copyExperiences[0]?.company).toBe(sourceExperiences[0]?.company);
    expect(copyExperiences[0]?.ai_description).toBe(sourceExperiences[0]?.ai_description);
  });

  it('returns null for a missing resume', () => {
    expect(duplicateResume(999_999)).toBeNull();
  });

  it('does not modify the source resume', () => {
    const source = createResume({ name: 'QA', lastName: 'Петров', firstName: 'Пётр', city: 'Казань' });
    seedChildRows(source.id);

    duplicateResume(source.id);

    const found = getResumeById(source.id);

    expect(found?.name).toBe('QA');
    expect(childRows('resume_skills', source.id)).toHaveLength(1);
  });
});
