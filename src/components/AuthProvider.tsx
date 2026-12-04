"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { sortStoresByDisplayOrder } from "@/lib/transfer-utils";
import type { Profile, Store } from "@/types/database";

interface AuthContextValue {
  profile: Profile | null;
  stores: Store[];
  loading: boolean;
  error: string | null;
  isMaster: boolean;
  refreshProfile: () => Promise<void>;
  refreshStores: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  profile: null,
  stores: [],
  loading: true,
  error: null,
  isMaster: false,
  refreshProfile: async () => {},
  refreshStores: async () => {},
  signOut: async () => {},
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [stores, setStores] = useState<Store[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!isSupabaseConfigured()) {
      setError(
        "Supabase não configurado. Defina NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_ANON_KEY no .env.local."
      );
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const supabase = createClient();
      const {
        data: { user },
        error: userErr,
      } = await supabase.auth.getUser();

      if (userErr || !user) {
        router.replace("/login");
        return;
      }

      const [profileRes, storesRes] = await Promise.all([
        supabase
          .from("profiles")
          .select("*, store:stores(*)")
          .eq("id", user.id)
          .maybeSingle(),
        supabase.from("stores").select("*").order("tipo").order("sigla"),
      ]);

      if (storesRes.data) {
        setStores(sortStoresByDisplayOrder(storesRes.data as Store[]));
      }

      if (profileRes.error) {
        setError(
          `Erro ao carregar perfil: ${profileRes.error.message}. Verifique se o schema.sql foi executado.`
        );
      } else if (!profileRes.data) {
        setError(
          `Seu usuário (${user.email}) está autenticado, mas ainda não possui registro na tabela public.profiles. Veja o passo "Criar primeiro usuário Master" no README.md.`
        );
      } else {
        setProfile(profileRes.data as Profile);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao conectar ao Supabase.");
    } finally {
      setLoading(false);
    }
  }, [router]);

  const refreshStores = useCallback(async () => {
    if (!isSupabaseConfigured()) return;
    const supabase = createClient();
    const { data } = await supabase
      .from("stores")
      .select("*")
      .order("tipo")
      .order("sigla");
    if (data) setStores(sortStoresByDisplayOrder(data as Store[]));
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const signOut = useCallback(async () => {
    if (isSupabaseConfigured()) {
      const supabase = createClient();
      await supabase.auth.signOut();
    }
    router.replace("/login");
    router.refresh();
  }, [router]);

  return (
    <AuthContext.Provider
      value={{
        profile,
        stores,
        loading,
        error,
        isMaster: profile?.role === "master",
        refreshProfile: loadData,
        refreshStores,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
