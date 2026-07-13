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
import './view-file.css';

const m = messages.students.documentsFile;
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

const formatDateLabel = (value?: string | null): string => {
  if (!value) return 'Sin fecha';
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

const getPreviewKind = (mimeType?: string | null): PreviewKind => {
  const normalized = String(mimeType || '').toLowerCase();

  if (normalized.includes('pdf')) return 'pdf';
  if (normalized.startsWith('image/')) return 'image';
  if (normalized.startsWith('text/')) return 'text';

  return 'download';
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
  const loadingPreview = useSignal(false);

  const fileUrl = useSignal('');
  const fileName = useSignal('');
  const fileMimeType = useSignal('');

  const loading = useSignal(false);
  const error = useSignal('');
  const previewError = useSignal('');

  const previewKind = useComputed$<PreviewKind>(() =>
    getPreviewKind(fileMimeType.value || selectedDocument.value?.mimeType),
  );

  const personOptions = useComputed$(() =>
    personResults.value.map((person) => ({
      value: String(person.id),
      label: person.fullName,
      description: `${person.curp} - ID ${person.id}`,
    })),
  );

  const revokeFileUrl = $(() => {
    if (typeof window !== 'undefined' && fileUrl.value.startsWith('blob:')) {
      URL.revokeObjectURL(fileUrl.value);
    }
    fileUrl.value = '';
  });

  useTask$(({ track, cleanup }) => {
    const currentUrl = track(() => fileUrl.value);

    cleanup(() => {
      if (
        typeof window !== 'undefined' &&
        currentUrl &&
        currentUrl.startsWith('blob:')
      ) {
        URL.revokeObjectURL(currentUrl);
      }
    });
  });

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

  const loadDocumentPreview$ = $(async (documentId: number) => {
    loadingPreview.value = true;
    previewError.value = '';
    await revokeFileUrl();
    fileName.value = '';
    fileMimeType.value = '';

    try {
      const payload = await documentService.downloadFile(documentId);
      fileUrl.value = URL.createObjectURL(payload.blob);
      fileName.value = payload.fileName;
      fileMimeType.value = payload.mimeType;
    } catch (err) {
      previewError.value = normalizeError(
        err,
        m.previewErrorDescription,
      ).message;
    } finally {
      loadingPreview.value = false;
    }
  });

  const loadDocumentDetail$ = $(async (documentId: number) => {
    loadingDocument.value = true;
    previewError.value = '';
    error.value = '';

    try {
      const detail = await documentService.findOne(documentId);
      selectedDocument.value = detail;
      await loadDocumentPreview$(documentId);
    } catch (err) {
      error.value = normalizeError(err, m.previewErrorDescription).message;
      selectedDocument.value = null;
      await revokeFileUrl();
    } finally {
      loadingDocument.value = false;
    }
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
    previewError.value = '';
    fileName.value = '';
    fileMimeType.value = '';
    await revokeFileUrl();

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
    await nav(
      `${ROUTES.PERSONS_DOCUMENTS_FILE}?personId=${personId}&id=${documentId}`,
    );
  });

  const refreshDocuments$ = $(async () => {
    const personId = selectedPerson.value?.id;
    if (!personId) return;
    await loadDocumentsForPerson$(personId);
  });

  const selectPerson$ = $(async (person: PersonListItem) => {
    selectedPerson.value = person;
    selectedDocument.value = null;
    personQuery.value = '';
    personResults.value = [];
    error.value = '';
    previewError.value = '';
    fileName.value = '';
    fileMimeType.value = '';
    await revokeFileUrl();
    await loadDocumentsForPerson$(person.id);
    await nav(`${ROUTES.PERSONS_DOCUMENTS_FILE}?personId=${person.id}`);
  });

  const downloadCurrent$ = $(async () => {
    if (!selectedDocument.value?.id) return;

    if (!fileUrl.value && !loadingPreview.value) {
      await loadDocumentPreview$(selectedDocument.value.id);
    }

    if (!fileUrl.value) return;

    const link = document.createElement('a');
    link.href = fileUrl.value;
    link.download = fileName.value || `documento-${selectedDocument.value.id}`;
    document.body.appendChild(link);
    link.click();
    link.remove();
  });

  const showViewerState =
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
      <ActionHeader
        q:slot="hub-header"
        title={m.title}
        onBack$={async () => {
          const previousPath = documentsWorkflow.pop();

          if (previousPath) {
            await nav(previousPath);
            return;
          }

          await nav(ROUTES.PERSONS_DOCUMENTS);
        }}
      />

      <div class="document-file-page">
        <div class="document-file-page__content">
          {loading.value && (
            <Panel title={m.viewerLoading} description={m.viewerDescription}>
              <div class="document-file-page__loading" />
            </Panel>
          )}

          {!loading.value && error.value && (
            <Toast tone="danger" title={m.previewErrorTitle}>
              {error.value}
            </Toast>
          )}

          {!loading.value && !selectedPerson.value && (
            <div class="document-file-page__stage">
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

          {showViewerState && selectedPerson.value && (
            <div class="document-file-page__stage">
              <Panel
                title={m.selectedPersonTitle}
                description={m.selectedPersonDescription}
                icon="person"
              >
                <div class="document-file-page__person-card">
                  <Avatar
                    name={selectedPerson.value.fullName}
                    src={resolvePhotoUrl(selectedPerson.value.photoUrl)}
                    size="lg"
                  />
                  <div class="document-file-page__person-copy">
                    <strong>{selectedPerson.value.fullName}</strong>
                    <span>{selectedPerson.value.curp}</span>
                    <small>ID {selectedPerson.value.id}</small>
                  </div>
                  <Button
                    variant="secondary"
                    iconLeft="edit"
                    onClick$={async () =>
                      await nav(ROUTES.PERSONS_DOCUMENTS_FILE)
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
                  <div class="document-file-page__loading-copy">
                    {m.documentsLoading}
                  </div>
                ) : documents.value.length === 0 ? (
                  <EmptyState
                    title={m.documentsTitle}
                    description={m.documentsEmpty}
                    tone="warning"
                    actionLabel={m.documentsRefresh}
                    onAction$={refreshDocuments$}
                  />
                ) : (
                  <div class="document-file-page__document-list">
                    {documents.value.map((item) => {
                      const isSelected = selectedDocument.value?.id === item.id;

                      return (
                        <article
                          key={item.id}
                          class={`document-file-page__doc-card${isSelected ? ' document-file-page__doc-card--selected' : ''}`}
                        >
                          <div class="document-file-page__doc-main">
                            <div class="document-file-page__doc-icon">
                              <AppIcon
                                intent={
                                  getPreviewKind(item.mimeType) === 'image'
                                    ? 'view'
                                    : getPreviewKind(item.mimeType) ===
                                        'download'
                                      ? 'download'
                                      : 'list'
                                }
                                size="sm"
                              />
                            </div>
                            <div class="document-file-page__doc-copy">
                              <strong>{item.documentName}</strong>
                              <span>
                                {item.filePath?.split('/').pop() ||
                                  'Sin archivo'}
                              </span>
                              <div class="document-file-page__doc-meta">
                                <Badge size="sm" tone="neutral">
                                  {getDocumentContextLabel(item)}
                                </Badge>
                                <Badge
                                  size="sm"
                                  tone={
                                    getPreviewKind(item.mimeType) === 'download'
                                      ? 'warning'
                                      : 'success'
                                  }
                                >
                                  {getPreviewKind(item.mimeType) === 'download'
                                    ? m.downloadTag
                                    : m.inlineTag}
                                </Badge>
                                <small>
                                  {m.documentDateLabel}:{' '}
                                  {formatDateLabel(item.deliveryDate)}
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

              <Panel
                title={m.viewerTitle}
                description={m.viewerDescription}
                icon="download"
              >
                {!selectedDocument.value ? (
                  <EmptyState
                    title={m.viewerInitialTitle}
                    description={m.viewerInitialDescription}
                    tone="neutral"
                  />
                ) : (
                  <div class="document-file-page__viewer-shell">
                    <header class="document-file-page__viewer-header">
                      <div class="document-file-page__viewer-icon">
                        <AppIcon
                          intent={
                            previewKind.value === 'download'
                              ? 'download'
                              : previewKind.value === 'image'
                                ? 'view'
                                : 'list'
                          }
                          size="md"
                        />
                      </div>

                      <div class="document-file-page__viewer-copy">
                        <strong>{selectedDocument.value.documentName}</strong>
                        <span>
                          {fileName.value ||
                            selectedDocument.value.filePath?.split('/').pop() ||
                            'Sin archivo'}
                        </span>
                        <div class="document-file-page__viewer-badges">
                          <Badge size="sm" tone="neutral">
                            {getDocumentContextLabel(selectedDocument.value)}
                          </Badge>
                          <Badge
                            size="sm"
                            tone={
                              previewKind.value === 'download'
                                ? 'warning'
                                : 'success'
                            }
                          >
                            {previewKind.value === 'download'
                              ? m.downloadTag
                              : m.inlineTag}
                          </Badge>
                          <Badge size="sm" tone="primary">
                            {fileMimeType.value ||
                              selectedDocument.value.mimeType ||
                              'application/octet-stream'}
                          </Badge>
                        </div>
                      </div>
                    </header>

                    <div class="document-file-page__viewer-body">
                      {loadingDocument.value || loadingPreview.value ? (
                        <div class="document-file-page__viewer-state">
                          <div class="document-file-page__loading" />
                          <p>{m.viewerLoading}</p>
                        </div>
                      ) : previewError.value ? (
                        <EmptyState
                          title={m.previewErrorTitle}
                          description={previewError.value}
                          tone="danger"
                          actionLabel={m.documentsRefresh}
                          onAction$={async () =>
                            selectedDocument.value &&
                            (await loadDocumentPreview$(
                              selectedDocument.value.id,
                            ))
                          }
                        />
                      ) : previewKind.value === 'pdf' && fileUrl.value ? (
                        <iframe
                          class="document-file-page__viewer-frame"
                          src={fileUrl.value}
                          title={selectedDocument.value.documentName}
                        />
                      ) : previewKind.value === 'image' && fileUrl.value ? (
                        <div class="document-file-page__image-shell">
                          <img
                            class="document-file-page__viewer-image"
                            src={fileUrl.value}
                            alt={selectedDocument.value.documentName}
                          />
                        </div>
                      ) : previewKind.value === 'text' && fileUrl.value ? (
                        <iframe
                          class="document-file-page__viewer-frame"
                          src={fileUrl.value}
                          title={selectedDocument.value.documentName}
                        />
                      ) : (
                        <EmptyState
                          title={m.previewUnavailableTitle}
                          description={m.previewUnavailableDescription}
                          tone="warning"
                        />
                      )}
                    </div>

                    <div class="document-file-page__viewer-meta">
                      <div class="document-file-page__meta-row">
                        <span>{m.personLabel}</span>
                        <strong>{selectedPerson.value.fullName}</strong>
                      </div>
                      <div class="document-file-page__meta-row">
                        <span>{m.fileNameLabel}</span>
                        <strong>
                          {fileName.value ||
                            selectedDocument.value.filePath?.split('/').pop() ||
                            'Sin archivo'}
                        </strong>
                      </div>
                      <div class="document-file-page__meta-row">
                        <span>{m.mimeLabel}</span>
                        <strong>
                          {fileMimeType.value ||
                            selectedDocument.value.mimeType ||
                            'application/octet-stream'}
                        </strong>
                      </div>
                    </div>

                    <div class="document-file-page__viewer-actions">
                      <Button
                        variant="secondary"
                        iconLeft="refresh"
                        onClick$={async () => {
                          const personId = selectedPerson.value?.id;
                          if (!personId) return;
                          await nav(
                            `${ROUTES.PERSONS_DOCUMENTS_FILE}?personId=${personId}`,
                          );
                        }}
                      >
                        {m.viewAnotherButton}
                      </Button>
                      <Button
                        iconLeft="download"
                        disabled={
                          !selectedDocument.value || loadingPreview.value
                        }
                        onClick$={downloadCurrent$}
                      >
                        {m.downloadButton}
                      </Button>
                    </div>

                    <div class="document-file-page__viewer-hints">
                      <div class="document-file-page__hint">
                        <AppIcon intent="info" size="sm" />
                        <span>{m.hintInline}</span>
                      </div>
                    </div>
                  </div>
                )}
              </Panel>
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
