import type { ResumeListItem, ResumeUpdateInput } from '@shared';
import { useState, type FormEvent } from 'react';
import { useParams } from 'react-router-dom';
import { toast } from 'sonner';

import { useAppDispatch, useAppSelector } from '@/app/hooks';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';

import { clearProfileError, updateResumeProfile } from '../../store/resumeSlice';

interface ProfileDraft {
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

function toDraft(resume: ResumeListItem | null): ProfileDraft {
  const age = resume?.age ?? null;

  return {
    lastName: resume?.lastName ?? '',
    firstName: resume?.firstName ?? '',
    middleName: resume?.middleName ?? '',
    city: resume?.city ?? '',
    age: age === null ? '' : String(age),
    contactWhatsapp: resume?.contactWhatsapp ?? '',
    contactTelegram: resume?.contactTelegram ?? '',
    contactEmail: resume?.contactEmail ?? '',
    contactPhone: resume?.contactPhone ?? '',
    contactMax: resume?.contactMax ?? '',
  };
}

/** Обрезает значение и превращает пустую строку в null. */
function optionalText(value: string): string | null {
  const trimmed = value.trim();

  return trimmed ? trimmed : null;
}

/** Собирает PATCH только из полей, которые отличаются от текущих значений. */
function buildPatch(resume: ResumeListItem, draft: ProfileDraft): ResumeUpdateInput {
  const patch: ResumeUpdateInput = {};

  const lastName = draft.lastName.trim();
  const firstName = draft.firstName.trim();

  if (lastName !== resume.lastName) {
    patch.lastName = lastName;
  }

  if (firstName !== resume.firstName) {
    patch.firstName = firstName;
  }

  const middleName = optionalText(draft.middleName);

  if (middleName !== resume.middleName) {
    patch.middleName = middleName;
  }

  const city = optionalText(draft.city);

  if (city !== resume.city) {
    patch.city = city;
  }

  const age = draft.age.trim() ? Number(draft.age) : null;

  if (age !== resume.age) {
    patch.age = age;
  }

  const contactWhatsapp = optionalText(draft.contactWhatsapp);

  if (contactWhatsapp !== resume.contactWhatsapp) {
    patch.contactWhatsapp = contactWhatsapp;
  }

  const contactTelegram = optionalText(draft.contactTelegram);

  if (contactTelegram !== resume.contactTelegram) {
    patch.contactTelegram = contactTelegram;
  }

  const contactEmail = optionalText(draft.contactEmail);

  if (contactEmail !== resume.contactEmail) {
    patch.contactEmail = contactEmail;
  }

  const contactPhone = optionalText(draft.contactPhone);

  if (contactPhone !== resume.contactPhone) {
    patch.contactPhone = contactPhone;
  }

  const contactMax = optionalText(draft.contactMax);

  if (contactMax !== resume.contactMax) {
    patch.contactMax = contactMax;
  }

  return patch;
}

function displayValue(value: string | number | null): string {
  return value === null || value === '' ? '—' : String(value);
}

export function ResumePersonalTab() {
  const { id } = useParams<{ id: string }>();
  const dispatch = useAppDispatch();
  const { detail, isSavingProfile, profileError } = useAppSelector((state) => state.resumes);

  const resumeId = Number(id);
  const resume = detail && detail.id === resumeId ? detail : null;

  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState<ProfileDraft>(() => toDraft(null));
  const [validationError, setValidationError] = useState<string | null>(null);

  function startEditing() {
    setDraft(toDraft(resume));
    setValidationError(null);
    dispatch(clearProfileError());
    setIsEditing(true);
  }

  function cancelEditing() {
    setIsEditing(false);
    setValidationError(null);
  }

  function updateField(field: keyof ProfileDraft, value: string) {
    setDraft((prev) => ({ ...prev, [field]: value }));
    setValidationError(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!resume) {
      return;
    }

    if (!draft.lastName.trim()) {
      setValidationError('Укажите фамилию');
      return;
    }

    if (!draft.firstName.trim()) {
      setValidationError('Укажите имя');
      return;
    }

    if (draft.age.trim()) {
      const age = Number(draft.age);

      if (!Number.isInteger(age) || age < 0 || age > 120) {
        setValidationError('Возраст должен быть целым числом от 0 до 120');
        return;
      }
    }

    setValidationError(null);

    const patch = buildPatch(resume, draft);

    if (Object.keys(patch).length === 0) {
      setIsEditing(false);
      return;
    }

    try {
      await dispatch(updateResumeProfile({ id: resume.id, input: patch })).unwrap();
      toast.success('Данные резюме обновлены');
      setIsEditing(false);
    } catch {
      // Текст ошибки уже в state.resumes.profileError.
    }
  }

  const formError = validationError ?? profileError;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium">Персональные данные</p>
        {isEditing ? null : (
          <Button type="button" size="sm" variant="outline" onClick={startEditing}>
            Изменить
          </Button>
        )}
      </div>

      {isEditing ? (
        <form className="space-y-3" onSubmit={(event) => void handleSubmit(event)} noValidate>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <label className="text-sm font-medium" htmlFor="profile-last-name">
                Фамилия <span className="text-destructive">*</span>
              </label>
              <Input
                id="profile-last-name"
                name="lastName"
                value={draft.lastName}
                required
                autoComplete="family-name"
                disabled={isSavingProfile}
                onChange={(event) => updateField('lastName', event.target.value)}
              />
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium" htmlFor="profile-first-name">
                Имя <span className="text-destructive">*</span>
              </label>
              <Input
                id="profile-first-name"
                name="firstName"
                value={draft.firstName}
                required
                autoComplete="given-name"
                disabled={isSavingProfile}
                onChange={(event) => updateField('firstName', event.target.value)}
              />
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium" htmlFor="profile-middle-name">
                Отчество
              </label>
              <Input
                id="profile-middle-name"
                name="middleName"
                value={draft.middleName}
                autoComplete="additional-name"
                disabled={isSavingProfile}
                onChange={(event) => updateField('middleName', event.target.value)}
              />
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium" htmlFor="profile-city">
                Город
              </label>
              <Input
                id="profile-city"
                name="city"
                value={draft.city}
                autoComplete="address-level2"
                disabled={isSavingProfile}
                onChange={(event) => updateField('city', event.target.value)}
              />
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium" htmlFor="profile-age">
                Возраст
              </label>
              <Input
                id="profile-age"
                name="age"
                type="number"
                min={0}
                max={120}
                step={1}
                value={draft.age}
                disabled={isSavingProfile}
                onChange={(event) => updateField('age', event.target.value)}
              />
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium" htmlFor="profile-contact-whatsapp">
                WhatsApp
              </label>
              <Input
                id="profile-contact-whatsapp"
                name="contactWhatsapp"
                value={draft.contactWhatsapp}
                disabled={isSavingProfile}
                onChange={(event) => updateField('contactWhatsapp', event.target.value)}
              />
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium" htmlFor="profile-contact-telegram">
                Telegram
              </label>
              <Input
                id="profile-contact-telegram"
                name="contactTelegram"
                value={draft.contactTelegram}
                disabled={isSavingProfile}
                onChange={(event) => updateField('contactTelegram', event.target.value)}
              />
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium" htmlFor="profile-contact-email">
                Почта
              </label>
              <Input
                id="profile-contact-email"
                name="contactEmail"
                type="email"
                value={draft.contactEmail}
                autoComplete="email"
                disabled={isSavingProfile}
                onChange={(event) => updateField('contactEmail', event.target.value)}
              />
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium" htmlFor="profile-contact-phone">
                Телефон
              </label>
              <Input
                id="profile-contact-phone"
                name="contactPhone"
                type="tel"
                value={draft.contactPhone}
                autoComplete="tel"
                disabled={isSavingProfile}
                onChange={(event) => updateField('contactPhone', event.target.value)}
              />
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium" htmlFor="profile-contact-max">
                MAX
              </label>
              <Input
                id="profile-contact-max"
                name="contactMax"
                value={draft.contactMax}
                disabled={isSavingProfile}
                onChange={(event) => updateField('contactMax', event.target.value)}
              />
            </div>
          </div>

          {formError ? <p className="text-sm text-destructive">{formError}</p> : null}

          <div className="flex items-center gap-2">
            <Button type="submit" size="sm" disabled={isSavingProfile}>
              {isSavingProfile ? 'Сохранение…' : 'Сохранить'}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={isSavingProfile}
              onClick={cancelEditing}
            >
              Отмена
            </Button>
          </div>
        </form>
      ) : (
        <dl className="grid gap-2 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs text-muted-foreground">Фамилия</dt>
            <dd>{displayValue(resume?.lastName ?? null)}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Имя</dt>
            <dd>{displayValue(resume?.firstName ?? null)}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Отчество</dt>
            <dd>{displayValue(resume?.middleName ?? null)}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Город</dt>
            <dd>{displayValue(resume?.city ?? null)}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Возраст</dt>
            <dd>{displayValue(resume?.age ?? null)}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">WhatsApp</dt>
            <dd>{displayValue(resume?.contactWhatsapp ?? null)}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Telegram</dt>
            <dd>{displayValue(resume?.contactTelegram ?? null)}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Почта</dt>
            <dd>{displayValue(resume?.contactEmail ?? null)}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Телефон</dt>
            <dd>{displayValue(resume?.contactPhone ?? null)}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">MAX</dt>
            <dd>{displayValue(resume?.contactMax ?? null)}</dd>
          </div>
        </dl>
      )}
    </div>
  );
}
