import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { consumirInvitacion } from "@/lib/invitacion-cookie";
import { crearClienteServidor } from "@/lib/supabase/server";

/** Confirma el email de registro (enlace enviado por Supabase Auth). */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const tokenHash = searchParams.get("token_hash");
  const tipo = searchParams.get("type") as EmailOtpType | null;
  const code = searchParams.get("code");
  const supabase = await crearClienteServidor();

  let ok = false;
  if (tokenHash && tipo) {
    ok = !(await supabase.auth.verifyOtp({ type: tipo, token_hash: tokenHash })).error;
  } else if (code) {
    ok = !(await supabase.auth.exchangeCodeForSession(code)).error;
  }
  const destino = request.nextUrl.clone();
  destino.search = "";
  destino.pathname = ok ? ((await consumirInvitacion()) ?? "/expedientes") : "/login";
  if (!ok) destino.searchParams.set("error", "El enlace no es válido o ya venció.");
  return NextResponse.redirect(destino);
}
