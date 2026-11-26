import {
  $,
  component$,
  useComputed$,
  useSignal,
  useTask$,
  useVisibleTask$,
} from '@builder.io/qwik';
import type { DocumentHead } from '@builder.io/qwik-city';
import { useLocation, useNavigate } from '@builder.io/qwik-city';

import { AuthenticatedShell } from '~/components/layout/AuthenticatedShell/AuthenticatedShell';
import { appConfig } from '~/config/app.config';
import { messages } from '~/config/messages';
import { ROUTES } from '~/config/routes';
import { academicBackgroundService } from '~/services/academic-background/academic-background.service';
import { catalogService } from '~/services/catalog/catalog.service';
import { studentService } from '~/services/student/student.service';
import type {
  SchoolOfOrigin,
  UpdateAcademicBackgroundDto,
  ViewAcademicBackground,
} from '~/types/academic-background.types';
import type { NamedCatalogItem } from '~/types/catalog.types';
import type { StudentSearchResult } from '~/types/student.types';
import {
  ActionHeader,
  Button,
  Field,
  Input,
  Panel,
  Select,
  SelectionStep,
  Toast,
} from '~/ui';
import { EditResult, EditResultRow } from '~/ui/composed/EditResult';
import { AppIcon } from '~/ui/icons';
import { normalizeError } from '~/utils/api-error';
import './edit.css';

const m = messages.students.academicBackgroundEdit;
const AVERAGE_REGEX = /^\d{1,2}(?:\.\d{1,2})?$/;

