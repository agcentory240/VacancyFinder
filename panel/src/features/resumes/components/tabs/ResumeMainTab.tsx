import type { ResumeListItem, ResumeUpdateInput } from '@shared';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useParams } from 'react-router-dom';
import { toast } from 'sonner';

import { useAppDispatch, useAppSelector } from '@/app/hooks';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';

import {
  clearArchiveError,
  clearProfileError,
  clearUpdateError,
  updateResumeArchive,
  updateResumeName,
  updateResumeProfile,
} from '../../store/resumeSlice';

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
  return {
    lastName: resume?.lastName ?? '',
    firstName: resume?.firstName ?? '',
    middleName: resume?.middleName ?? '',
    city: resume?.city ?? '',
    age: resume?.age !== null && resume?.age !== undefined ? String(resume.age) : '',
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

export function ResumeMainTab() {
  const { id } = useParams<{ id: string }>();
  const dispatch = useAppDispatch();
  const { detail, isUpdating, updateError, isArchiving, archiveError, isSavingProfile, profileError } =
    useAppSelector((state) => state.resumes);

  const resumeId = Number(id);
  const resume = detail && detail.id === resumeId ? detail : null;

  const [isEditing, setIsEditing] = useState(false);
  const [draftName, setDraftName] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);
  /** Название, ожидающее подтверждения в диалоге. */
  const [pendingName, setPendingName] = useState<string | null>(null);
  /** Целевой статус архива, ожидающий подтверждения в диалоге. */
  const [pendingArchive, setPendingArchive] = useState<boolean | null>(null);

  const [isProfileEditing, setIsProfileEditing] = useState(false);
  const [profileDraft, setProfileDraft] = useState<ProfileDraft>(() => toDraft(null));
  const [profileValidationError, setProfileValidationError] = useState<string | null>(null);

  const dialogRef = useRef<HTMLDialogElement>(null);
  const archiveDialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;

    if (!dialog) {
      return;
    }

    if (pendingName && !dialog.open) {
      dialog.showModal();
    } else if (!pendingName && dialog.open) {
      dialog.close();
    }
  }, [pendingName]);

  useEffect(() => {
    const dialog = archiveDialogRef.current;

    if (!dialog) {
      return;
    }

    if (pendingArchive !== null && !dialog.open) {
      dialog.showModal();
    } else if (pendingArchive === null && dialog.open) {
      dialog.close();
    }
  }, [pendingArchive]);

  function startEditing() {
    setDraftName(resume?.name ?? '');
    setValidationError(null);
    dispatch(clearUpdateError());
    setIsEditing(true);
  }

  function cancelEditing() {
    setIsEditing(false);
    setValidationError(null);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!resume) {
      return;
    }

    const nextName = draftName.trim();

    if (!nextName) {
      setValidationError('Укажите название резюме');
      return;
    }

    setValidationError(null);

    if (nextName === resume.name) {
      setIsEditing(false);
      return;
    }

    setPendingName(nextName);
  }

  async function handleConfirm() {
    if (!resume || !pendingName) {
      return;
    }

    try {
      await dispatch(
        updateResumeName({ id: resume.id, input: { name: pendingName } }),
      ).unwrap();
      toast.success('Название резюме обновлено');
      setPendingName(null);
      setIsEditing(false);
    } catch {
      // Текст ошибки уже в state.resumes.updateError.
      setPendingName(null);
    }
  }

  async function handleArchiveConfirm() {
    if (!resume || pendingArchive === null) {
      return;
    }

    try {
      await dispatch(
        updateResumeArchive({ id: resume.id, input: { archive: pendingArchive } }),
      ).unwrap();
      toast.success(
        pendingArchive ? 'Резюме отправлено в архив' : 'Резюме возвращено из архива',
      );
      setPendingArchive(null);
    } catch {
      // Текст ошибки уже в state.resumes.archiveError.
      setPendingArchive(null);
    }
  }

  function startProfileEditing() {
    setProfileDraft(toDraft(resume));
    setProfileValidationError(null);
    dispatch(clearProfileError());
    setIsProfileEditing(true);
  }

  function cancelProfileEditing() {
    setIsProfileEditing(false);
    setProfileValidationError(null);
  }

  function updateProfileField(field: keyof ProfileDraft, value: string) {
    setProfileDraft((prev) => ({ ...prev, [field]: value }));
    setProfileValidationError(null);
  }

  async function handleProfileSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!resume) {
      return;
    }

    if (!profileDraft.lastName.trim()) {
      setProfileValidationError('Укажите фамилию');
      return;
    }

    if (!profileDraft.firstName.trim()) {
      setProfileValidationError('Укажите имя');
      return;
    }

    if (profileDraft.age.trim()) {
      const age = Number(profileDraft.age);

      if (!Number.isInteger(age) || age < 0 || age > 120) {
        setProfileValidationError('Возраст должен быть целым числом от 0 до 120');
        return;
      }
    }

    setProfileValidationError(null);

    const patch = buildPatch(resume, profileDraft);

    if (Object.keys(patch).length === 0) {
      setIsProfileEditing(false);
      return;
    }

    try {
      await dispatch(updateResumeProfile({ id: resume.id, input: patch })).unwrap();
      toast.success('Данные резюме обновлены');
      setIsProfileEditing(false);
    } catch {
      // Текст ошибки уже в state.resumes.profileError.
    }
  }

  const nameError = validationError ?? updateError;
  const profileFormError = profileValidationError ?? profileError;

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <p className="text-sm font-medium">Название резюме</p>

        {isEditing ? (
          <form
            className="max-w-xl space-y-2"
            onSubmit={handleSubmit}
            noValidate
          >
            <Input
              id="resume-name"
              name="name"
              value={draftName}
              autoFocus
              autoComplete="off"
              placeholder="Например: Senior Frontend Developer"
              aria-invalid={Boolean(nameError)}
              aria-describedby={nameError ? 'resume-name-error' : undefined}
              disabled={isUpdating}
              onChange={(event) => {
                setDraftName(event.target.value);
                setValidationError(null);
              }}
            />
            {nameError ? (
              <p id="resume-name-error" className="text-sm text-destructive">
                {nameError}
              </p>
            ) : null}
            <div className="flex items-center gap-2">
              <Button type="submit" size="sm" disabled={isUpdating}>
                {isUpdating ? 'Сохранение…' : 'Сохранить'}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={isUpdating}
                onClick={cancelEditing}
              >
                Отмена
              </Button>
            </div>
          </form>
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-sm">{resume?.name ?? '—'}</span>
            <Button type="button" size="sm" variant="outline" onClick={startEditing}>
              Изменить
            </Button>
          </div>
        )}
      </div>

      <div className="space-y-3 border-t pt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-medium">Персональные данные</p>
          {isProfileEditing ? null : (
            <Button type="button" size="sm" variant="outline" onClick={startProfileEditing}>
              Изменить
            </Button>
          )}
        </div>

        {isProfileEditing ? (
          <form className="space-y-3" onSubmit={(event) => void handleProfileSubmit(event)} noValidate>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-2">
                <label className="text-sm font-medium" htmlFor="profile-last-name">
                  Фамилия <span className="text-destructive">*</span>
                </label>
                <Input
                  id="profile-last-name"
                  name="lastName"
                  value={profileDraft.lastName}
                  required
                  autoComplete="family-name"
                  disabled={isSavingProfile}
                  onChange={(event) => updateProfileField('lastName', event.target.value)}
                />
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium" htmlFor="profile-first-name">
                  Имя <span className="text-destructive">*</span>
                </label>
                <Input
                  id="profile-first-name"
                  name="firstName"
                  value={profileDraft.firstName}
                  required
                  autoComplete="given-name"
                  disabled={isSavingProfile}
                  onChange={(event) => updateProfileField('firstName', event.target.value)}
                />
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium" htmlFor="profile-middle-name">
                  Отчество
                </label>
                <Input
                  id="profile-middle-name"
                  name="middleName"
                  value={profileDraft.middleName}
                  autoComplete="additional-name"
                  disabled={isSavingProfile}
                  onChange={(event) => updateProfileField('middleName', event.target.value)}
                />
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium" htmlFor="profile-city">
                  Город
                </label>
                <Input
                  id="profile-city"
                  name="city"
                  value={profileDraft.city}
                  autoComplete="address-level2"
                  disabled={isSavingProfile}
                  onChange={(event) => updateProfileField('city', event.target.value)}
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
                  value={profileDraft.age}
                  disabled={isSavingProfile}
                  onChange={(event) => updateProfileField('age', event.target.value)}
                />
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium" htmlFor="profile-contact-whatsapp">
                  WhatsApp
                </label>
                <Input
                  id="profile-contact-whatsapp"
                  name="contactWhatsapp"
                  value={profileDraft.contactWhatsapp}
                  disabled={isSavingProfile}
                  onChange={(event) => updateProfileField('contactWhatsapp', event.target.value)}
                />
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium" htmlFor="profile-contact-telegram">
                  Telegram
                </label>
                <Input
                  id="profile-contact-telegram"
                  name="contactTelegram"
                  value={profileDraft.contactTelegram}
                  disabled={isSavingProfile}
                  onChange={(event) => updateProfileField('contactTelegram', event.target.value)}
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
                  value={profileDraft.contactEmail}
                  autoComplete="email"
                  disabled={isSavingProfile}
                  onChange={(event) => updateProfileField('contactEmail', event.target.value)}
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
                  value={profileDraft.contactPhone}
                  autoComplete="tel"
                  disabled={isSavingProfile}
                  onChange={(event) => updateProfileField('contactPhone', event.target.value)}
                />
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium" htmlFor="profile-contact-max">
                  MAX
                </label>
                <Input
                  id="profile-contact-max"
                  name="contactMax"
                  value={profileDraft.contactMax}
                  disabled={isSavingProfile}
                  onChange={(event) => updateProfileField('contactMax', event.target.value)}
                />
              </div>
            </div>

            {profileFormError ? (
              <p className="text-sm text-destructive">{profileFormError}</p>
            ) : null}

            <div className="flex items-center gap-2">
              <Button type="submit" size="sm" disabled={isSavingProfile}>
                {isSavingProfile ? 'Сохранение…' : 'Сохранить'}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={isSavingProfile}
                onClick={cancelProfileEditing}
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

      <div className="space-y-2 border-t pt-4">
        <p className="text-sm font-medium">Архив</p>
        <p className="text-xs text-muted-foreground">
          {resume?.archive ? 'Резюме находится в архиве.' : 'Резюме активно.'}
        </p>
        <Button
          type="button"
          size="sm"
          variant={resume?.archive ? 'outline' : 'destructive'}
          disabled={isArchiving || !resume}
          onClick={() => {
            dispatch(clearArchiveError());
            setPendingArchive(!(resume?.archive ?? false));
          }}
        >
          {isArchiving
            ? 'Сохранение…'
            : resume?.archive
              ? 'Вернуть из архива'
              : 'Отправить в архив'}
        </Button>
        {archiveError ? <p className="text-sm text-destructive">{archiveError}</p> : null}
      </div>

      <dialog
        ref={dialogRef}
        aria-labelledby="resume-rename-title"
        className="m-auto w-full max-w-md rounded-xl border bg-card p-4 text-card-foreground shadow-lg backdrop:bg-black/50"
        onCancel={() => setPendingName(null)}
        onClose={() => setPendingName(null)}
      >
        <div className="space-y-3">
          <h2 id="resume-rename-title" className="text-base font-semibold">
            Изменить название резюме?
          </h2>
          <div className="space-y-1 text-sm text-muted-foreground">
            <p>
              Было: <span className="text-foreground">{resume?.name}</span>
            </p>
            <p>
              Станет: <span className="text-foreground">{pendingName}</span>
            </p>
          </div>
          <div className="flex items-center justify-end gap-2">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setPendingName(null)}
            >
              Отмена
            </Button>
            <Button type="button" size="sm" onClick={() => void handleConfirm()}>
              Подтвердить
            </Button>
          </div>
        </div>
      </dialog>

      <dialog
        ref={archiveDialogRef}
        aria-labelledby="resume-archive-title"
        className="m-auto w-full max-w-md rounded-xl border bg-card p-4 text-card-foreground shadow-lg backdrop:bg-black/50"
        onCancel={() => setPendingArchive(null)}
        onClose={() => setPendingArchive(null)}
      >
        <div className="space-y-3">
          <h2 id="resume-archive-title" className="text-base font-semibold">
            {pendingArchive ? 'Отправить резюме в архив?' : 'Вернуть резюме из архива?'}
          </h2>
          <p className="text-sm text-muted-foreground">{resume?.name}</p>
          <div className="flex items-center justify-end gap-2">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setPendingArchive(null)}
            >
              Отмена
            </Button>
            <Button
              type="button"
              size="sm"
              variant={pendingArchive ? 'destructive' : 'default'}
              onClick={() => void handleArchiveConfirm()}
            >
              Подтвердить
            </Button>
          </div>
        </div>
      </dialog>
    </div>
  );
}
