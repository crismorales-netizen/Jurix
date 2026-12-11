import { Boton, Insignia, Tarjeta } from "@/components/ui";

export type Nota = {
  id: string;
  contenido: string;
  privada: boolean;
  creado_en: string;
  perfiles: { nombre_completo: string | null; email: string } | null;
};

/** Lista de notas y formulario para agregar una (cliente o expediente). */
export function Notas({
  notas,
  accion,
  campoOculto,
  puedeEditar,
}: {
  notas: Nota[];
  accion: (form: FormData) => Promise<void>;
  campoOculto: { nombre: string; valor: string };
  puedeEditar: boolean;
}) {
  return (
    <Tarjeta titulo="Notas">
      {puedeEditar && (
        <form action={accion} className="mb-4 space-y-2">
          <input type="hidden" name={campoOculto.nombre} value={campoOculto.valor} />
          <textarea
            name="contenido"
            required
            rows={2}
            placeholder="Escribe una nota…"
            className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
          />
          <div className="flex items-center justify-between">
            <label className="flex items-center gap-2 text-xs text-slate-600">
              <input type="checkbox" name="privada" /> Privada (solo tú y los socios)
            </label>
            <Boton type="submit" variante="secundario">Agregar nota</Boton>
          </div>
        </form>
      )}
      <ul className="space-y-3">
        {notas.map((n) => (
          <li key={n.id} className="border-t border-slate-100 pt-3 text-sm">
            <div className="mb-1 flex items-center gap-2 text-xs text-slate-500">
              <span>{n.perfiles?.nombre_completo ?? n.perfiles?.email}</span>
              <span>·</span>
              <span>{new Date(n.creado_en).toLocaleString("es-BO", { timeZone: "America/La_Paz" })}</span>
              {n.privada && <Insignia tono="ambar">Privada</Insignia>}
            </div>
            <p className="whitespace-pre-wrap text-slate-800">{n.contenido}</p>
          </li>
        ))}
        {notas.length === 0 && <li className="text-sm text-slate-500">Sin notas.</li>}
      </ul>
    </Tarjeta>
  );
}
