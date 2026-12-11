import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

export function Titulo({ children, accion }: { children: ReactNode; accion?: ReactNode }) {
  return (
    <div className="mb-6 flex items-center justify-between gap-4">
      <h1 className="text-2xl font-semibold text-slate-900">{children}</h1>
      {accion}
    </div>
  );
}

export function Tarjeta({ titulo, children, accion }: { titulo?: string; children: ReactNode; accion?: ReactNode }) {
  return (
    <section className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
      {(titulo || accion) && (
        <div className="mb-4 flex items-center justify-between">
          {titulo && <h2 className="text-base font-semibold text-slate-800">{titulo}</h2>}
          {accion}
        </div>
      )}
      {children}
    </section>
  );
}

export function Campo({
  etiqueta,
  nombre,
  requerido,
  ayuda,
  ...props
}: { etiqueta: string; nombre: string; requerido?: boolean; ayuda?: string } & ComponentProps<"input">) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium text-slate-700">
        {etiqueta}
        {requerido && <span className="text-red-600"> *</span>}
      </span>
      <input
        name={nombre}
        required={requerido}
        className="w-full rounded-md border border-slate-300 px-3 py-2 focus:border-slate-500 focus:outline-none"
        {...props}
      />
      {ayuda && <span className="mt-1 block text-xs text-slate-500">{ayuda}</span>}
    </label>
  );
}

export function Selector({
  etiqueta,
  nombre,
  opciones,
  requerido,
  vacio,
  ...props
}: {
  etiqueta: string;
  nombre: string;
  opciones: Record<string, string> | ReadonlyArray<readonly string[]>;
  requerido?: boolean;
  vacio?: string;
} & ComponentProps<"select">) {
  const lista: ReadonlyArray<readonly string[]> = Array.isArray(opciones) ? opciones : Object.entries(opciones);
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium text-slate-700">
        {etiqueta}
        {requerido && <span className="text-red-600"> *</span>}
      </span>
      <select
        name={nombre}
        required={requerido}
        className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 focus:border-slate-500 focus:outline-none"
        {...props}
      >
        {vacio !== undefined && <option value="">{vacio}</option>}
        {lista.map(([valor, texto]) => (
          <option key={valor} value={valor}>
            {texto}
          </option>
        ))}
      </select>
    </label>
  );
}

export function AreaTexto({ etiqueta, nombre, requerido, ...props }: { etiqueta: string; nombre: string; requerido?: boolean } & ComponentProps<"textarea">) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium text-slate-700">
        {etiqueta}
        {requerido && <span className="text-red-600"> *</span>}
      </span>
      <textarea
        name={nombre}
        required={requerido}
        rows={3}
        className="w-full rounded-md border border-slate-300 px-3 py-2 focus:border-slate-500 focus:outline-none"
        {...props}
      />
    </label>
  );
}

export function Boton({ children, variante = "primario", ...props }: { variante?: "primario" | "secundario" } & ComponentProps<"button">) {
  const estilos =
    variante === "primario"
      ? "bg-slate-900 text-white hover:bg-slate-700"
      : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50";
  return (
    <button className={`rounded-md px-4 py-2 text-sm font-medium ${estilos}`} {...props}>
      {children}
    </button>
  );
}

export function EnlaceBoton({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700">
      {children}
    </Link>
  );
}

export function Insignia({ children, tono = "gris" }: { children: ReactNode; tono?: "gris" | "verde" | "ambar" | "rojo" | "azul" }) {
  const tonos = {
    gris: "bg-slate-100 text-slate-700",
    verde: "bg-emerald-100 text-emerald-800",
    ambar: "bg-amber-100 text-amber-800",
    rojo: "bg-red-100 text-red-800",
    azul: "bg-sky-100 text-sky-800",
  };
  return <span className={`inline-block rounded px-2 py-0.5 text-xs font-medium ${tonos[tono]}`}>{children}</span>;
}

export function Aviso({ error }: { error?: string }) {
  if (!error) return null;
  return <p className="mb-4 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>;
}

export function Dato({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-xs uppercase tracking-wide text-slate-500">{etiqueta}</dt>
      <dd className="mt-0.5 text-sm text-slate-900">{children || "—"}</dd>
    </div>
  );
}
