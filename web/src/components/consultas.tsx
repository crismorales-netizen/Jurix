import { BotonEnviar } from "@/components/boton-enviar";
import { Insignia } from "@/components/ui";
import { ESTADOS_CONSULTA, etiqueta, fechaHora } from "@/lib/catalogos";

export type Consulta = {
  id: string;
  asunto: string;
  estado: string;
  creado_en: string;
  mensajes: { id: string; de_cliente: boolean; contenido: string; creado_en: string; autor: string | null }[];
};

type Accion = (form: FormData) => Promise<void>;

/** Conversaciones del cliente con sus abogados. `lado` indica quién está mirando. */
export function Consultas({
  consultas,
  lado,
  expedienteId,
  responder,
  cerrar,
}: {
  consultas: Consulta[];
  lado: "cliente" | "estudio";
  expedienteId: string;
  responder?: Accion;
  cerrar?: Accion;
}) {
  if (consultas.length === 0) {
    return <p className="text-sm text-slate-500">{lado === "cliente" ? "Todavía no hiciste consultas sobre este caso." : "El cliente no hizo consultas."}</p>;
  }
  // Lo que espera acción de quien mira aparece abierto.
  const abierta = lado === "cliente" ? "respondida" : "pendiente";
  return (
    <ul className="space-y-3">
      {consultas.map((c) => (
        <li key={c.id}>
          <details open={c.estado === abierta} className="rounded-md border border-slate-200">
            <summary className="flex cursor-pointer items-center justify-between gap-3 px-4 py-3 text-sm">
              <span className="min-w-0 break-words font-medium">{c.asunto}</span>
              <Insignia tono={c.estado === "pendiente" ? "ambar" : c.estado === "respondida" ? "verde" : "gris"}>
                {etiqueta(ESTADOS_CONSULTA, c.estado)}
              </Insignia>
            </summary>
            <div className="space-y-3 border-t border-slate-100 p-4">
              {c.mensajes.map((m) => {
                const propio = m.de_cliente === (lado === "cliente");
                return (
                  <div key={m.id} className={propio ? "ml-8" : "mr-8"}>
                    <div className={`rounded-lg px-3 py-2 text-sm ${propio ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-900"}`}>
                      <p className="whitespace-pre-wrap break-words">{m.contenido}</p>
                    </div>
                    <div className={`mt-1 text-xs text-slate-500 ${propio ? "text-right" : ""}`}>
                      {m.autor ?? (m.de_cliente ? "Cliente" : "Estudio")} · {fechaHora(m.creado_en)}
                    </div>
                  </div>
                );
              })}
              {responder && (
                <form action={responder} className="space-y-2 pt-1">
                  <input type="hidden" name="expediente_id" value={expedienteId} />
                  <input type="hidden" name="consulta_id" value={c.id} />
                  <textarea
                    name="mensaje"
                    aria-label="Mensaje"
                    required
                    maxLength={5000}
                    rows={2}
                    placeholder={lado === "cliente" ? "Escribe otro mensaje…" : "Responder al cliente…"}
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                  />
                  <BotonEnviar variante="secundario" enviando="Enviando…">Enviar</BotonEnviar>
                </form>
              )}
              {cerrar && c.estado !== "cerrada" && (
                <form action={cerrar}>
                  <input type="hidden" name="expediente_id" value={expedienteId} />
                  <input type="hidden" name="consulta_id" value={c.id} />
                  <button type="submit" className="text-xs text-slate-500 underline">Cerrar consulta</button>
                </form>
              )}
            </div>
          </details>
        </li>
      ))}
    </ul>
  );
}
