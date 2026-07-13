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
import { ENV } from '~/config/env';
import { messages } from '~/config/messages';
import { ROUTES } from '~/config/routes';
import { documentService } from '~/services/document/document.service';
import { personService } from '~/services/person/person.service';
import { staffService } from '~/services/staff/staff.service';
import { studentService } from '~/services/student/student.service';
import type { PersonDocumentListItem } from '~/types/document.types';
import type { PersonListItem } from '~/types/person.types';
import {
  ActionHeader,
  Avatar,
  Badge,
  Button,
  DropdownMenu,
  EmptyState,
  Panel,
  SelectionStep,
  Toast,
} from '~/ui';
import { AppIcon } from '~/ui/icons';
import { normalizeError } from '~/utils/api-error';
import { documentsWorkflow } from '~/utils/documents-workflow';
import './list.css';

const m = messages.students.documentsList;
const DEFAULT_PERSON_AVATAR = '/avatars/user-default.svg';

type ContextFilter = 'all' | 'student' | 'staff' | 'general';

const resolvePhotoUrl = (photoUrl?: string | null): string => {
  if (!photoUrl) return DEFAULT_PERSON_AVATAR;
  if (photoUrl.startsWith('http')) return photoUrl;
  const apiBase = ENV.API_URL.replace(/\/sices\/v\d+$/, '');
  return `${apiBase}/${photoUrl.replace(/^\/+/, '')}`;
};

const shouldSearch = (value: string): boolean => {
  const normalized = value.trim();
  if (!normalized) return false;
  if (/^\d+$/.test(normalized)) return true;
  return normalized.length >= 3;
};

