"use client";

import type { ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { Boton } from "@/components/ui";

/** Botón de formulario que se bloquea mientras se envía (evita envíos dobles). */
export function BotonEnviar({ children, enviando, variante }: { children: ReactNode; enviando: string; variante?: "primario" | "secundario" }) {
  const { pending } = useFormStatus();
  return (
    <Boton type="submit" variante={variante} disabled={pending}>
      {pending ? enviando : children}
    </Boton>
  );
}
