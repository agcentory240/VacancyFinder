import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  getResumeById: vi.fn(),
  getVacancyResponseContext: vi.fn(),
  listResumeSkills: vi.fn(),
  listResumeExperiences: vi.fn(),
  listResumeEducations: vi.fn(),
  listResumeCourses: vi.fn(),
  chat: vi.fn(),
}));

vi.mock('../db/repositories/resume.repository.js', () => ({
  getResumeById: mocks.getResumeById,
}));

vi.mock('../db/repositories/vacancy.repository.js', () => ({
  getVacancyResponseContext: mocks.getVacancyResponseContext,
}));

vi.mock('../db/repositories/resume-skill.repository.js', () => ({
  listResumeSkills: mocks.listResumeSkills,
}));

vi.mock('../db/repositories/resume-experience.repository.js', () => ({
  listResumeExperiences: mocks.listResumeExperiences,
}));

vi.mock('../db/repositories/resume-education.repository.js', () => ({
  listResumeEducations: mocks.listResumeEducations,
}));

vi.mock('../db/repositories/resume-course.repository.js', () => ({
  listResumeCourses: mocks.listResumeCourses,
}));

vi.mock('./ai.service.js', () => ({
  chat: mocks.chat,
}));

import { generateVacancyResponse } from './vacancy-response.service.js';

const RESUME = {
  id: 7,
  name: 'Основное',
  lastName: 'Иванов',
  firstName: 'Иван',
  middleName: 'Иванович',
  position: 'Frontend-разработчик',
  specializations: 'Ionic, Angular',
  about: 'Опыт разработки мобильных приложений.',
  city: 'Москва',
  age: 30,
  contactWhatsapp: null,
  contactTelegram: '@ivan',
  contactEmail: 'ivan@example.com',
  contactPhone: '+7 900 123-45-67',
  contactMax: null,
  archive: false,
  hhSearchQuery: null,
  searchPhrases: [],
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.listResumeSkills.mockReturnValue([{ id: 1, resumeId: 7, name: 'TypeScript' }]);
  mocks.listResumeExperiences.mockReturnValue([]);
  mocks.listResumeEducations.mockReturnValue([]);
  mocks.listResumeCourses.mockReturnValue([]);
});

describe('generateVacancyResponse', () => {
  it('returns resume_not_found when resume is missing', async () => {
    mocks.getResumeById.mockReturnValue(null);

    const outcome = await generateVacancyResponse({ vacancyId: '1', resumeId: 7 });

    expect(outcome).toEqual({ status: 'resume_not_found' });
    expect(mocks.chat).not.toHaveBeenCalled();
  });

  it('returns vacancy_not_found when vacancy is missing', async () => {
    mocks.getResumeById.mockReturnValue(RESUME);
    mocks.getVacancyResponseContext.mockReturnValue(null);

    const outcome = await generateVacancyResponse({ vacancyId: '1', resumeId: 7 });

    expect(outcome).toEqual({ status: 'vacancy_not_found' });
    expect(mocks.chat).not.toHaveBeenCalled();
  });

  it('returns no_full_text when vacancy text is empty', async () => {
    mocks.getResumeById.mockReturnValue(RESUME);
    mocks.getVacancyResponseContext.mockReturnValue({
      id: '1',
      name: 'Вакансия',
      company: 'Компания',
      description: 'Краткое описание',
      fullText: '   ',
    });

    const outcome = await generateVacancyResponse({ vacancyId: '1', resumeId: 7 });

    expect(outcome).toEqual({ status: 'no_full_text' });
    expect(mocks.chat).not.toHaveBeenCalled();
  });

  it('generates text and passes resume contacts and full text to the model', async () => {
    mocks.getResumeById.mockReturnValue(RESUME);
    mocks.getVacancyResponseContext.mockReturnValue({
      id: '1',
      name: 'Frontend Developer',
      company: 'Acme',
      description: null,
      fullText: 'Требуется Ionic и Angular.',
    });
    mocks.chat.mockResolvedValue({ content: 'Здравствуйте! Готов обсудить вакансию.' });

    const outcome = await generateVacancyResponse({ vacancyId: '1', resumeId: 7 });

    expect(outcome).toEqual({
      status: 'ok',
      text: 'Здравствуйте! Готов обсудить вакансию.',
    });

    const messages = mocks.chat.mock.calls[0]?.[0] as Array<{ role: string; content: string }>;
    const userContent = messages.find((message) => message.role === 'user')?.content ?? '';

    expect(userContent).toContain('Иванов Иван Иванович');
    expect(userContent).toContain('Telegram: @ivan');
    expect(userContent).toContain('Телефон: +7 900 123-45-67');
    expect(userContent).toContain('Email: ivan@example.com');
    expect(userContent).toContain('Требуется Ionic и Angular.');
  });

  it('strips code fences from the model response', async () => {
    mocks.getResumeById.mockReturnValue(RESUME);
    mocks.getVacancyResponseContext.mockReturnValue({
      id: '1',
      name: 'Frontend Developer',
      company: null,
      description: null,
      fullText: 'Текст вакансии',
    });
    mocks.chat.mockResolvedValue({ content: '```\nЗдравствуйте!\nС уважением, Иванов.\n```' });

    const outcome = await generateVacancyResponse({ vacancyId: '1', resumeId: 7 });

    expect(outcome).toEqual({
      status: 'ok',
      text: 'Здравствуйте!\nС уважением, Иванов.',
    });
  });

  it('throws when the model returns an empty text', async () => {
    mocks.getResumeById.mockReturnValue(RESUME);
    mocks.getVacancyResponseContext.mockReturnValue({
      id: '1',
      name: 'Frontend Developer',
      company: null,
      description: null,
      fullText: 'Текст вакансии',
    });
    mocks.chat.mockResolvedValue({ content: '   ' });

    await expect(generateVacancyResponse({ vacancyId: '1', resumeId: 7 })).rejects.toThrow();
  });
});