export default component$(() => {
  const nav = useNavigate();
  const location = useLocation();

  const background = useSignal<ViewAcademicBackground | null>(null);
  const loading = useSignal(true);
  const saving = useSignal(false);
  const success = useSignal(false);
  const selectionMode = useSignal(false);
  const error = useSignal('');

  const studentQuery = useSignal('');
  const studentResults = useSignal<StudentSearchResult[]>([]);
  const searchingStudents = useSignal(false);
  const noBackgroundForStudent = useSignal('');

  const schools = useSignal<SchoolOfOrigin[]>([]);
  const professionalDegrees = useSignal<NamedCatalogItem[]>([]);
  const loadingSchools = useSignal(false);
  const loadingDegrees = useSignal(true);

  const schoolOfOriginId = useSignal('');
  const professionalDegreeId = useSignal('');
  const average = useSignal('');
  const fieldError = useSignal('');

  const schoolOptions = useComputed$(() =>
    schools.value.map((school) => ({
      value: String(school.id),
      label: school.schoolName,
      description: [school.municipalityName, school.stateName]
        .filter(Boolean)
        .join(', '),
    })),
  );
  const degreeOptions = useComputed$(() =>
    professionalDegrees.value.map((degree) => ({
      value: String(degree.id),
      label: degree.name,
    })),
  );
  const averageIsValid = useComputed$(
    () => !average.value.trim() || AVERAGE_REGEX.test(average.value.trim()),
  );
  const hasChanges = useComputed$(() => {
    const current = background.value;
    if (!current) return false;

    return (
      schoolOfOriginId.value !== String(current.schoolOfOriginId ?? '') ||
      professionalDegreeId.value !==
        String(current.professionalDegreeId ?? 1) ||
      average.value.trim() !== (current.average ?? '')
    );
  });

  useVisibleTask$(async ({ track }) => {
    const idParam = track(() => location.url.searchParams.get('id'));
    const id = idParam ? Number(idParam) : 0;

    background.value = null;
    loading.value = true;
    saving.value = false;
    success.value = false;
    selectionMode.value = false;
    error.value = '';
    fieldError.value = '';
    schoolOfOriginId.value = '';
    professionalDegreeId.value = '';
    average.value = '';
    schools.value = [];
    noBackgroundForStudent.value = '';

    if (!id) {
      selectionMode.value = true;
      loading.value = false;
      return;
    }

    try {
      const found = await academicBackgroundService.findOne(id);
      background.value = found;
      schoolOfOriginId.value = String(found.schoolOfOriginId ?? '');
      professionalDegreeId.value = String(found.professionalDegreeId ?? 1);
      average.value = found.average ?? '';
    } catch (cause) {
      error.value = normalizeError(cause, m.saveError).message;
    } finally {
      loading.value = false;
    }
  });

  useTask$(async () => {
    loadingDegrees.value = true;
    try {
      professionalDegrees.value = await catalogService.getProfessionalDegrees();
    } catch (cause) {
      professionalDegrees.value = [];
      error.value = normalizeError(cause, m.degreesLoadingError).message;
    } finally {
      loadingDegrees.value = false;
    }
  });

  useTask$(async ({ track }) => {
    const schoolOfferedLevel = track(
      () => background.value?.schoolOfferedLevel,
    );
    if (!schoolOfferedLevel) return;

    loadingSchools.value = true;
    try {
      schools.value =
        await academicBackgroundService.getSchoolsOfOrigin(schoolOfferedLevel);
    } catch (cause) {
      schools.value = [];
      error.value = normalizeError(cause, m.schoolsLoadingError).message;
    } finally {
      loadingSchools.value = false;
    }
  });

  useTask$(async ({ track }) => {
    const query = track(() => studentQuery.value.trim());
    if (query.length < 3) {
      studentResults.value = [];
      return;
    }

    searchingStudents.value = true;
    try {
      const result = await studentService.findMany({
        searchTerm: query,
        isActive: true,
        limit: 8,
        page: 1,
      });
      studentResults.value = result.data;
    } catch {
      studentResults.value = [];
    } finally {
      searchingStudents.value = false;
    }
  });

  const selectStudent$ = $(async (student: StudentSearchResult) => {
    noBackgroundForStudent.value = '';
    try {
      const matches = await academicBackgroundService.findByStudentId(
        student.id,
      );
      const match = matches[0];
      if (!match) {
        noBackgroundForStudent.value = student.fullName;
        return;
      }
      await nav(`${ROUTES.STUDENTS_ACADEMIC_BACKGROUND_EDIT}?id=${match.id}`);
    } catch (cause) {
      error.value = normalizeError(cause, m.saveError).message;
    }
  });

  const clearError$ = $(() => {
    error.value = '';
    fieldError.value = '';
  });

  const goBack$ = $(async () => {
    if (window.history.length > 1) {
      window.history.back();
      return;
    }
    await nav(ROUTES.STUDENTS_ACADEMIC_BACKGROUND);
  });

  const save$ = $(async () => {
    const current = background.value;
    if (!current || !hasChanges.value) return;

    clearError$();
    if (!averageIsValid.value) {
      error.value = m.averageError;
      fieldError.value = 'average';
      return;
    }

    const changes: UpdateAcademicBackgroundDto = {};
    if (schoolOfOriginId.value !== String(current.schoolOfOriginId ?? '')) {
      changes.schoolOfOriginId = Number(schoolOfOriginId.value);
    }
    if (
      professionalDegreeId.value !== String(current.professionalDegreeId ?? 1)
    ) {
      changes.professionalDegreeId = Number(professionalDegreeId.value || 1);
    }
    if (average.value.trim() !== (current.average ?? '')) {
      changes.average = average.value.trim() || '0.00';
    }

    saving.value = true;
    try {
      await academicBackgroundService.update(current.id, changes);
      background.value = {
        ...current,
        schoolOfOriginId: changes.schoolOfOriginId ?? current.schoolOfOriginId,
        professionalDegreeId:
          changes.professionalDegreeId ?? current.professionalDegreeId,
        average: changes.average ?? current.average,
        schoolName:
          schoolOptions.value.find(
            (option) => option.value === schoolOfOriginId.value,
          )?.label ?? current.schoolName,
        professionalDegree:
          degreeOptions.value.find(
            (option) => option.value === professionalDegreeId.value,
          )?.label ?? current.professionalDegree,
      };
      success.value = true;
    } catch (cause) {
      error.value = normalizeError(cause, m.saveError).message;
    } finally {
      saving.value = false;
    }
  });

  const current = background.value;

  return (
    <AuthenticatedShell
      eyebrow={m.eyebrow}
      title={m.title}
      description={m.description}
      meta={m.meta}
      allowedUserTypes={['SUPER', 'CE']}
      accessDeniedDescription={m.accessDenied}
      fullWidth
    >
      <ActionHeader q:slot="hub-header" title={m.title} onBack$={goBack$} />

      <div class="edit-academic-background-page">
        <div class="edit-academic-background-page__content">
          {error.value && (
            <Toast
              tone="danger"
              title={m.errorToastTitle}
              description={error.value}
            />
          )}

          {loading.value && (
            <Panel title={m.loadingTitle} description={m.loadingDescription}>
              <div class="edit-academic-background__loading" />
            </Panel>
          )}

          {!loading.value && selectionMode.value && (
            <div class="edit-academic-background-search-shell">
              <SelectionStep
                title={m.selectionTitle}
                description={m.selectionDescription}
                fieldLabel={m.selectionLabel}
                fieldHint={m.selectionHint}
                placeholder={m.selectionPlaceholder}
                emptyMessage={m.selectionEmpty}
                query={studentQuery.value}
                options={studentResults.value.map((student) => ({
                  value: String(student.id),
                  label: student.fullName,
                  description: [student.studentCode, student.curp]
                    .filter(Boolean)
                    .join(' · '),
                }))}
                loading={searchingStudents.value}
                filterMode="external"
                onQueryChange$={(query) => {
                  studentQuery.value = query;
                  noBackgroundForStudent.value = '';
                }}
                onSelect$={(option) => {
                  const student = studentResults.value.find(
                    (item) => item.id === Number(option.value),
                  );
                  if (student) void selectStudent$(student);
                }}
              />
              {noBackgroundForStudent.value && (
                <Toast
                  tone="warning"
                  title={m.noBackgroundTitle}
                  description={`${noBackgroundForStudent.value}. ${m.noBackgroundDescription}`}
                />
              )}
            </div>
          )}

          {!loading.value && success.value && current && (
            <div class="edit-academic-background-layout">
              <EditResult
                eyebrow={m.successResultEyebrow}
                title={m.successResultTitle}
                description={m.successResultDescription}
              >
                <EditResultRow
                  label={m.resultStudentLabel}
                  value={current.studentFullName}
                  fallback={m.noData}
                />
                <EditResultRow
                  label={m.resultSchoolLabel}
                  value={current.schoolName}
                  fallback={m.noData}
                />
                <EditResultRow
                  label={m.resultDegreeLabel}
                  value={current.professionalDegree}
                  fallback={m.noData}
                />
                <EditResultRow
                  label={m.resultAverageLabel}
                  value={current.average}
                  fallback={m.noData}
                />
                <div q:slot="actions">
                  <Button
                    variant="ghost"
                    iconLeft="edit"
                    onClick$={async () =>
                      await nav(ROUTES.STUDENTS_ACADEMIC_BACKGROUND_EDIT)
                    }
                  >
                    {m.successResultViewAnother}
                  </Button>
                  <Button
                    iconRight="chevron-right"
                    onClick$={async () =>
                      await nav(ROUTES.STUDENTS_ACADEMIC_BACKGROUND)
                    }
                  >
                    {m.successResultFinish}
                  </Button>
                </div>
              </EditResult>
            </div>
          )}

          {!loading.value && !success.value && current && (
            <div class="edit-academic-background-layout">
              <Panel title={m.studentTitle} description={m.studentDescription}>
                <div
                  q:slot="leading"
                  class="edit-academic-background-panel-icon"
                >
                  <AppIcon intent="student" size="md" />
                </div>
                <div class="edit-academic-background-student-card">
                  <div>
                    <strong>{current.studentFullName}</strong>
                    <span>
                      {current.studentCode ?? m.noData} ·{' '}
                      {current.studentCurp ?? m.noData}
                    </span>
                  </div>
                </div>
              </Panel>

              <Panel title={m.dataTitle} description={m.dataDescription}>
                <div
                  q:slot="leading"
                  class="edit-academic-background-panel-icon"
                >
                  <AppIcon intent="edit" size="md" />
                </div>
                <div class="edit-academic-background-form">
                  <Field label={m.schoolLabel}>
                    <Select
                      value={schoolOfOriginId.value}
                      options={schoolOptions.value}
                      placeholder={
                        loadingSchools.value ? m.catalogLoading : m.noSchools
                      }
                      disabled={
                        loadingSchools.value || !schoolOptions.value.length
                      }
                      onChange$={(value) => {
                        schoolOfOriginId.value = value;
                        clearError$();
                      }}
                    />
                  </Field>

                  <Field label={m.degreeLabel} optional>
                    <Select
                      value={professionalDegreeId.value}
                      options={degreeOptions.value}
                      placeholder={
                        loadingDegrees.value ? m.catalogLoading : m.noDegrees
                      }
                      disabled={
                        loadingDegrees.value || !degreeOptions.value.length
                      }
                      onChange$={(value) => {
                        professionalDegreeId.value = value;
                        clearError$();
                      }}
                    />
                  </Field>

                  <Field
                    label={m.averageLabel}
                    optional
                    hint={m.averageHint}
                    error={
                      fieldError.value === 'average' ? error.value : undefined
                    }
                  >
                    <Input
                      value={average.value}
                      placeholder={m.averagePlaceholder}
                      inputMode="decimal"
                      invalid={fieldError.value === 'average'}
                      onInput$={(event) => {
                        average.value = (
                          event.target as HTMLInputElement
                        ).value;
                        if (fieldError.value === 'average') clearError$();
                      }}
                    />
                  </Field>
                </div>
              </Panel>

              {!hasChanges.value && (
                <div class="edit-academic-background-no-changes">
                  <AppIcon intent="info" size="sm" />
                  <span>{m.noChangesHint}</span>
                </div>
              )}

              <div class="edit-academic-background-actions">
                <Button variant="secondary" onClick$={goBack$}>
                  {m.cancelButton}
                </Button>
                <Button
                  iconLeft="save"
                  loading={saving.value}
                  disabled={saving.value || !hasChanges.value}
                  onClick$={save$}
                >
                  {saving.value ? m.savingButton : m.saveButton}
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </AuthenticatedShell>
  );
});

export const head: DocumentHead = {
  title: `${appConfig.name} | ${m.title}`,
};