const formatDateLabel = (value?: string | null, fallback = '—') => {
  if (!value) return fallback;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;

  return new Intl.DateTimeFormat('es-MX', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
};

const getMimeIntent = (_mimeType?: string | null) => 'document' as const;

const getContextVariant = (item: PersonDocumentListItem): ContextFilter => {
  if (item.studentId) return 'student';
  if (item.staffId) return 'staff';
  return 'general';
};

const getContextLabel = (item: PersonDocumentListItem) => {
  if (item.studentId) {
    return item.studentCode
      ? `${item.studentCode} · ${item.studentName ?? m.contextStudent}`
      : (item.studentName ?? m.contextStudent);
  }

  if (item.staffId) {
    return item.employeeCode
      ? `${item.employeeCode} · ${item.staffName ?? m.contextStaff}`
      : (item.staffName ?? m.contextStaff);
  }

  return m.contextGeneral;
};

export default component$(() => {
  const nav = useNavigate();
  const location = useLocation();

  const selectedPerson = useSignal<PersonListItem | null>(null);
  const personQuery = useSignal('');
  const personResults = useSignal<PersonListItem[]>([]);
  const searchingPerson = useSignal(false);
  const documents = useSignal<PersonDocumentListItem[]>([]);
  const loading = useSignal(false);
  const loadingDocuments = useSignal(false);
  const error = useSignal('');
  const contextFilter = useSignal<ContextFilter>('all');
  const hasStudentRole = useSignal(false);
  const hasStaffRole = useSignal(false);

  const personOptions = useComputed$(() =>
    personResults.value.map((person) => ({
      value: String(person.id),
      label: person.fullName,
      description: `${person.curp} - ID ${person.id}`,
    })),
  );

  const counts = useComputed$(() => {
    const all = documents.value.length;
    const student = documents.value.filter((item) => item.studentId).length;
    const staff = documents.value.filter((item) => item.staffId).length;
    const general = documents.value.filter(
      (item) => !item.studentId && !item.staffId,
    ).length;

    return { all, student, staff, general };
  });

  const filteredDocuments = useComputed$(() => {
    if (contextFilter.value === 'all') return documents.value;
    return documents.value.filter(
      (item) => getContextVariant(item) === contextFilter.value,
    );
  });

  const studentContextAvailable = useComputed$(
    () => hasStudentRole.value || counts.value.student > 0,
  );

  const staffContextAvailable = useComputed$(
    () => hasStaffRole.value || counts.value.staff > 0,
  );

  const loadPersonContexts$ = $(async (person: PersonListItem) => {
    hasStudentRole.value = false;
    hasStaffRole.value = false;

    try {
      const [studentResponse, staffResponse] = await Promise.all([
        studentService.findMany({
          searchTerm: person.curp,
          limit: 8,
          page: 1,
        }),
        staffService.findMany(person.curp, 8, 1),
      ]);

      hasStudentRole.value = studentResponse.data.some(
        (item) => item.personId === person.id,
      );
      hasStaffRole.value = staffResponse.data.some(
        (item) => item.personId === person.id,
      );
    } catch {
      hasStudentRole.value = false;
      hasStaffRole.value = false;
    }
  });

  const loadDocumentsForPerson$ = $(async (personId: number) => {
    loadingDocuments.value = true;
    error.value = '';
    documents.value = [];

    try {
      documents.value = await documentService.listByPerson(personId);
    } catch (err) {
      error.value = normalizeError(err, m.searchError).message;
      documents.value = [];
    } finally {
      loadingDocuments.value = false;
    }
  });

  const updateListUrl$ = $(async () => {
    const personId = selectedPerson.value?.id;
    if (!personId) return;

    const params = new URLSearchParams({ personId: String(personId) });
    if (contextFilter.value !== 'all') {
      params.set('context', contextFilter.value);
    }

    await nav(`${ROUTES.PERSONS_DOCUMENTS_LIST}?${params.toString()}`);
  });

  const selectPerson$ = $(async (person: PersonListItem) => {
    selectedPerson.value = person;
    personQuery.value = '';
    personResults.value = [];
    error.value = '';
    contextFilter.value = 'all';
    await loadPersonContexts$(person);
    await loadDocumentsForPerson$(person.id);
    await updateListUrl$();
  });

  useVisibleTask$(async ({ track }) => {
    const personIdParam = track(() =>
      location.url.searchParams.get('personId'),
    );
    const contextParam = track(
      () => location.url.searchParams.get('context') as ContextFilter | null,
    );

    loading.value = true;
    selectedPerson.value = null;
    documents.value = [];
    personQuery.value = '';
    personResults.value = [];
    error.value = '';
    hasStudentRole.value = false;
    hasStaffRole.value = false;
    contextFilter.value =
      contextParam === 'student' ||
      contextParam === 'staff' ||
      contextParam === 'general'
        ? contextParam
        : 'all';

    try {
      if (personIdParam) {
        const person = await personService.findOne(Number(personIdParam));
        selectedPerson.value = {
          id: person.id,
          fullName: person.fullName,
          firstName: person.firstName,
          firstLastName: person.firstLastName,
          secondLastName: person.secondLastName,
          curp: person.curp,
          gender: person.gender,
          photoUrl: person.photoUrl,
          phone: person.phone,
          personalEmail: person.personalEmail,
        };
        await loadPersonContexts$(selectedPerson.value);
        await loadDocumentsForPerson$(person.id);
      }
    } catch (err) {
      error.value = normalizeError(err, m.searchError).message;
    } finally {
      loading.value = false;
    }
  });

  useTask$(async ({ track }) => {
    const query = track(() => personQuery.value.trim());

    if (!shouldSearch(query)) {
      personResults.value = [];
      searchingPerson.value = false;
      return;
    }

    searchingPerson.value = true;

    try {
      const response = await personService.findMany({
        limit: 8,
        page: 1,
        searchTerm: query,
      });
      personResults.value = response.data;
    } catch {
      personResults.value = [];
    } finally {
      searchingPerson.value = false;
    }
  });

  const setContextFilter$ = $(async (filter: ContextFilter) => {
    contextFilter.value = filter;
    if (selectedPerson.value) {
      await updateListUrl$();
    }
  });

  const openDetail$ = $(async (documentId: number) => {
    const personId = selectedPerson.value?.id;
    if (!personId) return;
    const currentPath = location.url.pathname + location.url.search;
    documentsWorkflow.push(currentPath);
    await nav(
      `${ROUTES.PERSONS_DOCUMENTS_DETAIL}?personId=${personId}&id=${documentId}`,
    );
  });

  const openFile$ = $(async (documentId: number) => {
    const personId = selectedPerson.value?.id;
    if (!personId) return;
    const currentPath = location.url.pathname + location.url.search;
    documentsWorkflow.push(currentPath);
    await nav(
      `${ROUTES.PERSONS_DOCUMENTS_FILE}?personId=${personId}&id=${documentId}`,
    );
  });

  const openEdit$ = $(async (documentId: number) => {
    const personId = selectedPerson.value?.id;
    if (!personId) return;
    const currentPath = location.url.pathname + location.url.search;
    documentsWorkflow.push(currentPath);
    await nav(
      `${ROUTES.PERSONS_DOCUMENTS_EDIT}?personId=${personId}&id=${documentId}`,
    );
  });

  const goToUpload$ = $(async () => {
    const personId = selectedPerson.value?.id;
    if (personId) {
      await nav(`${ROUTES.PERSONS_DOCUMENTS_UPLOAD}?personId=${personId}`);
      return;
    }
    await nav(ROUTES.PERSONS_DOCUMENTS_UPLOAD);
  });

  const currentCounts = counts.value;
  const currentDocs = filteredDocuments.value;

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
        onBack$={async () => await nav(ROUTES.PERSONS_DOCUMENTS)}
      />

      <div class="documents-list-page">
        <div class="documents-list-page__content">
          {loading.value && (
            <Panel title={m.listTitle} description={m.documentsLoading}>
              <div class="documents-list-page__loading" />
            </Panel>
          )}

          {!loading.value && error.value && (
            <Toast tone="danger" title="Error">
              {error.value}
            </Toast>
          )}

          {!loading.value && !selectedPerson.value && (
            <>
              <div class="documents-list-page__stage">
                <SelectionStep
                  title={m.selectionPersonTitle}
                  description={m.selectionPersonDescription}
                  fieldLabel={m.selectionPersonFieldLabel}
                  fieldHint={m.selectionPersonFieldHint}
                  placeholder={m.selectionPersonPlaceholder}
                  emptyMessage={m.selectionPersonEmpty}
                  query={personQuery.value}
                  options={personOptions.value}
                  loading={searchingPerson.value}
                  filterMode="external"
                  onQueryChange$={(query) => {
                    personQuery.value = query;
                  }}
                  onSelect$={async (option) => {
                    const person = personResults.value.find(
                      (item) => item.id === Number(option.value),
                    );
                    if (!person) return;
                    await selectPerson$(person);
                  }}
                />
              </div>

              <div class="documents-list-page__empty-shell">
                <EmptyState
                  title={m.emptyInitialTitle}
                  description={m.emptyInitialDescription}
                  tone="neutral"
                />
              </div>
            </>
          )}

          {!loading.value && selectedPerson.value && (
            <div class="documents-list-page__stage">
              <div class="documents-list-page__topbar">
                <Button iconLeft="upload" onClick$={goToUpload$}>
                  {m.uploadButton}
                </Button>
              </div>

              <div class="documents-list-page__person-card">
                <div class="documents-list-page__person-left">
                  <Avatar
                    name={selectedPerson.value.fullName}
                    src={resolvePhotoUrl(selectedPerson.value.photoUrl)}
                    size="lg"
                  />
                  <div class="documents-list-page__person-copy">
                    <strong>{selectedPerson.value.fullName}</strong>
                    <div class="documents-list-page__person-meta">
                      <span>{selectedPerson.value.curp}</span>
                      <Badge size="sm" tone="neutral">
                        ID {selectedPerson.value.id}
                      </Badge>
                    </div>
                  </div>
                </div>

                <div class="documents-list-page__person-right">
                  {studentContextAvailable.value && (
                    <Badge size="sm" tone="primary">
                      {m.contextStudent}
                    </Badge>
                  )}
                  {staffContextAvailable.value && (
                    <Badge size="sm" tone="warning">
                      {m.contextStaff}
                    </Badge>
                  )}
                  <Badge size="sm" tone="neutral">
                    {currentCounts.all} {m.documentsCountSuffix}
                  </Badge>
                  <Button
                    variant="secondary"
                    iconLeft="edit"
                    onClick$={async () =>
                      await nav(ROUTES.PERSONS_DOCUMENTS_LIST)
                    }
                  >
                    {m.selectedPersonChange}
                  </Button>
                </div>
              </div>

              <div class="documents-list-page__filters">
                <span class="documents-list-page__filters-label">
                  {m.contextTitle}
                </span>
                <div class="documents-list-page__filters-row">
                  <button
                    type="button"
                    class="documents-list-page__filter-chip"
                    data-active={
                      contextFilter.value === 'all' ? 'true' : undefined
                    }
                    onClick$={async () => await setContextFilter$('all')}
                  >
                    <AppIcon intent="list" size="xs" />
                    {m.contextAll}
                    <span class="documents-list-page__filter-count">
                      {currentCounts.all}
                    </span>
                  </button>
                  {studentContextAvailable.value && (
                    <button
                      type="button"
                      class="documents-list-page__filter-chip"
                      data-active={
                        contextFilter.value === 'student' ? 'true' : undefined
                      }
                      onClick$={async () => await setContextFilter$('student')}
                    >
                      <AppIcon intent="student" size="xs" />
                      {m.contextStudent}
                      <span class="documents-list-page__filter-count">
                        {currentCounts.student}
                      </span>
                    </button>
                  )}
                  {staffContextAvailable.value && (
                    <button
                      type="button"
                      class="documents-list-page__filter-chip"
                      data-active={
                        contextFilter.value === 'staff' ? 'true' : undefined
                      }
                      onClick$={async () => await setContextFilter$('staff')}
                    >
                      <AppIcon intent="staff" size="xs" />
                      {m.contextStaff}
                      <span class="documents-list-page__filter-count">
                        {currentCounts.staff}
                      </span>
                    </button>
                  )}
                  <button
                    type="button"
                    class="documents-list-page__filter-chip"
                    data-active={
                      contextFilter.value === 'general' ? 'true' : undefined
                    }
                    onClick$={async () => await setContextFilter$('general')}
                  >
                    <AppIcon intent="person" size="xs" />
                    {m.contextGeneral}
                    <span class="documents-list-page__filter-count">
                      {currentCounts.general}
                    </span>
                  </button>
                </div>
              </div>

              {loadingDocuments.value ? (
                <Panel title={m.listTitle} description={m.documentsLoading}>
                  <div class="documents-list-page__loading" />
                </Panel>
              ) : currentDocs.length === 0 ? (
                <div class="documents-list-page__empty-shell">
                  <EmptyState
                    title={m.emptyTitle}
                    description={m.emptyDescription}
                    tone="warning"
                    actionLabel={m.emptyAction}
                    onAction$={goToUpload$}
                  />
                </div>
              ) : (
                <div class="documents-list-page__panel">
                  <div class="documents-list-page__panel-header">
                    <div class="documents-list-page__panel-title">
                      <AppIcon intent="list" size="sm" />
                      <span>{m.listTitle}</span>
                    </div>
                    <Badge size="sm" tone="neutral">
                      {currentDocs.length} {m.listCountSuffix}
                    </Badge>
                  </div>

                  <div class="documents-list-page__rows">
                    {currentDocs.map((item, index) => (
                      <article key={item.id} class="documents-list-page__row">
                        <div class="documents-list-page__row-num">
                          {index + 1}
                        </div>
                        <div class="documents-list-page__row-icon">
                          <AppIcon
                            intent={getMimeIntent(item.mimeType)}
                            size="sm"
                          />
                        </div>
                        <div class="documents-list-page__row-body">
                          <div class="documents-list-page__row-title">
                            <strong>{item.documentName}</strong>
                            <Badge size="sm" tone="neutral">
                              {item.mimeType || m.noData}
                            </Badge>
                          </div>
                          <div class="documents-list-page__row-file">
                            {item.filePath?.split('/').pop() || m.noData}
                          </div>
                          <div class="documents-list-page__row-sub">
                            <Badge
                              size="sm"
                              tone={
                                getContextVariant(item) === 'student'
                                  ? 'primary'
                                  : getContextVariant(item) === 'staff'
                                    ? 'warning'
                                    : 'neutral'
                              }
                            >
                              {getContextLabel(item)}
                            </Badge>
                            {item.createdByName && (
                              <small>{item.createdByName}</small>
                            )}
                          </div>
                        </div>
                        <div class="documents-list-page__row-date">
                          {formatDateLabel(item.deliveryDate, m.noData)}
                        </div>
                        <div class="documents-list-page__row-actions">
                          <DropdownMenu
                            label={m.actionsMenuLabel}
                            icon="settings"
                            align="end"
                            size="sm"
                            items={[
                              {
                                id: `view-file-${item.id}`,
                                label: m.actionViewFile,
                                icon: 'download',
                                onSelect$: $(
                                  async () => await openFile$(item.id),
                                ),
                              },
                              {
                                id: `view-detail-${item.id}`,
                                label: m.actionViewDetail,
                                icon: 'view',
                                onSelect$: $(
                                  async () => await openDetail$(item.id),
                                ),
                              },
                              {
                                id: `edit-${item.id}`,
                                label: m.actionEdit,
                                icon: 'edit',
                                onSelect$: $(
                                  async () => await openEdit$(item.id),
                                ),
                              },
                            ]}
                          />
                        </div>
                      </article>
                    ))}
                  </div>
                </div>
              )}

              {currentDocs.length > 0 && (
                <div class="documents-list-page__bottom">
                  <span>{m.missingHint}</span>
                  <div class="documents-list-page__bottom-actions">
                    <Button iconLeft="upload" onClick$={goToUpload$}>
                      {m.uploadNewButton}
                    </Button>
                  </div>
                </div>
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
