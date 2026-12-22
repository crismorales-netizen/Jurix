import { Aviso, Boton, Tarjeta } from "@/components/ui";
import { requerirUsuario } from "@/lib/sesion";
import { aceptarInvitacion, usarOtraCuenta } from "../../actions";

export default async function Invitacion({ params, searchParams }: PageProps<"/portal/invitacion/[token]">) {
  const { token } = await params;
  const { error } = (await searchParams) as Record<string, string | undefined>;
  const { email } = await requerirUsuario();

  return (
    <Tarjeta titulo="Acceso a tus casos">
      <Aviso error={error} />
      <p className="text-sm text-slate-700">
        Tu abogado te invitó a ver el avance de tus casos, hacerle consultas y enviarle documentos. Vas a entrar con la cuenta{" "}
        <strong className="break-all">{email}</strong>.
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-4">
        <form action={aceptarInvitacion}>
          <input type="hidden" name="token" value={token} />
          <Boton type="submit">Ver mis casos</Boton>
        </form>
        <form action={usarOtraCuenta}>
          <input type="hidden" name="token" value={token} />
          <button type="submit" className="text-sm text-slate-600 underline">Usar otra cuenta</button>
        </form>
      </div>
    </Tarjeta>
  );
}
