import type { StudentSearchResult } from '~/types/student.types';
import {
  type ModuleWorkState,
  moduleWorkContext,
} from '~/utils/module-work-context';

export type StudentSearchFilters = {
  searchTerm: string;
  firstName: string;
  firstLastName: string;
  secondLastName: string;
  curp: string;
  codeNumber: string;
  academicDiscipline: string;
  educationLevel: string;
  generation: string;
  semester: string;
  schoolYear: string;
  statusKey: string;
  stateName: string;
  municipalityName: string;
  isActive: string;
  limit: number;
  page: number;
};

export type StudentsWorkState = ModuleWorkState<StudentSearchResult> & {
  filters: StudentSearchFilters;
  stack?: string[];
};

export const STUDENTS_MODULE = 'students';
export const STUDENTS_SEARCH_PATH = '/students/search';

const EMPTY_STUDENT_FILTERS: StudentSearchFilters = {
  searchTerm: '',
  firstName: '',
  firstLastName: '',
  secondLastName: '',
  curp: '',
  codeNumber: '',
  academicDiscipline: '',
  educationLevel: '',
  generation: '',
  semester: '',
  schoolYear: '',
  statusKey: '',
  stateName: '',
  municipalityName: '',
  isActive: '',
  limit: 10,
  page: 1,
};

export const studentsWorkflow = {
  clear(): void {
    moduleWorkContext.clear(STUDENTS_MODULE);
  },

  getState(): StudentsWorkState | null {
    return moduleWorkContext.get<StudentSearchResult>(
      STUDENTS_MODULE,
    ) as StudentsWorkState | null;
  },

  getReturnPath(): string {
    return this.getState()?.returnPath ?? STUDENTS_SEARCH_PATH;
  },

  getSelectedStudent(): StudentSearchResult | null {
    return this.getState()?.selectedItem ?? null;
  },

  save(
    filters: StudentSearchFilters,
    selectedItem?: StudentSearchResult,
  ): void {
    const state = this.getState();

    moduleWorkContext.save<StudentSearchResult>({
      filters,
      module: STUDENTS_MODULE,
      returnPath: STUDENTS_SEARCH_PATH,
      selectedItem,
      stack: state?.stack ?? [],
    } as StudentsWorkState);
  },

  getStack(): string[] {
    return this.getState()?.stack ?? [];
  },

  push(path: string): void {
    const state = this.getState();
    const stack = state?.stack ?? [];

    if (stack[stack.length - 1] === path) {
      return;
    }

    moduleWorkContext.save<StudentSearchResult>({
      filters: state?.filters ?? { ...EMPTY_STUDENT_FILTERS },
      module: STUDENTS_MODULE,
      returnPath: STUDENTS_SEARCH_PATH,
      selectedItem: state?.selectedItem,
      stack: [...stack, path],
    } as StudentsWorkState);
  },

  pop(): string | null {
    const state = this.getState();
    const stack = state?.stack ?? [];

    if (stack.length === 0) {
      return null;
    }

    const nextStack = stack.slice(0, -1);
    const lastPath = stack[stack.length - 1] ?? null;

    moduleWorkContext.save<StudentSearchResult>({
      filters: state?.filters ?? { ...EMPTY_STUDENT_FILTERS },
      module: STUDENTS_MODULE,
      returnPath: STUDENTS_SEARCH_PATH,
      selectedItem: state?.selectedItem,
      stack: nextStack,
    } as StudentsWorkState);

    return lastPath;
  },
};
