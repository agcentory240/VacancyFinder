import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';

import { useAppDispatch, useAppSelector } from '@/app/hooks';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';

import { createResume } from '../store/resumeSlice';

interface FormState {
  name: string;
  lastName: string;
  firstName: string;
  middleName: string;
  city: string;
  age: string;
  contactWhatsapp: string;
  contactTelegram: string;
  contactEmail: string;
  contactPhone: string;
  contactMax: string;
}

const emptyForm: FormState = {
  name: '',
  lastName: '',
  firstName: '',
  middleName: '',
  city: '',
  age: '',
  contactWhatsapp: '',
  contactTelegram: '',
  contactEmail: '',
  contactPhone: '',
  contactMax: '',
};

/** Обрезает значение и превращает пустую строку в null. */
function optionalText(value: string): string | null {
  const trimmed = value.trim();

  return trimmed ? trimmed : null;
}

export function ResumeNew() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const { isCreating, createError } = useAppSelector((state) => state.resumes);

  const [form, setForm] = useState<FormState>(emptyForm);
  const [validationError, setValidationError] = useState<string | null>(null);

  function updateField(field: keyof FormState, value: string) {
    setForm((prev) => ({ ...prev, [field]: value }));
    setValidationError(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const name = form.name.trim();
    const lastName = form.lastName.trim();
    const firstName = form.firstName.trim();

    if (!name) {
      setValidationError('Укажите название резюме');
      return;
    }

    if (!lastName) {
      setValidationError('Укажите фамилию');
      return;
    }

    if (!firstName) {
      setValidationError('Укажите имя');
      return;
    }

    let age: number | undefined;

    if (form.age.trim()) {
      const parsed = Number(form.age);

      if (!Number.isInteger(parsed) || parsed < 0 || parsed > 120) {
        setValidationError('Возраст должен быть целым числом от 0 до 120');
        return;
      }

      age = parsed;
    }

    setValidationError(null);

    try {
      await dispatch(
        createResume({
          name,
          lastName,
          firstName,
          middleName: optionalText(form.middleName),
          city: optionalText(form.city),
          ...(age !== undefined ? { age } : {}),
          contactWhatsapp: optionalText(form.contactWhatsapp),
          contactTelegram: optionalText(form.contactTelegram),
          contactEmail: optionalText(form.contactEmail),
          contactPhone: optionalText(form.contactPhone),
          contactMax: optionalText(form.contactMax),
        }),
      ).unwrap();
      toast.success('Резюме сохранено');
      navigate('/resume/list');
    } catch {
      // Текст ошибки уже лежит в сторе: state.resumes.createError.
    }
  }

  const formError = validationError ?? createError;

  return (
    <section className="space-y-6 p-6">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">Новое резюме</h1>
        <p className="text-sm text-muted-foreground">
          Заполните название, фамилию и имя. Остальные данные можно добавить позже.
        </p>
      </div>

      <form
        className="max-w-2xl space-y-4 rounded-xl border bg-card p-4 shadow-xs"
        onSubmit={(event) => void handleSubmit(event)}
        noValidate
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2 sm:col-span-2">
            <label className="text-sm font-medium" htmlFor="resume-name">
              Название резюме <span className="text-destructive">*</span>
            </label>
            <Input
              id="resume-name"
              name="name"
              value={form.name}
              required
              autoComplete="off"
              placeholder="Например: Senior Frontend Developer"
              onChange={(event) => updateField('name', event.target.value)}
            />
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium" htmlFor="resume-last-name">
              Фамилия <span className="text-destructive">*</span>
            </label>
            <Input
              id="resume-last-name"
              name="lastName"
              value={form.lastName}
              required
              autoComplete="family-name"
              onChange={(event) => updateField('lastName', event.target.value)}
            />
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium" htmlFor="resume-first-name">
              Имя <span className="text-destructive">*</span>
            </label>
            <Input
              id="resume-first-name"
              name="firstName"
              value={form.firstName}
              required
              autoComplete="given-name"
              onChange={(event) => updateField('firstName', event.target.value)}
            />
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium" htmlFor="resume-middle-name">
              Отчество
            </label>
            <Input
              id="resume-middle-name"
              name="middleName"
              value={form.middleName}
              autoComplete="additional-name"
              onChange={(event) => updateField('middleName', event.target.value)}
            />
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium" htmlFor="resume-city">
              Город
            </label>
            <Input
              id="resume-city"
              name="city"
              value={form.city}
              autoComplete="address-level2"
              onChange={(event) => updateField('city', event.target.value)}
            />
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium" htmlFor="resume-age">
              Возраст
            </label>
            <Input
              id="resume-age"
              name="age"
              type="number"
              min={0}
              max={120}
              step={1}
              value={form.age}
              onChange={(event) => updateField('age', event.target.value)}
            />
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium" htmlFor="resume-contact-whatsapp">
              WhatsApp
            </label>
            <Input
              id="resume-contact-whatsapp"
              name="contactWhatsapp"
              value={form.contactWhatsapp}
              autoComplete="off"
              onChange={(event) => updateField('contactWhatsapp', event.target.value)}
            />
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium" htmlFor="resume-contact-telegram">
              Telegram
            </label>
            <Input
              id="resume-contact-telegram"
              name="contactTelegram"
              value={form.contactTelegram}
              autoComplete="off"
              onChange={(event) => updateField('contactTelegram', event.target.value)}
            />
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium" htmlFor="resume-contact-email">
              Почта
            </label>
            <Input
              id="resume-contact-email"
              name="contactEmail"
              type="email"
              value={form.contactEmail}
              autoComplete="email"
              onChange={(event) => updateField('contactEmail', event.target.value)}
            />
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium" htmlFor="resume-contact-phone">
              Телефон
            </label>
            <Input
              id="resume-contact-phone"
              name="contactPhone"
              type="tel"
              value={form.contactPhone}
              autoComplete="tel"
              onChange={(event) => updateField('contactPhone', event.target.value)}
            />
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium" htmlFor="resume-contact-max">
              MAX
            </label>
            <Input
              id="resume-contact-max"
              name="contactMax"
              value={form.contactMax}
              autoComplete="off"
              onChange={(event) => updateField('contactMax', event.target.value)}
            />
          </div>
        </div>

        {formError ? <p className="text-sm text-destructive">{formError}</p> : null}

        <div className="flex items-center gap-3">
          <Button type="submit" disabled={isCreating}>
            {isCreating ? 'Сохранение…' : 'Сохранить'}
          </Button>
          <Button
            type="button"
            variant="ghost"
            disabled={isCreating}
            onClick={() => navigate('/resume/list')}
          >
            Отмена
          </Button>
        </div>
      </form>
    </section>
  );
}
