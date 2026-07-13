import {
  $,
  component$,
  useComputed$,
  useSignal,
  useTask$,
} from '@builder.io/qwik';
import type { DocumentHead } from '@builder.io/qwik-city';
import { useNavigate } from '@builder.io/qwik-city';

import { AuthenticatedShell } from '~/components/layout/AuthenticatedShell/AuthenticatedShell';
import { appConfig } from '~/config/app.config';
import { messages } from '~/config/messages';
import { ROUTES } from '~/config/routes';
import { academicBackgroundService } from '~/services/academic-background/academic-background.service';
import { catalogService } from '~/services/catalog/catalog.service';
import { studentService } from '~/services/student/student.service';
import type { SchoolOfOrigin } from '~/types/academic-background.types';
import type { NamedCatalogItem } from '~/types/catalog.types';
import type { StudentSearchResult } from '~/types/student.types';
import {
  ActionHeader,
  Button,
  ChoiceGroup,
  Field,
  Input,
  Panel,
  Select,
  SelectionStep,
  StepIndicator,
  Toast,
} from '~/ui';
import { CreateResult, CreateResultRow } from '~/ui/composed/CreateResult';
import { AppIcon } from '~/ui/icons';
import { normalizeError } from '~/utils/api-error';
import './create.css';

const m = messages.students.academicBackgroundCreate;
const AVERAGE_REGEX = /^\d{1,2}(?:\.\d{1,2})?$/;

type EntryLevel = 'undergraduate' | 'graduate';
type ResultMode = 'form' | 'success' | 'error';

type SubmitSummary = {
  studentName: string;
  entryLevel: string;
  schoolName: string;
  degreeName: string;
  average: string;
};

const emptySummary: SubmitSummary = {
  studentName: '',
  entryLevel: '',
  schoolName: '',
  degreeName: '',
  average: '',
};

