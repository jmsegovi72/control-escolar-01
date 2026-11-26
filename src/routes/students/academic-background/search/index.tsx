import {
  $,
  component$,
  useComputed$,
  useSignal,
  useTask$,
  useVisibleTask$,
} from '@builder.io/qwik';
import type { DocumentHead } from '@builder.io/qwik-city';
import { useNavigate } from '@builder.io/qwik-city';
import { AuthenticatedShell } from '~/components/layout/AuthenticatedShell/AuthenticatedShell';
import { appConfig } from '~/config/app.config';
import { messages } from '~/config/messages';
import { ROUTES } from '~/config/routes';
import { academicBackgroundService } from '~/services/academic-background/academic-background.service';
import { catalogService } from '~/services/catalog/catalog.service';
import type { AcademicBackgroundRecord } from '~/types/academic-background.types';
import type { Municipality, State } from '~/types/catalog.types';
import {
  ActionHeader,
  Button,
  DataTable,
  Field,
  Input,
  Panel,
  Select,
} from '~/ui';
import { AppIcon } from '~/ui/icons';
import { DEFAULT_DATA_TABLE_PAGE_SIZE_OPTIONS } from '~/ui/patterns/DataTable/data-table.config';
import type {
  DataTableAction,
  DataTableColumn,
} from '~/ui/patterns/DataTable/data-table.types';
import { normalizeError } from '~/utils/api-error';
import '../../../persons/demographics/search/search.css';

const m = messages.students.academicBackgroundSearch;
type Row = Record<string, unknown> & AcademicBackgroundRecord;

