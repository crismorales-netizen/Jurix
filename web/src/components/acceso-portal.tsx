"use client";

import { useActionState, useState } from "react";
import { invitarAlPortal, revocarAccesoPortal, type EstadoInvitacion } from "@/app/(app)/clientes/portal-actions";
import { Aviso, Boton, Campo, Insignia, Tarjeta } from "@/components/ui";
import { fecha } from "@/lib/catalogos";

type Acceso = { id: string; email: string; expira_en: string; aceptado_en: string | null };

/** Quién puede entrar al portal en nombre del cliente, y cómo invitarlo. */
export function AccesoPortal({
  clienteId,
  emailCliente,
  accesos,
  puedeEditar,
}: {
  clienteId: string;
  emailCliente: string | null;
  accesos: Acceso[];
  puedeEditar: boolean;
}) {
  const [estado, invitar, enviando] = useActionState<EstadoInvitacion, FormData>(invitarAlPortal, {});
  const [copiado, setCopiado] = useState(false);
  const mensaje = `Hola, ingresa a este enlace para ver el avance de tu caso, hacer consultas y enviar documentos: ${estado.enlace ?? ""}`;

  return (
    <Tarjeta titulo="Acceso al portal del cliente">
      <ul className="mb-4 space-y-2 text-sm">
        {accesos.map((a) => (
          <li key={a.id} className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="truncate">{a.email}</div>
              <div className="text-xs text-slate-500">
                {a.aceptado_en ? `Desde ${fecha(a.aceptado_en)}` : `Invitación hasta ${fecha(a.expira_en)}`}
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <Insignia tono={a.aceptado_en ? "verde" : "ambar"}>{a.aceptado_en ? "Activo" : "Invitado"}</Insignia>
              {puedeEditar && (
                <form action={revocarAccesoPortal}>
                  <input type="hidden" name="cliente_id" value={clienteId} />
                  <input type="hidden" name="acceso_id" value={a.id} />
                  <button type="submit" className="text-xs text-slate-400 hover:text-red-600">Quitar</button>
                </form>
              )}
            </div>
          </li>
        ))}
        {accesos.length === 0 && <li className="text-slate-500">El cliente aún no tiene acceso.</li>}
      </ul>
      {puedeEditar && (
        <form action={invitar} className="space-y-3 border-t border-slate-100 pt-4">
          <Aviso error={estado.error} />
          <input type="hidden" name="cliente_id" value={clienteId} />
          <Campo
            etiqueta="Email del cliente"
            nombre="email"
            type="email"
            requerido
            defaultValue={emailCliente ?? ""}
            ayuda="Deberá crear su cuenta con este mismo email."
          />
          <Boton type="submit" variante="secundario" disabled={enviando}>Generar enlace de invitación</Boton>
        </form>
      )}
      {estado.enlace && (
        <div className="mt-4 space-y-2 rounded-md bg-sky-50 p-3 text-sm text-sky-900">
          <p>Envía este enlace a {estado.email}. Vale 14 días y no se volverá a mostrar.</p>
          <input readOnly aria-label="Enlace de invitación" value={estado.enlace} onFocus={(e) => e.target.select()} className="w-full rounded border border-sky-200 bg-white px-2 py-1 text-xs" />
          <div className="flex gap-4 text-xs">
            <button
              type="button"
              className="underline"
              onClick={async () => {
                await navigator.clipboard.writeText(estado.enlace!);
                setCopiado(true);
              }}
            >
              {copiado ? "Copiado" : "Copiar"}
            </button>
            <a href={`https://wa.me/?text=${encodeURIComponent(mensaje)}`} target="_blank" rel="noreferrer" className="underline">
              Enviar por WhatsApp
            </a>
          </div>
        </div>
      )}
    </Tarjeta>
  );
}
