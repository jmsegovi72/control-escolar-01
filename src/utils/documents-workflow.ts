import {
  type ModuleWorkState,
  moduleWorkContext,
} from '~/utils/module-work-context';

export type DocumentsWorkState = ModuleWorkState & {
  filters: Record<string, never>;
  stack?: string[];
};

export const DOCUMENTS_MODULE = 'documents';
export const DOCUMENTS_PATH = '/persons/documents';

export const documentsWorkflow = {
  clear(): void {
    moduleWorkContext.clear(DOCUMENTS_MODULE);
  },

  getState(): DocumentsWorkState | null {
    return moduleWorkContext.get(DOCUMENTS_MODULE) as DocumentsWorkState | null;
  },

  getReturnPath(): string {
    return this.getState()?.returnPath ?? DOCUMENTS_PATH;
  },

  saveReturnPath(returnPath: string): void {
    moduleWorkContext.save({
      filters: {},
      module: DOCUMENTS_MODULE,
      returnPath,
    } as DocumentsWorkState);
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

    moduleWorkContext.save({
      filters: {},
      module: DOCUMENTS_MODULE,
      returnPath: DOCUMENTS_PATH,
      stack: [...stack, path],
    } as DocumentsWorkState);
  },

  pop(): string | null {
    const state = this.getState();
    const stack = state?.stack ?? [];

    if (stack.length === 0) {
      return null;
    }

    const nextStack = stack.slice(0, -1);
    const lastPath = stack[stack.length - 1] ?? null;

    moduleWorkContext.save({
      filters: {},
      module: DOCUMENTS_MODULE,
      returnPath: DOCUMENTS_PATH,
      stack: nextStack,
    } as DocumentsWorkState);

    return lastPath;
  },
};
