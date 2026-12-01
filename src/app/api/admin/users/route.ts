import { NextResponse } from "next/server";
import { createClient as createAdminClient } from "@supabase/supabase-js";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !serviceRoleKey) {
      return NextResponse.json(
        {
          error:
            "SUPABASE_SERVICE_ROLE_KEY não configurada no servidor. Configure na Vercel/.env.local ou crie o usuário diretamente no painel do Supabase (veja o README.md).",
        },
        { status: 501 }
      );
    }

    // 1. Verifica que quem está chamando é um usuário autenticado com role = 'master'
    const supabaseServer = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabaseServer.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
    }

    const { data: callerProfile } = await supabaseServer
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();

    if (callerProfile?.role !== "master") {
      return NextResponse.json(
        { error: "Acesso negado. Apenas Master pode criar usuários." },
        { status: 403 }
      );
    }

    const body = (await request.json()) as {
      email?: string;
      password?: string;
      nome?: string;
      role?: "master" | "loja";
      store_id?: string | null;
    };

    const email = (body.email ?? "").trim().toLowerCase();
    const password = body.password ?? "";
    const nome = (body.nome ?? "").trim();
    const role = body.role === "master" ? "master" : "loja";
    const storeId = role === "loja" ? body.store_id ?? null : null;

    if (!email || password.length < 6) {
      return NextResponse.json(
        { error: "Informe um e-mail válido e senha com no mínimo 6 caracteres." },
        { status: 400 }
      );
    }

    if (role === "loja" && !storeId) {
      return NextResponse.json(
        { error: "Selecione a Loja/ER vinculada a este usuário." },
        { status: 400 }
      );
    }

    // 2. Cria usuário no Supabase Auth usando Service Role Key (server-side)
    const admin = createAdminClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const { data: created, error: createErr } =
      await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
      });

    if (createErr || !created.user) {
      return NextResponse.json(
        { error: createErr?.message ?? "Erro ao criar conta no Auth." },
        { status: 400 }
      );
    }

    const { error: profileErr } = await admin.from("profiles").upsert({
      id: created.user.id,
      email,
      nome: nome || email,
      role,
      store_id: storeId,
    });

    if (profileErr) {
      return NextResponse.json(
        { error: `Conta criada, mas erro ao gravar perfil: ${profileErr.message}` },
        { status: 500 }
      );
    }

    return NextResponse.json({ ok: true, id: created.user.id });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Erro interno." },
      { status: 500 }
    );
  }
}
