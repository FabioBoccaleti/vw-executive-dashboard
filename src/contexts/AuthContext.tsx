import { useState, useEffect, useCallback, type ReactNode } from 'react';
import type { SessionPayload, ModuleId, BrandId, VendasSubModuleId, FolhaSubModuleId, CentralVendasVWSubModuleId, CentralVendasAudiSubModuleId, EbitdaSubModuleId } from '@/lib/authTypes';
import { getSessionToken, saveSession, clearSession, apiLogin, apiLogout } from '@/lib/authClient';
import { AuthContext } from './authContextDef';
import type { AuthContextValue } from './authContextDef';

export type { AuthContextValue };

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<SessionPayload | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    // Sempre valida o token contra o servidor para obter permissões atualizadas
    async function validateSession() {
      const token = getSessionToken();
      if (!token) {
        setIsLoading(false);
        return;
      }
      // Em dev local, confia no sessionStorage diretamente sem chamar a API
      if (window.location.hostname === 'localhost') {
        const { getSessionData } = await import('@/lib/authClient');
        setSession(getSessionData());
        setIsLoading(false);
        return;
      }
      try {
        const res = await fetch('/api/auth/me', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const data = await res.json();
          // Atualiza localStorage com permissões frescas
          saveSession(token, data.session);
          setSession(data.session);
        } else {
          // Token inválido/expirado
          clearSession();
          setSession(null);
        }
      } catch {
        // Falha de rede — usa localStorage como fallback
        const { getSessionData } = await import('@/lib/authClient');
        setSession(getSessionData());
      } finally {
        setIsLoading(false);
      }
    }
    validateSession();
  }, []);

  const login = useCallback(async (username: string, password: string): Promise<string | null> => {
    const result = await apiLogin(username, password);
    if ('error' in result) return result.error;
    saveSession(result.token, result.session);
    setSession(result.session);
    return null;
  }, []);

  const logout = useCallback(async () => {
    await apiLogout();
    clearSession();
    setSession(null);
  }, []);

  const canAccessModule = useCallback((module: ModuleId): boolean => {
    if (!session) return false;
    if (session.role === 'admin') return true;
    return session.modules.includes(module);
  }, [session]);

  const canAccessBrand = useCallback((brand: BrandId): boolean => {
    if (!session) return false;
    if (session.role === 'admin') return true;
    return session.brands.includes(brand);
  }, [session]);

  const canAccessVendasSub = useCallback((sub: VendasSubModuleId): boolean => {
    if (!session) return false;
    if (session.role === 'admin') return true;
    return (session.vendasSubModules ?? []).includes(sub);
  }, [session]);

  const canAccessFolhaSub = useCallback((sub: FolhaSubModuleId): boolean => {
    if (!session) return false;
    if (session.role === 'admin') return true;
    return (session.folhaSubModules ?? []).includes(sub);
  }, [session]);

  const canAccessCentralVendasVWSub = useCallback((sub: CentralVendasVWSubModuleId): boolean => {
    if (!session) return false;
    if (session.role === 'admin') return true;
    return (session.centralVendasVWSubModules ?? []).includes(sub);
  }, [session]);

  const canAccessCentralVendasAudiSub = useCallback((sub: CentralVendasAudiSubModuleId): boolean => {
    if (!session) return false;
    if (session.role === 'admin') return true;
    return (session.centralVendasAudiSubModules ?? []).includes(sub);
  }, [session]);

  const canAccessEbitdaSub = useCallback((sub: EbitdaSubModuleId): boolean => {
    if (!session) return false;
    if (session.role === 'admin') return true;
    return (session.ebitdaSubModules ?? []).includes(sub);
  }, [session]);

  const isAdmin = useCallback((): boolean => {
    return session?.role === 'admin';
  }, [session]);

  return (
    <AuthContext.Provider value={{ session, isLoading, login, logout, canAccessModule, canAccessBrand, canAccessVendasSub, canAccessFolhaSub, canAccessCentralVendasVWSub, canAccessCentralVendasAudiSub, canAccessEbitdaSub, isAdmin }}>
      {children}
    </AuthContext.Provider>
  );
}
