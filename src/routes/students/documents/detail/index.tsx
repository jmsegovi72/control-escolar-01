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
import type {
  DocumentDetail,
  PersonDocumentListItem,
} from '~/types/document.types';
import type { PersonListItem } from '~/types/person.types';
import {
  ActionHeader,
  Avatar,
  Badge,
  Button,
  EmptyState,
  Panel,
  SelectionStep,
  Toast,
} from '~/ui';
import { AppIcon } from '~/ui/icons';
import { normalizeError } from '~/utils/api-error';
import { documentsWorkflow } from '~/utils/documents-workflow';
import './detail.css';

const m = messages.students.documentsDetail;
const DEFAULT_PERSON_AVATAR = '/avatars/user-default.svg';

type PreviewKind = 'pdf' | 'image' | 'text' | 'download';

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

const getPreviewKind = (mimeType?: string | null): PreviewKind => {
  const normalized = String(mimeType || '').toLowerCase();

  if (normalized.includes('pdf')) return 'pdf';
  if (normalized.startsWith('image/')) return 'image';
  if (normalized.startsWith('text/')) return 'text';

  return 'download';
};

const formatDateLabel = (value?: string | null, fallback = 'Sin fecha') => {
  if (!value) return fallback;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;

  return new Intl.DateTimeFormat('es-MX', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date);
};

const getDocumentContextLabel = (item: {
  studentId?: number | null;
  staffId?: number | null;
}) => {
  if (item.studentId) return m.documentStudentContext;
  if (item.staffId) return m.documentStaffContext;
  return m.documentGeneralContext;
};

