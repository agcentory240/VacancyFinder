import { afterAll, beforeAll, describe, expect, it } from 'vitest';

process.env.DB_PATH = ':memory:';

const { migrate } = await import('../migrate.js');
const { closeDb } = await import('../client.js');
const { createResume } = await import('./resume.repository.js');
const {
  addResumeSkill,
  listResumeSkills,
  removeAllResumeSkills,
  removeResumeSkill,
  replaceResumeSkills,
} = await import('./resume-skill.repository.js');

let resumeId = 0;

beforeAll(() => {
  migrate();
  resumeId = createResume({ name: 'Skills', lastName: 'Иванов', firstName: 'Иван' }).id;
});

afterAll(() => {
  closeDb();
});

describe('resume skill repository', () => {
  it('adds a skill', () => {
    const created = addResumeSkill(resumeId, { name: 'TypeScript' });

    expect(created).toMatchObject({ resumeId, name: 'TypeScript' });
    expect(listResumeSkills(resumeId)).toHaveLength(1);
  });

  it('does not create duplicates for the same name', () => {
    const first = addResumeSkill(resumeId, { name: 'React' });
    const second = addResumeSkill(resumeId, { name: 'React' });

    expect(second.id).toBe(first.id);
    expect(listResumeSkills(resumeId).filter((item) => item.name === 'React')).toHaveLength(1);
  });

  it('removes a single skill', () => {
    const created = addResumeSkill(resumeId, { name: 'Удаляемый навык' });

    expect(removeResumeSkill(resumeId, created.id)).toBe(true);
    expect(listResumeSkills(resumeId).some((item) => item.id === created.id)).toBe(false);
    expect(removeResumeSkill(resumeId, created.id)).toBe(false);
  });

  it('does not remove a skill of another resume', () => {
    const otherResumeId = createResume({
      name: 'Other',
      lastName: 'Петров',
      firstName: 'Пётр',
    }).id;
    const created = addResumeSkill(resumeId, { name: 'Чужой навык' });

    expect(removeResumeSkill(otherResumeId, created.id)).toBe(false);
    expect(listResumeSkills(resumeId).some((item) => item.id === created.id)).toBe(true);

    removeResumeSkill(resumeId, created.id);
  });

  it('removes all skills of the resume', () => {
    expect(removeAllResumeSkills(resumeId)).toBeGreaterThan(0);
    expect(listResumeSkills(resumeId)).toHaveLength(0);
    expect(removeAllResumeSkills(resumeId)).toBe(0);
  });

  it('replaces the whole list in a single transaction', () => {
    const replaced = replaceResumeSkills(resumeId, [{ name: 'SQL' }, { name: 'Node.js' }]);

    expect(replaced.map((item) => item.name)).toEqual(['SQL', 'Node.js']);
    expect(listResumeSkills(resumeId)).toHaveLength(2);
  });

  it('rolls back replacement when a duplicate name violates the unique index', () => {
    expect(() =>
      replaceResumeSkills(resumeId, [{ name: 'Новый навык' }, { name: 'SQL' }, { name: 'SQL' }]),
    ).toThrow();

    const items = listResumeSkills(resumeId);

    expect(items).toHaveLength(2);
    expect(items[0]?.name).toBe('SQL');
  });
});
