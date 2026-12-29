import { createContext } from 'react';
import type { SessionPayload, ModuleId, BrandId, VendasSubModuleId, FolhaSubModuleId, CentralVendasVWSubModuleId, CentralVendasAudiSubModuleId, EbitdaSubModuleId } from '@/lib/authTypes';

export interface AuthContextValue {
  session: SessionPayload | null;
  isLoading: boolean;
  login: (username: string, password: string) => Promise<string | null>;
  logout: () => Promise<void>;
  canAccessModule: (module: ModuleId) => boolean;
  canAccessBrand: (brand: BrandId) => boolean;
  canAccessVendasSub: (sub: VendasSubModuleId) => boolean;
  canAccessFolhaSub: (sub: FolhaSubModuleId) => boolean;
  canAccessCentralVendasVWSub: (sub: CentralVendasVWSubModuleId) => boolean;
  canAccessCentralVendasAudiSub: (sub: CentralVendasAudiSubModuleId) => boolean;
  canAccessEbitdaSub: (sub: EbitdaSubModuleId) => boolean;
  isAdmin: () => boolean;
}

export const AuthContext = createContext<AuthContextValue | null>(null);