export default component$(() => {
  const nav = useNavigate();
  const location = useLocation();

  const selectedPerson = useSignal<PersonListItem | null>(null);
  const personQuery = useSignal('');
  const personResults = useSignal<PersonListItem[]>([]);
  const searchingPerson = useSignal(false);

  const documents = useSignal<PersonDocumentListItem[]>([]);
  const loadingDocuments = useSignal(false);
  const selectedDocument = useSignal<DocumentDetail | null>(null);
  const loadingDocument = useSignal(false);

  const loading = useSignal(false);
  const error = useSignal('');

  const personOptions = useComputed$(() =>
    personResults.value.map((person) => ({
      value: String(person.id),
      label: person.fullName,
      description: `${person.curp} - ID ${person.id}`,
    })),
  );

  const loadDocumentsForPerson$ = $(async (personId: number) => {
    loadingDocuments.value = true;
    error.value = '';
    documents.value = [];

    try {
      documents.value = await documentService.listByPerson(personId);
    } catch (err) {
      error.value = normalizeError(err, m.documentsEmpty).message;
      documents.value = [];
    } finally {
      loadingDocuments.value = false;
    }
  });

  const loadDocumentDetail$ = $(async (documentId: number) => {
    loadingDocument.value = true;
    error.value = '';

    try {
      selectedDocument.value = await documentService.findOne(documentId);
    } catch (err) {
      error.value = normalizeError(err, m.previewErrorDescription).message;
      selectedDocument.value = null;
    } finally {
      loadingDocument.value = false;
    }
  });

  const selectPerson$ = $(async (person: PersonListItem) => {
    selectedPerson.value = person;
    selectedDocument.value = null;
    personQuery.value = '';
    personResults.value = [];
    error.value = '';
    await loadDocumentsForPerson$(person.id);
    await nav(`${ROUTES.PERSONS_DOCUMENTS_DETAIL}?personId=${person.id}`);
  });

  useVisibleTask$(async ({ track }) => {
    const personIdParam = track(() =>
      location.url.searchParams.get('personId'),
    );
    const documentIdParam = track(() => location.url.searchParams.get('id'));

    loading.value = true;
    selectedPerson.value = null;
    selectedDocument.value = null;
    documents.value = [];
    personQuery.value = '';
    personResults.value = [];
    error.value = '';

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
        await loadDocumentsForPerson$(person.id);
      }

      if (documentIdParam) {
        await loadDocumentDetail$(Number(documentIdParam));
      }
    } catch (err) {
      error.value = normalizeError(err, m.previewErrorDescription).message;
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

  const openDocument$ = $(async (documentId: number) => {
    const personId = selectedPerson.value?.id;
    if (!personId) return;
    await loadDocumentDetail$(documentId);
    await nav(
      `${ROUTES.PERSONS_DOCUMENTS_DETAIL}?personId=${personId}&id=${documentId}`,
    );
  });

  const goBackToDocuments$ = $(async () => {
    const personId = selectedPerson.value?.id;
    if (!personId) return;
    selectedDocument.value = null;
    await nav(`${ROUTES.PERSONS_DOCUMENTS_DETAIL}?personId=${personId}`);
  });

  const openFileViewer$ = $(async () => {
    const personId = selectedPerson.value?.id;
    const documentId = selectedDocument.value?.id;
    if (!personId || !documentId) return;

    documentsWorkflow.push(location.url.pathname + location.url.search);
    await nav(
      `${ROUTES.PERSONS_DOCUMENTS_FILE}?personId=${personId}&id=${documentId}`,
    );
  });

  const goToEdit$ = $(async () => {
    const personId = selectedPerson.value?.id;
    const documentId = selectedDocument.value?.id;
    if (!personId || !documentId) return;

    documentsWorkflow.push(location.url.pathname + location.url.search);
    await nav(
      `${ROUTES.PERSONS_DOCUMENTS_EDIT}?personId=${personId}&id=${documentId}`,
    );
  });

  const goBack$ = $(async () => {
    const previousPath = documentsWorkflow.pop();

    if (previousPath) {
      await nav(previousPath);
      return;
    }

    await nav(ROUTES.PERSONS_DOCUMENTS);
  });

  const showDetailStage =
    !loading.value && !!selectedPerson.value && !loadingDocuments.value;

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

      <div class="document-detail-page">
        <div class="document-detail-page__content">
          {loading.value && (
            <Panel title={m.loadingTitle} description={m.loadingDescription}>
              <div class="document-detail-page__loading" />
            </Panel>
          )}

          {!loading.value && error.value && (
            <Toast tone="danger" title={m.previewErrorTitle}>
              {error.value}
            </Toast>
          )}

          {!loading.value && !selectedPerson.value && (
            <div class="document-detail-page__stage">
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
          )}

          {showDetailStage && selectedPerson.value && (
            <div class="document-detail-page__stage">
              <Panel
                title={m.selectedPersonTitle}
                description={m.selectedPersonDescription}
                icon="person"
              >
                <div class="document-detail-page__person-card">
                  <Avatar
                    name={selectedPerson.value.fullName}
                    src={resolvePhotoUrl(selectedPerson.value.photoUrl)}
                    size="lg"
                  />
                  <div class="document-detail-page__person-copy">
                    <strong>{selectedPerson.value.fullName}</strong>
                    <span>{selectedPerson.value.curp}</span>
                    <small>ID {selectedPerson.value.id}</small>
                  </div>
                  <Button
                    variant="secondary"
                    iconLeft="edit"
                    onClick$={async () =>
                      await nav(ROUTES.PERSONS_DOCUMENTS_DETAIL)
                    }
                  >
                    {m.selectedPersonChange}
                  </Button>
                </div>
              </Panel>

              <Panel
                title={m.documentsTitle}
                description={m.documentsDescription}
                icon="list"
              >
                {loadingDocuments.value ? (
                  <div class="document-detail-page__loading-copy">
                    {m.documentsLoading}
                  </div>
                ) : documents.value.length === 0 ? (
                  <EmptyState
                    title={m.documentsTitle}
                    description={m.documentsEmpty}
                    tone="warning"
                    actionLabel={m.documentsRefresh}
                    onAction$={async () =>
                      selectedPerson.value &&
                      (await loadDocumentsForPerson$(selectedPerson.value.id))
                    }
                  />
                ) : (
                  <div class="document-detail-page__document-list">
                    {documents.value.map((item) => {
                      const isSelected = selectedDocument.value?.id === item.id;

                      return (
                        <article
                          key={item.id}
                          class={`document-detail-page__doc-card${isSelected ? ' document-detail-page__doc-card--selected' : ''}`}
                        >
                          <div class="document-detail-page__doc-main">
                            <div class="document-detail-page__doc-icon">
                              <AppIcon
                                intent={
                                  getPreviewKind(item.mimeType) === 'download'
                                    ? 'download'
                                    : 'view'
                                }
                                size="sm"
                              />
                            </div>
                            <div class="document-detail-page__doc-copy">
                              <strong>{item.documentName}</strong>
                              <span>
                                {item.filePath?.split('/').pop() ||
                                  'Sin archivo'}
                              </span>
                              <div class="document-detail-page__doc-meta">
                                <Badge size="sm" tone="neutral">
                                  {getDocumentContextLabel(item)}
                                </Badge>
                                <small>
                                  {m.documentDateLabel}:{' '}
                                  {formatDateLabel(item.deliveryDate, m.noData)}
                                </small>
                              </div>
                            </div>
                          </div>

                          <Button
                            variant={isSelected ? 'secondary' : 'primary'}
                            iconLeft="view"
                            onClick$={async () => await openDocument$(item.id)}
                          >
                            {m.documentSelectButton}
                          </Button>
                        </article>
                      );
                    })}
                  </div>
                )}
              </Panel>

              {selectedDocument.value && (
                <article class="document-detail-page__result-card">
                  <header class="document-detail-page__hero">
                    <div class="document-detail-page__hero-icon">
                      <AppIcon
                        intent={
                          getPreviewKind(selectedDocument.value.mimeType) ===
                          'download'
                            ? 'download'
                            : 'view'
                        }
                        size="md"
                      />
                    </div>
                    <div class="document-detail-page__hero-copy">
                      <span class="document-detail-page__hero-eyebrow">
                        {m.detailTitle}
                      </span>
                      <h2>{selectedDocument.value.documentName}</h2>
                      <p>
                        {selectedDocument.value.filePath?.split('/').pop() ||
                          m.noData}
                      </p>
                      <div class="document-detail-page__hero-badges">
                        <Badge size="sm" tone="primary">
                          {selectedDocument.value.mimeType || m.noData}
                        </Badge>
                        <Badge size="sm" tone="neutral">
                          ID {selectedDocument.value.id}
                        </Badge>
                        <Badge size="sm" tone="warning">
                          {getDocumentContextLabel(selectedDocument.value)}
                        </Badge>
                      </div>
                    </div>
                  </header>

                  <div class="document-detail-page__result-body">
                    <section class="document-detail-page__section">
                      <div class="document-detail-page__section-title">
                        {m.detailTitle}
                      </div>
                      <div class="document-detail-page__grid">
                        <div class="document-detail-page__row">
                          <span>{m.detailMimeLabel}</span>
                          <strong>
                            {selectedDocument.value.mimeType || m.noData}
                          </strong>
                        </div>
                        <div class="document-detail-page__row">
                          <span>{m.detailDeliveryDateLabel}</span>
                          <strong>
                            {formatDateLabel(
                              selectedDocument.value.deliveryDate,
                              m.noData,
                            )}
                          </strong>
                        </div>
                        <div class="document-detail-page__row document-detail-page__row--full">
                          <span>{m.detailNotesLabel}</span>
                          <strong>
                            {selectedDocument.value.notes?.trim() || m.noData}
                          </strong>
                        </div>
                      </div>
                    </section>

                    <section class="document-detail-page__section">
                      <div class="document-detail-page__section-title">
                        {m.detailPersonTitle}
                      </div>
                      <div class="document-detail-page__mini-person">
                        <Avatar
                          name={selectedPerson.value.fullName}
                          src={resolvePhotoUrl(selectedPerson.value.photoUrl)}
                          size="md"
                        />
                        <div class="document-detail-page__mini-person-copy">
                          <strong>{selectedPerson.value.fullName}</strong>
                          <span>{selectedPerson.value.curp}</span>
                        </div>
                      </div>
                    </section>

                    <section class="document-detail-page__section">
                      <div class="document-detail-page__section-title">
                        {m.detailContextTitle}
                      </div>
                      <div class="document-detail-page__context-list">
                        <div class="document-detail-page__context-item">
                          <span>{m.detailStudentLabel}</span>
                          {selectedDocument.value.studentId ? (
                            <Badge size="sm" tone="primary">
                              {selectedDocument.value.studentCode
                                ? `${selectedDocument.value.studentCode} · `
                                : ''}
                              {selectedDocument.value.studentName || m.noData}
                            </Badge>
                          ) : (
                            <strong>{m.detailStudentEmpty}</strong>
                          )}
                        </div>
                        <div class="document-detail-page__context-item">
                          <span>{m.detailStaffLabel}</span>
                          {selectedDocument.value.staffId ? (
                            <Badge size="sm" tone="warning">
                              {selectedDocument.value.employeeCode
                                ? `${selectedDocument.value.employeeCode} · `
                                : ''}
                              {selectedDocument.value.staffName || m.noData}
                            </Badge>
                          ) : (
                            <strong>{m.detailStaffEmpty}</strong>
                          )}
                        </div>
                        {!selectedDocument.value.studentId &&
                          !selectedDocument.value.staffId && (
                            <div class="document-detail-page__context-item">
                              <span>{m.documentContextLabel}</span>
                              <Badge size="sm" tone="neutral">
                                {m.detailGeneralBadge}
                              </Badge>
                            </div>
                          )}
                      </div>
                    </section>

                    <section class="document-detail-page__section">
                      <div class="document-detail-page__section-title">
                        {m.detailAuditTitle}
                      </div>
                      <div class="document-detail-page__grid">
                        <div class="document-detail-page__row">
                          <span>{m.detailCreatedByLabel}</span>
                          <strong>
                            {selectedDocument.value.createdByName ||
                              selectedDocument.value.uploadedBy ||
                              m.noData}
                          </strong>
                        </div>
                        <div class="document-detail-page__row">
                          <span>{m.detailUpdatedByLabel}</span>
                          <strong>
                            {selectedDocument.value.updatedByName || m.noData}
                          </strong>
                        </div>
                        <div class="document-detail-page__row">
                          <span>{m.detailCreatedAtLabel}</span>
                          <strong>
                            {formatDateLabel(
                              selectedDocument.value.createdAt,
                              m.noData,
                            )}
                          </strong>
                        </div>
                        <div class="document-detail-page__row">
                          <span>{m.detailUpdatedAtLabel}</span>
                          <strong>
                            {formatDateLabel(
                              selectedDocument.value.updatedAt,
                              m.noData,
                            )}
                          </strong>
                        </div>
                      </div>
                    </section>
                  </div>

                  <footer class="document-detail-page__actions">
                    <Button
                      variant="secondary"
                      iconLeft="view"
                      onClick$={openFileViewer$}
                    >
                      {m.viewFileButton}
                    </Button>
                    <Button iconLeft="edit" onClick$={goToEdit$}>
                      {m.editMetadataButton}
                    </Button>
                    <Button
                      variant="ghost"
                      iconLeft="back"
                      onClick$={goBackToDocuments$}
                    >
                      {m.backToDocumentsButton}
                    </Button>
                  </footer>
                </article>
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