export default component$(() => {
  const nav = useNavigate();

  const studentQuery = useSignal('');
  const studentResults = useSignal<StudentSearchResult[]>([]);
  const searching = useSignal(false);
  const selectedStudent = useSignal<StudentSearchResult | null>(null);
  const checkingExisting = useSignal(false);
  const existingBackgroundId = useSignal<number | null>(null);

  const schools = useSignal<SchoolOfOrigin[]>([]);
  const professionalDegrees = useSignal<NamedCatalogItem[]>([]);
  const loadingSchools = useSignal(false);
  const loadingDegrees = useSignal(true);

  const schoolOfOriginId = useSignal('');
  const professionalDegreeId = useSignal('');
  const average = useSignal('');

  const saving = useSignal(false);
  const mode = useSignal<ResultMode>('form');
  const formError = useSignal('');
  const errorField = useSignal('');
  const summary = useSignal<SubmitSummary>({ ...emptySummary });

  const entryLevel = useSignal<EntryLevel | ''>('');
  const isGraduate = useComputed$(() => entryLevel.value === 'graduate');
  const schoolEducationLevel = useComputed$(() =>
    entryLevel.value === 'undergraduate' ? 'Media Superior' : 'Superior',
  );
  const entryLevelLabel = useComputed$(() =>
    isGraduate.value ? m.graduateLevel : m.undergraduateLevel,
  );
  const averageIsValid = useComputed$(
    () => !average.value.trim() || AVERAGE_REGEX.test(average.value.trim()),
  );
  const canSave = useComputed$(
    () =>
      Boolean(selectedStudent.value) &&
      entryLevel.value !== '' &&
      Boolean(schoolOfOriginId.value) &&
      (!isGraduate.value || Boolean(professionalDegreeId.value)) &&
      averageIsValid.value &&
      !checkingExisting.value &&
      !existingBackgroundId.value &&
      !saving.value,
  );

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

  useTask$(async () => {
    loadingDegrees.value = true;
    try {
      professionalDegrees.value = await catalogService.getProfessionalDegrees();
    } catch (error) {
      professionalDegrees.value = [];
      formError.value = normalizeError(error, m.degreesLoadingError).message;
      errorField.value = 'professionalDegree';
    } finally {
      loadingDegrees.value = false;
    }
  });

  useTask$(async ({ track }) => {
    const query = track(() => studentQuery.value.trim());

    if (query.length < 3) {
      studentResults.value = [];
      return;
    }

    searching.value = true;
    try {
      const result = await studentService.findMany({
        searchTerm: query,
        isActive: true,
        limit: 8,
        page: 1,
      });
      studentResults.value = result.data;
      if (errorField.value === 'studentSearch') {
        formError.value = '';
        errorField.value = '';
      }
    } catch (error) {
      studentResults.value = [];
      formError.value = normalizeError(error, m.selectionEmpty).message;
      errorField.value = 'studentSearch';
    } finally {
      searching.value = false;
    }
  });

  useTask$(async ({ track }) => {
    const studentId = track(() => selectedStudent.value?.id);
    const level = track(() => entryLevel.value);
    const isCheckingExisting = track(() => checkingExisting.value);

    schools.value = [];
    schoolOfOriginId.value = '';

    if (
      !studentId ||
      !level ||
      isCheckingExisting ||
      existingBackgroundId.value
    ) {
      return;
    }

    loadingSchools.value = true;
    try {
      schools.value = await academicBackgroundService.getSchoolsOfOrigin(
        schoolEducationLevel.value,
      );
      if (errorField.value === 'schoolOfOrigin') {
        formError.value = '';
        errorField.value = '';
      }
    } catch (error) {
      formError.value = normalizeError(error, m.schoolsLoadingError).message;
      errorField.value = 'schoolOfOrigin';
    } finally {
      loadingSchools.value = false;
    }
  });

  const clearFormError$ = $(() => {
    formError.value = '';
    errorField.value = '';
  });

  const resetSelection$ = $(() => {
    studentQuery.value = '';
    studentResults.value = [];
    selectedStudent.value = null;
    checkingExisting.value = false;
    existingBackgroundId.value = null;
    entryLevel.value = '';
    schoolOfOriginId.value = '';
    professionalDegreeId.value = '';
    average.value = '';
    schools.value = [];
    clearFormError$();
  });

  const resetAll$ = $(() => {
    mode.value = 'form';
    summary.value = { ...emptySummary };
    resetSelection$();
  });

  const selectStudent$ = $(async (student: StudentSearchResult) => {
    studentQuery.value = '';
    studentResults.value = [];
    selectedStudent.value = null;
    existingBackgroundId.value = null;
    entryLevel.value = '';
    professionalDegreeId.value = '';
    average.value = '';
    clearFormError$();
    checkingExisting.value = true;

    try {
      selectedStudent.value = student;
      const existing = await academicBackgroundService.findByStudentId(
        student.id,
      );
      existingBackgroundId.value = existing[0]?.id ?? null;
    } catch (error) {
      formError.value = normalizeError(error, m.saveError).message;
      errorField.value = 'studentSearch';
    } finally {
      checkingExisting.value = false;
    }
  });

  const save$ = $(async () => {
    clearFormError$();

    if (!selectedStudent.value) {
      formError.value = m.studentRequired;
      errorField.value = 'studentSearch';
      return;
    }
    if (!schoolOfOriginId.value) {
      formError.value = m.schoolRequired;
      errorField.value = 'schoolOfOrigin';
      return;
    }
    if (isGraduate.value && !professionalDegreeId.value) {
      formError.value = m.degreeRequired;
      errorField.value = 'professionalDegree';
      return;
    }
    if (!averageIsValid.value) {
      formError.value = m.averageError;
      errorField.value = 'average';
      return;
    }

    saving.value = true;
    try {
      await academicBackgroundService.create({
        studentId: selectedStudent.value.id,
        schoolOfOriginId: Number(schoolOfOriginId.value),
        ...(isGraduate.value && professionalDegreeId.value
          ? { professionalDegreeId: Number(professionalDegreeId.value) }
          : {}),
        ...(average.value.trim() ? { average: average.value.trim() } : {}),
      });

      summary.value = {
        studentName: selectedStudent.value.fullName,
        entryLevel: entryLevelLabel.value,
        schoolName:
          schoolOptions.value.find(
            (option) => option.value === schoolOfOriginId.value,
          )?.label ?? '',
        degreeName:
          degreeOptions.value.find(
            (option) => option.value === professionalDegreeId.value,
          )?.label ?? '',
        average: average.value.trim(),
      };
      mode.value = 'success';
    } catch (error) {
      formError.value = normalizeError(error, m.saveError).message;
      mode.value = 'error';
    } finally {
      saving.value = false;
    }
  });

  const currentStep = useComputed$(() => {
    if (mode.value === 'success' || mode.value === 'error') return 3;
    if (existingBackgroundId.value || errorField.value === 'studentSearch')
      return 1;
    return selectedStudent.value ? 2 : 1;
  });
  const stepTone = useComputed$(() => {
    if (mode.value === 'success') return 'success' as const;
    if (mode.value === 'error' || formError.value) return 'error' as const;
    return undefined;
  });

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
      <ActionHeader
        q:slot="hub-header"
        title={m.title}
        onBack$={async () => await nav(ROUTES.STUDENTS_ACADEMIC_BACKGROUND)}
      />

      <StepIndicator
        q:slot="toolbar"
        steps={[
          { eyebrow: m.step1Eyebrow, label: m.step1Label },
          { eyebrow: m.step2Eyebrow, label: m.step2Label },
          { eyebrow: m.step3Eyebrow, label: m.step3Label },
        ]}
        current={currentStep.value}
        tone={stepTone.value}
      />

      <div class="create-academic-background-page">
        <div class="create-academic-background-page__content">
          {mode.value === 'success' ? (
            <CreateResult
              eyebrow={m.successEyebrow}
              title={m.successTitle}
              description={m.successDescription}
            >
              <CreateResultRow
                label={m.resultStudentLabel}
                value={summary.value.studentName}
              />
              <CreateResultRow
                label={m.resultLevelLabel}
                value={summary.value.entryLevel}
              />
              <CreateResultRow
                label={m.resultSchoolLabel}
                value={summary.value.schoolName}
              />
              <CreateResultRow
                label={m.resultDegreeLabel}
                value={summary.value.degreeName}
                fallback={m.noData}
              />
              <CreateResultRow
                label={m.resultAverageLabel}
                value={summary.value.average}
                fallback={m.noData}
              />
              <div q:slot="actions">
                <Button variant="secondary" onClick$={resetAll$}>
                  {m.createAnotherButton}
                </Button>
                <Button
                  iconRight="chevron-right"
                  onClick$={async () =>
                    await nav(ROUTES.STUDENTS_ACADEMIC_BACKGROUND)
                  }
                >
                  {m.backToHubButton}
                </Button>
              </div>
            </CreateResult>
          ) : mode.value === 'error' ? (
            <CreateResult
              tone="error"
              eyebrow={m.errorEyebrow}
              title={m.errorTitle}
              description={formError.value || m.errorDescription}
            >
              <div q:slot="actions">
                <Button
                  variant="secondary"
                  onClick$={() => {
                    mode.value = 'form';
                    clearFormError$();
                  }}
                >
                  {m.errorBackButton}
                </Button>
              </div>
            </CreateResult>
          ) : !selectedStudent.value ? (
            <div class="create-academic-background-card">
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
                  description: [
                    student.studentCode,
                    student.curp,
                    student.educationLevel,
                  ]
                    .filter(Boolean)
                    .join(' · '),
                }))}
                loading={searching.value}
                filterMode="external"
                onQueryChange$={(query) => {
                  studentQuery.value = query;
                }}
                onSelect$={(option) => {
                  const student = studentResults.value.find(
                    (item) => item.id === Number(option.value),
                  );
                  if (student) void selectStudent$(student);
                }}
              />
              {formError.value && errorField.value === 'studentSearch' && (
                <Toast
                  tone="danger"
                  title={m.selectionTitle}
                  description={formError.value}
                />
              )}
            </div>
          ) : (
            <div class="create-academic-background-card create-academic-background-layout">
              <Panel
                title={m.selectedStudentTitle}
                description={m.selectedStudentDescription}
              >
                <div
                  q:slot="leading"
                  class="create-academic-background-panel-icon"
                >
                  <AppIcon intent="student" size="md" />
                </div>
                <div class="create-academic-background-student-card">
                  <div class="create-academic-background-student-card__info">
                    <strong>{selectedStudent.value.fullName}</strong>
                    <span>
                      {selectedStudent.value.studentCode ?? m.noData} ·{' '}
                      {selectedStudent.value.curp}
                    </span>
                  </div>
                  <Button
                    variant="ghost"
                    iconLeft="edit"
                    onClick$={resetSelection$}
                  >
                    {m.selectedStudentChange}
                  </Button>
                </div>
              </Panel>

              {checkingExisting.value ? (
                <Toast tone="info" title={m.verificationLabel} />
              ) : existingBackgroundId.value ? (
                <Toast
                  tone="warning"
                  title={m.existingTitle}
                  description={m.existingDescription}
                  actionLabel={m.existingEditButton}
                  onAction$={async () =>
                    await nav(
                      `${ROUTES.STUDENTS_ACADEMIC_BACKGROUND_EDIT}?id=${existingBackgroundId.value}`,
                    )
                  }
                />
              ) : (
                <>
                  {formError.value && errorField.value === '' && (
                    <Toast
                      tone="danger"
                      title={m.errorTitle}
                      description={formError.value}
                    />
                  )}
                  <Panel title={m.dataTitle} description={m.dataDescription}>
                    <div
                      q:slot="leading"
                      class="create-academic-background-panel-icon"
                    >
                      <AppIcon intent="school" size="md" />
                    </div>
                    <div class="create-academic-background-form">
                      <Field label={m.levelLabel} required hint={m.levelHint}>
                        <div class="create-academic-background-level-choice">
                          <ChoiceGroup
                            name="entry-level"
                            value={entryLevel.value}
                            options={[
                              {
                                value: 'undergraduate',
                                label: m.undergraduateLevel,
                                description: m.undergraduateDescription,
                              },
                              {
                                value: 'graduate',
                                label: m.graduateLevel,
                                description: m.graduateDescription,
                              },
                            ]}
                            onChange$={(value) => {
                              entryLevel.value = value as EntryLevel;
                              schoolOfOriginId.value = '';
                              professionalDegreeId.value = '';
                              if (errorField.value === 'schoolOfOrigin') {
                                clearFormError$();
                              }
                            }}
                          />
                        </div>
                      </Field>

                      <Field
                        label={
                          isGraduate.value
                            ? m.schoolGraduateLabel
                            : m.schoolUndergraduateLabel
                        }
                        required
                        error={
                          errorField.value === 'schoolOfOrigin'
                            ? formError.value
                            : undefined
                        }
                      >
                        <Select
                          value={schoolOfOriginId.value}
                          options={schoolOptions.value}
                          placeholder={
                            loadingSchools.value
                              ? m.catalogLoading
                              : m.noSchools
                          }
                          disabled={
                            loadingSchools.value || !schoolOptions.value.length
                          }
                          invalid={errorField.value === 'schoolOfOrigin'}
                          onChange$={(value) => {
                            schoolOfOriginId.value = value;
                            if (errorField.value === 'schoolOfOrigin') {
                              clearFormError$();
                            }
                          }}
                        />
                      </Field>

                      {isGraduate.value && (
                        <Field
                          label={m.degreeLabel}
                          required
                          error={
                            errorField.value === 'professionalDegree'
                              ? formError.value
                              : undefined
                          }
                        >
                          <Select
                            value={professionalDegreeId.value}
                            options={degreeOptions.value}
                            placeholder={
                              loadingDegrees.value
                                ? m.catalogLoading
                                : m.noDegrees
                            }
                            disabled={
                              loadingDegrees.value ||
                              !degreeOptions.value.length
                            }
                            invalid={errorField.value === 'professionalDegree'}
                            onChange$={(value) => {
                              professionalDegreeId.value = value;
                              if (errorField.value === 'professionalDegree') {
                                clearFormError$();
                              }
                            }}
                          />
                        </Field>
                      )}

                      <Field
                        label={m.averageLabel}
                        optional
                        hint={m.averageHint}
                        error={
                          errorField.value === 'average'
                            ? formError.value
                            : undefined
                        }
                      >
                        <Input
                          value={average.value}
                          placeholder={m.averagePlaceholder}
                          inputMode="decimal"
                          invalid={errorField.value === 'average'}
                          onInput$={(event) => {
                            average.value = (
                              event.target as HTMLInputElement
                            ).value;
                            if (errorField.value === 'average') {
                              clearFormError$();
                            }
                          }}
                        />
                      </Field>
                    </div>
                  </Panel>

                  <div class="create-academic-background-actions">
                    <Button
                      variant="secondary"
                      onClick$={async () =>
                        await nav(ROUTES.STUDENTS_ACADEMIC_BACKGROUND)
                      }
                    >
                      {m.cancelButton}
                    </Button>
                    <Button
                      iconLeft="save"
                      loading={saving.value}
                      disabled={!canSave.value}
                      onClick$={save$}
                    >
                      {saving.value ? m.savingButton : m.saveButton}
                    </Button>
                  </div>
                </>
              )}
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
