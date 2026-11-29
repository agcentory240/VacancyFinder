// CSS-селекторы страницы поиска вакансий hh.ru.
// Селекторы хранятся только здесь; в бизнес-логике их быть не должно
// (см. docs/HH-PARSING.md, раздел 3.3).
export const HH_SERP_SELECTORS = {
  /** Контейнер выдачи вакансий. */
  content: '.vacancy-serp-content',
  /** Карточка вакансии в выдаче. */
  item: 'article[data-qa="vacancy-serp__vacancy"]',
  /** Ссылка на страницу вакансии. */
  title: '[data-qa="serp-item__title"]',
  /** Текст названия вакансии. */
  titleText: '[data-qa="serp-item__title-text"]',
  /** Название работодателя. */
  company: '[data-qa="vacancy-serp__vacancy-employer-text"]',
  /** Снаппет «обязанности». */
  responsibility: '[data-qa="vacancy-serp__vacancy_snippet_responsibility"]',
  /** Снаппет «требования». */
  requirement: '[data-qa="vacancy-serp__vacancy_snippet_requirement"]',
} as const;

/** CSS-селекторы страницы карточки вакансии hh.ru. */
export const HH_VACANCY_SELECTORS = {
  /** Блок с полным описанием вакансии. */
  description: '.vacancy-description, [data-qa="vacancy-description"]',
} as const;
