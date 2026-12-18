import { createContext, useContext, type ReactNode } from 'react';
import type { BaseGerencialStorageScope } from './baseGerencialStorage';

const BaseGerencialStorageScopeContext = createContext<BaseGerencialStorageScope>('base');

export function BaseGerencialStorageScopeProvider({
  scope,
  children,
}: {
  scope: BaseGerencialStorageScope;
  children: ReactNode;
}) {
  return (
    <BaseGerencialStorageScopeContext.Provider value={scope}>
      {children}
    </BaseGerencialStorageScopeContext.Provider>
  );
}

export function useBaseGerencialStorageScope(): BaseGerencialStorageScope {
  return useContext(BaseGerencialStorageScopeContext);
}
