import { afterAll, beforeAll, describe, expect, it } from 'vitest';

process.env.DB_PATH = ':memory:';

const { migrate } = await import('../migrate.js');
const { closeDb } = await import('../client.js');
const { createResume, duplicateResume, getResumeById, listResumes, setResumeArchive, updateResume } =
  await import('./resume.repository.js');
const { addResumeSearchPhrase } = await import('./resume-search-phrase.repository.js');

/** Обязательные текстовые поля резюме. */
const requiredText = {
  position: 'Backend-разработчик',
  specializations: 'Node.js, TypeScript',
  about: 'Опыт разработки серверных приложений.',
};

beforeAll(() => {
  migrate();
});

afterAll(() => {
  closeDb();
});

describe('resume repository', () => {
  it('creates a resume with all personal fields', () => {
    const created = createResume({
      name: 'Backend Node.js',
      lastName: 'Иванов',
      firstName: 'Иван',
      middleName: 'Иванович',
      ...requiredText,
      city: 'Москва',
      age: 32,
      contactWhatsapp: '+7 900 000-00-00',
      contactTelegram: '@ivan',
      contactEmail: 'ivan@example.com',
      contactPhone: '+7 900 000-00-01',
      contactMax: 'ivan_max',
    });

    expect(created).toMatchObject({
      name: 'Backend Node.js',
      lastName: 'Иванов',
      firstName: 'Иван',
      middleName: 'Иванович',
      position: 'Backend-разработчик',
      specializations: 'Node.js, TypeScript',
      about: 'Опыт разработки серверных приложений.',
      city: 'Москва',
      age: 32,
      contactWhatsapp: '+7 900 000-00-00',
      contactTelegram: '@ivan',
      contactEmail: 'ivan@example.com',
      contactPhone: '+7 900 000-00-01',
      contactMax: 'ivan_max',
      archive: false,
    });
  });

  it('fills optional fields with null when omitted', () => {
    const created = createResume({
      name: 'Frontend',
      lastName: 'Петров',
      firstName: 'Пётр',
      ...requiredText,
    });

    expect(created.middleName).toBeNull();
    expect(created.city).toBeNull();
    expect(created.age).toBeNull();
    expect(created.contactPhone).toBeNull();
  });

  it('returns new fields in the list', () => {
    const created = createResume({
      name: 'QA',
      lastName: 'Сидоров',
      firstName: 'Сидор',
      ...requiredText,
      city: 'Казань',
    });
    const found = listResumes().find((item) => item.id === created.id);

    expect(found).toBeDefined();
    expect(found?.lastName).toBe('Сидоров');
    expect(found?.firstName).toBe('Сидор');
    expect(found?.city).toBe('Казань');
  });

  it('updates only the provided fields', () => {
    const created = createResume({
      name: 'DevOps',
      lastName: 'Козлов',
      firstName: 'Кирилл',
      ...requiredText,
      city: 'Пермь',
      age: 30,
    });

    const updated = updateResume(created.id, { city: 'Тверь', contactTelegram: '@kirill' });

    expect(updated).not.toBeNull();
    expect(updated?.city).toBe('Тверь');
    expect(updated?.contactTelegram).toBe('@kirill');
    expect(updated?.lastName).toBe('Козлов');
    expect(updated?.firstName).toBe('Кирилл');
    expect(updated?.age).toBe(30);
  });

  it('updates position, specializations and about', () => {
    const created = createResume({
      name: 'Fullstack',
      lastName: 'Морозов',
      firstName: 'Максим',
      ...requiredText,
    });

    const updated = updateResume(created.id, {
      position: 'Fullstack-разработчик',
      specializations: 'React, Node.js',
      about: 'Обновлённый текст обо мне.',
    });

    expect(updated?.position).toBe('Fullstack-разработчик');
    expect(updated?.specializations).toBe('React, Node.js');
    expect(updated?.about).toBe('Обновлённый текст обо мне.');
  });

  it('clears optional fields with null', () => {
    const created = createResume({
      name: 'Analyst',
      lastName: 'Новиков',
      firstName: 'Никита',
      ...requiredText,
      middleName: 'Николаевич',
      age: 41,
    });

    const updated = updateResume(created.id, { middleName: null, age: null });

    expect(updated?.middleName).toBeNull();
    expect(updated?.age).toBeNull();
  });

  it('returns the current state for an empty patch', () => {
    const created = createResume({
      name: 'Lead',
      lastName: 'Орлов',
      firstName: 'Олег',
      ...requiredText,
    });
    const updated = updateResume(created.id, {});

    expect(updated?.id).toBe(created.id);
    expect(updated?.name).toBe('Lead');
  });

  it('returns null when updating a missing resume', () => {
    expect(updateResume(999_999, { city: 'Самара' })).toBeNull();
  });

  it('toggles archive through the shared update', () => {
    const created = createResume({
      name: 'Archived',
      lastName: 'Белов',
      firstName: 'Борис',
      ...requiredText,
    });

    const archived = setResumeArchive(created.id, true);
    expect(archived?.archive).toBe(true);
    expect(listResumes().some((item) => item.id === created.id)).toBe(false);
    expect(listResumes({ withArchive: true }).some((item) => item.id === created.id)).toBe(true);

    const restored = setResumeArchive(created.id, false);
    expect(restored?.archive).toBe(false);
    expect(getResumeById(created.id)?.archive).toBe(false);
  });

  it('returns search phrases in the list and detail card', () => {
    const created = createResume({
      name: 'With phrases',
      lastName: 'Фролов',
      firstName: 'Фёдор',
      ...requiredText,
    });

    expect(created.searchPhrases).toEqual([]);

    addResumeSearchPhrase(created.id, { phrase: 'backend разработчик' });
    addResumeSearchPhrase(created.id, { phrase: 'node.js' });

    const found = listResumes({ withArchive: true }).find((item) => item.id === created.id);

    expect(found?.searchPhrases).toEqual(['backend разработчик', 'node.js']);
    expect(getResumeById(created.id)?.searchPhrases).toEqual([
      'backend разработчик',
      'node.js',
    ]);
  });

  it('copies position, specializations and about when duplicating', () => {
    const created = createResume({
      name: 'Copy source',
      lastName: 'Титов',
      firstName: 'Тимур',
      ...requiredText,
    });

    const copy = duplicateResume(created.id);

    expect(copy).not.toBeNull();
    expect(copy?.id).not.toBe(created.id);
    expect(copy?.position).toBe(requiredText.position);
    expect(copy?.specializations).toBe(requiredText.specializations);
    expect(copy?.about).toBe(requiredText.about);
  });
});
