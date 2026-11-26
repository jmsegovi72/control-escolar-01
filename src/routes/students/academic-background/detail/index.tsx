import {
  $,
  component$,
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
import { studentService } from '~/services/student/student.service';
import type { ViewAcademicBackground } from '~/types/academic-background.types';
import type { StudentSearchResult } from '~/types/student.types';
import {
  ActionHeader,
  Avatar,
  Button,
  EmptyState,
  Panel,
  SelectionStep,
  Toast,
} from '~/ui';
import { AppIcon } from '~/ui/icons';
import { normalizeError } from '~/utils/api-error';
import './detail.css';

const m = messages.students.academicBackgroundDetail;

export default component$(() => {
  const nav = useNavigate();
  const location = useLocation();

  const background = useSignal<ViewAcademicBackground | null>(null);
  const selectionMode = useSignal(false);
  const studentQuery = useSignal('');
  const studentResults = useSignal<StudentSearchResult[]>([]);
  const searchingStudents = useSignal(false);
  const selectionError = useSignal('');
  const appliedSearchTerm = useSignal('');
  const loading = useSignal(false);
  const notFound = useSignal(false);
  const error = useSignal('');

  const loadDetail$ = $(async (term: string) => {
    loading.value = true;
    notFound.value = false;
    error.value = '';
    background.value = null;
    appliedSearchTerm.value = term;

    try {
      const found = await academicBackgroundService.findDetail(term);
      if (!found) {
        notFound.value = true;
        return;
      }
      background.value = found;
    } catch (cause) {
      error.value = normalizeError(cause, m.errorTitle).message;
    } finally {
      loading.value = false;
    }
  });

  useVisibleTask$(async ({ track }) => {
    const idParam = track(() => location.url.searchParams.get('id'));
    const searchParam = track(() => location.url.searchParams.get('search'));
    const initialSearch = (searchParam || idParam || '').trim();

    background.value = null;
    selectionMode.value = false;
    studentQuery.value = '';
    studentResults.value = [];
    searchingStudents.value = false;
    selectionError.value = '';
    appliedSearchTerm.value = '';
    loading.value = false;
    notFound.value = false;
    error.value = '';

    if (initialSearch) {
      await loadDetail$(initialSearch);
      return;
    }

    selectionMode.value = true;
  });

  useTask$(async ({ track }) => {
    const query = track(() => studentQuery.value.trim());
    if (!selectionMode.value || query.length < 3) {
      studentResults.value = [];
      return;
    }

    searchingStudents.value = true;
    try {
      const response = await studentService.findMany({
        searchTerm: query,
        isActive: true,
        limit: 8,
        page: 1,
      });
      studentResults.value = response.data;
    } catch {
      studentResults.value = [];
    } finally {
      searchingStudents.value = false;
    }
  });

  const selectStudent$ = $(async (student: StudentSearchResult) => {
    selectionError.value = '';
    try {
      const matches = await academicBackgroundService.findByStudentId(
        student.id,
      );
      const match = matches[0];
      if (!match) {
        selectionError.value = m.noBackgroundDescription;
        return;
      }
      await nav(`${ROUTES.STUDENTS_ACADEMIC_BACKGROUND_DETAIL}?id=${match.id}`);
    } catch (cause) {
      selectionError.value = normalizeError(cause, m.errorTitle).message;
    }
  });

  const reset$ = $(async () => {
    background.value = null;
    selectionMode.value = true;
    studentQuery.value = '';
    studentResults.value = [];
    selectionError.value = '';
    appliedSearchTerm.value = '';
    notFound.value = false;
    error.value = '';
    await nav(ROUTES.STUDENTS_ACADEMIC_BACKGROUND_DETAIL);
  });

  const goBack$ = $(async () => {
    if (window.history.length > 1) {
      window.history.back();
      return;
    }
    await nav(ROUTES.STUDENTS_ACADEMIC_BACKGROUND);
  });

  const current = background.value;
  const locationLabel = [current?.schoolState, current?.schoolMunicipality]
    .filter(Boolean)
    .join(', ');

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

      <div class="academic-background-detail-page">
        <div class="academic-background-detail__content">
          {error.value && !loading.value && (
            <Toast
              tone="danger"
              title={m.errorTitle}
              description={error.value}
            />
          )}

          {loading.value && (
            <Panel title={m.loadingTitle} description={m.loadingDescription}>
              <div class="academic-background-detail__loading" />
            </Panel>
          )}

          {!loading.value && selectionMode.value && !current && (
            <div class="academic-background-detail__search-shell">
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
                  selectionError.value = '';
                }}
                onSelect$={(option) => {
                  const student = studentResults.value.find(
                    (item) => item.id === Number(option.value),
                  );
                  if (student) void selectStudent$(student);
                }}
              />
              {selectionError.value && (
                <EmptyState
                  tone="warning"
                  title={m.noBackgroundTitle}
                  description={selectionError.value}
                />
              )}
            </div>
          )}

          {!loading.value && notFound.value && (
            <div class="academic-background-detail__state">
              <EmptyState
                tone="warning"
                title={m.notFoundTitle}
                description={m.notFoundDescription.replace(
                  '{term}',
                  appliedSearchTerm.value,
                )}
              />
            </div>
          )}

          {!loading.value && current && (
            <article class="academic-background-detail__card">
              <header class="academic-background-detail__hero">
                <Avatar name={current.studentFullName ?? ''} size="xl" />
                <div class="academic-background-detail__hero-copy">
                  <span>{m.studentEyebrow}</span>
                  <h2>{current.studentFullName ?? m.noData}</h2>
                  <p>{current.studentCurp ?? m.noData}</p>
                  <div class="academic-background-detail__student-code">
                    <AppIcon intent="student" size="xs" />
                    {m.studentCodeLabel}: {current.studentCode ?? m.noData}
                  </div>
                </div>
              </header>

              <div class="academic-background-detail__body">
                <section class="academic-background-detail__section">
                  <div class="academic-background-detail__section-title">
                    <AppIcon intent="school" size="sm" />
                    {m.schoolSectionTitle}
                  </div>
                  <div class="academic-background-detail__grid">
                    <div class="academic-background-detail__field academic-background-detail__field--full">
                      <span>{m.schoolNameLabel}</span>
                      <strong>{current.schoolName ?? m.noData}</strong>
                    </div>
                    <div class="academic-background-detail__field">
                      <span>{m.schoolCctLabel}</span>
                      <strong class="academic-background-detail__mono">
                        {current.schoolCct ?? m.noData}
                      </strong>
                    </div>
                    <div class="academic-background-detail__field">
                      <span>{m.schoolLocationLabel}</span>
                      <strong>{locationLabel || m.noData}</strong>
                    </div>
                  </div>
                </section>

                <section class="academic-background-detail__section">
                  <div class="academic-background-detail__section-title">
                    <AppIcon intent="student" size="sm" />
                    {m.degreeSectionTitle}
                  </div>
                  <div class="academic-background-detail__grid">
                    <div class="academic-background-detail__field">
                      <span>{m.degreeLabel}</span>
                      <strong>{current.professionalDegree ?? m.noData}</strong>
                    </div>
                    <div class="academic-background-detail__field">
                      <span>{m.averageLabel}</span>
                      <strong>{current.average ?? m.noData}</strong>
                    </div>
                  </div>
                </section>
              </div>

              <div class="academic-background-detail__actions">
                <Button
                  iconLeft="edit"
                  onClick$={async () =>
                    await nav(
                      `${ROUTES.STUDENTS_ACADEMIC_BACKGROUND_EDIT}?id=${current.id}`,
                    )
                  }
                >
                  {m.actionEdit}
                </Button>
                <Button variant="ghost" iconLeft="view" onClick$={reset$}>
                  {m.actionViewAnother}
                </Button>
                <Button variant="secondary" onClick$={goBack$}>
                  {m.actionBack}
                </Button>
              </div>
            </article>
          )}
        </div>
      </div>
    </AuthenticatedShell>
  );
});

export const head: DocumentHead = {
  title: `${appConfig.name} | ${m.title}`,
};