export default component$(() => {
  const nav = useNavigate();
  const rows = useSignal<Row[]>([]);
  const total = useSignal(0);
  const page = useSignal(1);
  const limit = useSignal(10);
  const loading = useSignal(false);
  const searched = useSignal(false);
  const error = useSignal('');
  const showFilters = useSignal(false);
  const searchTerm = useSignal('');
  const appliedSearchTerm = useSignal('');
  const fullName = useSignal('');
  const curp = useSignal('');
  const studentCode = useSignal('');
  const stateId = useSignal('');
  const municipalityId = useSignal('');
  const states = useSignal<State[]>([]);
  const municipalities = useSignal<Municipality[]>([]);
  const stateName = useComputed$(
    () =>
      states.value.find((item) => String(item.id) === stateId.value)?.name ??
      '',
  );
  const municipalityName = useComputed$(
    () =>
      municipalities.value.find(
        (item) => String(item.id) === municipalityId.value,
      )?.municipality ?? '',
  );
  const activeAdvanced = useComputed$(
    () =>
      [
        fullName.value,
        curp.value,
        studentCode.value,
        stateId.value,
        municipalityId.value,
      ].filter(Boolean).length,
  );
  const activeCount = useComputed$(
    () => activeAdvanced.value + (appliedSearchTerm.value ? 1 : 0),
  );
  const info = useComputed$(() => {
    const count = activeCount.value;
    if (!searched.value && !count) return m.filtersInfoEmpty;
    const suffix =
      total.value === 1 ? m.resultWordSingular : m.resultWordPlural;
    if (!count) return `Sin filtros activos · ${total.value} ${suffix}`;
    const word = count === 1 ? m.filterWordSingular : m.filterWordPlural;
    const active =
      count === 1 ? m.filtersInfoActiveSingular : m.filtersInfoActive;
    return searched.value
      ? `${count} ${word} ${active} · ${total.value} ${suffix}`
      : `${count} ${word} ${active} · ${m.filtersInfoReady}`;
  });
  const stateOptions = useComputed$(() => [
    { value: '', label: m.statePlaceholder },
    ...states.value.map((item) => ({
      value: String(item.id),
      label: item.name,
    })),
  ]);
  const municipalityOptions = useComputed$(() => [
    { value: '', label: m.municipalityPlaceholder },
    ...municipalities.value.map((item) => ({
      value: String(item.id),
      label: item.municipality,
    })),
  ]);
  const search$ = $(async () => {
    loading.value = true;
    searched.value = true;
    error.value = '';
    try {
      const response = await academicBackgroundService.findMany({
        searchTerm: appliedSearchTerm.value || undefined,
        fullName: fullName.value || undefined,
        curp: curp.value || undefined,
        studentCode: studentCode.value || undefined,
        stateName: stateName.value || undefined,
        municipalityName: municipalityName.value || undefined,
        page: page.value,
        limit: limit.value,
      });
      rows.value = response.data.map((item) => ({ ...item }));
      total.value = response.total ?? response.meta?.totalRecords ?? 0;
    } catch (cause) {
      rows.value = [];
      total.value = 0;
      error.value = normalizeError(cause, messages.errors.searchFailed).message;
    } finally {
      loading.value = false;
    }
  });
  useVisibleTask$(async () => {
    try {
      states.value = await catalogService.getStates();
    } catch {
      states.value = [];
    }
  });
  useTask$(async ({ track }) => {
    const id = track(() => stateId.value);
    municipalityId.value = '';
    if (!id) {
      municipalities.value = [];
      return;
    }
    try {
      municipalities.value = await catalogService.getMunicipalities({
        stateId: Number(id),
      });
    } catch {
      municipalities.value = [];
    }
  });
  const clear$ = $(() => {
    searchTerm.value = '';
    appliedSearchTerm.value = '';
    fullName.value = '';
    curp.value = '';
    studentCode.value = '';
    stateId.value = '';
    municipalityId.value = '';
    rows.value = [];
    total.value = 0;
    page.value = 1;
    searched.value = false;
    error.value = '';
    showFilters.value = false;
  });
  const columns: DataTableColumn<Row>[] = [
    { key: 'studentFullName', label: m.columns.student, width: '16rem' },
    { key: 'studentCode', label: m.columns.studentCode, width: '10rem' },
    { key: 'studentCurp', label: m.columns.curp, width: '13rem' },
    { key: 'schoolName', label: m.columns.school, width: '16rem' },
    { key: 'schoolCct', label: m.columns.cct, width: '10rem' },
    { key: 'schoolState', label: m.columns.state, width: '10rem' },
    {
      key: 'schoolMunicipality',
      label: m.columns.municipality,
      width: '10rem',
    },
    { key: 'professionalDegree', label: m.columns.degree, width: '12rem' },
    {
      key: 'average',
      label: m.columns.average,
      width: '7rem',
      align: 'center',
    },
  ];
  const actions: DataTableAction<Row>[] = [
    {
      label: m.actions.view,
      icon: 'view',
      onClick$: $(
        async (row) =>
          await nav(
            `${ROUTES.STUDENTS_ACADEMIC_BACKGROUND_DETAIL}?id=${row.id}`,
          ),
      ),
    },
    {
      label: m.actions.edit,
      icon: 'edit',
      onClick$: $(
        async (row) =>
          await nav(`${ROUTES.STUDENTS_ACADEMIC_BACKGROUND_EDIT}?id=${row.id}`),
      ),
    },
  ];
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
      <div class="demographics-search-page">
        <div class="demographics-search-page__content">
          <section class="demographics-search__filters-panel">
            <form
              class="demographics-search__filters-form"
              preventdefault:submit
              onSubmit$={async () => {
                appliedSearchTerm.value = searchTerm.value.trim();
                page.value = 1;
                await search$();
              }}
            >
              <div class="demographics-search__filters-top">
                <div class="demographics-search__global">
                  <Input
                    iconLeft="search"
                    placeholder={m.searchPlaceholder}
                    value={searchTerm.value}
                    onInput$={(event) => {
                      searchTerm.value = (
                        event.target as HTMLInputElement
                      ).value;
                    }}
                  />
                </div>
                <div class="demographics-search__top-actions">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    active={showFilters.value}
                    iconLeft="filter"
                    onClick$={() => {
                      showFilters.value = !showFilters.value;
                    }}
                  >
                    <span class="demographics-search__toggle-content">
                      <span>{m.advancedToggle}</span>
                      {activeAdvanced.value > 0 && (
                        <span class="demographics-search__active-count">
                          {activeAdvanced.value}
                        </span>
                      )}
                      <span
                        class="demographics-search__toggle-chevron"
                        data-open={showFilters.value ? 'true' : undefined}
                      >
                        <AppIcon intent="chevron-down" size="xs" />
                      </span>
                    </span>
                  </Button>
                  <Button type="submit" size="sm" iconLeft="search">
                    {m.applyFilters}
                  </Button>
                </div>
              </div>
              <div
                class="demographics-search__advanced"
                data-open={showFilters.value ? 'true' : undefined}
              >
                <div class="demographics-search__advanced-grid demographics-search__advanced-grid--three">
                  <Field label={m.fieldFullName}>
                    <Input
                      value={fullName.value}
                      onInput$={(event) => {
                        fullName.value = (
                          event.target as HTMLInputElement
                        ).value;
                      }}
                    />
                  </Field>
                  <Field label={m.fieldCurp}>
                    <Input
                      value={curp.value}
                      onInput$={(event) => {
                        curp.value = (event.target as HTMLInputElement).value;
                      }}
                    />
                  </Field>
                  <Field label={m.fieldStudentCode}>
                    <Input
                      value={studentCode.value}
                      onInput$={(event) => {
                        studentCode.value = (
                          event.target as HTMLInputElement
                        ).value;
                      }}
                    />
                  </Field>
                </div>
                <div class="demographics-search__advanced-grid demographics-search__advanced-grid--two">
                  <Field label={m.fieldState}>
                    <Select
                      value={stateId.value}
                      options={stateOptions.value}
                      onChange$={(value) => {
                        stateId.value = value;
                      }}
                    />
                  </Field>
                  <Field label={m.fieldMunicipality}>
                    <Select
                      value={municipalityId.value}
                      options={municipalityOptions.value}
                      disabled={!stateId.value}
                      onChange$={(value) => {
                        municipalityId.value = value;
                      }}
                    />
                  </Field>
                </div>
                <div class="demographics-search__filters-footer">
                  <span class="demographics-search__filters-info">
                    {info.value}
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    iconLeft="cancel"
                    onClick$={clear$}
                  >
                    {m.clearFilters}
                  </Button>
                </div>
              </div>
              {!showFilters.value && (
                <div class="demographics-search__filters-footer">
                  <span class="demographics-search__filters-info">
                    {info.value}
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    iconLeft="cancel"
                    onClick$={clear$}
                  >
                    {m.clearFilters}
                  </Button>
                </div>
              )}
            </form>
          </section>
          {error.value && (
            <Panel variant="outlined" title={m.errorTitle}>
              {error.value}
            </Panel>
          )}
          <section class="demographics-search__table-card">
            <div class="demographics-search__table-meta">
              <strong>Resultados</strong>
              <span>{info.value}</span>
            </div>
            <DataTable
              columns={columns}
              rows={rows.value}
              actions={actions}
              actionMode="menu"
              loading={loading.value}
              searchable={false}
              hasActiveFilters={activeCount.value > 0}
              emptyTitle={searched.value ? m.emptyTitle : m.emptyIdleTitle}
              emptyDescription={
                searched.value ? m.emptyDescription : m.emptyIdleDescription
              }
              stickyHeader
              pagination={{
                page: page.value,
                limit: limit.value,
                total: total.value,
              }}
              pageSizeOptions={[...DEFAULT_DATA_TABLE_PAGE_SIZE_OPTIONS]}
              onPage$={async (next) => {
                page.value = next;
                await search$();
              }}
              onLimit$={async (next) => {
                limit.value = next;
                page.value = 1;
                await search$();
              }}
            />
          </section>
        </div>
      </div>
    </AuthenticatedShell>
  );
});

export const head: DocumentHead = { title: `${appConfig.name} | ${m.title}` };
