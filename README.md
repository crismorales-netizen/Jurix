# Jurix

SaaS para estudios jurídicos y abogados independientes de Bolivia: gestión de clientes y
expedientes, documentos, agenda procesal, trámites notariales, facturación y un copiloto
legal con IA.

Este repositorio contiene las **fases 0 y 1** de la hoja de ruta del MVP:

- **Multiempresa** con Row Level Security (RLS) de Postgres: cada estudio solo ve sus datos.
- **Cuentas y roles**: un usuario puede pertenecer a varios estudios con distinto rol
  (administrador, socio, abogado, asistente, contador, notario).
- **Auditoría** automática de toda alta, cambio o baja.
- **Clientes**: personas naturales (CI, complemento, expedido) y jurídicas (NIT, matrícula SEPREC),
  con **kárdex**: foto, vencimiento del CI y documentos propios (copia del CI, NIT, poderes…)
  en un bucket privado de Supabase Storage separado por estudio.
- **Expedientes**: código interno correlativo, NUREJ, número de caso fiscal, juzgado, etapa
  procesal, partes, equipo, línea de tiempo de actuaciones, notas privadas y expedientes reservados.

- **Gestión de la firma**: alta de abogados por invitación (se unen al registrarse con ese
  email), uno o varios abogados por caso, visibilidad configurable por bufete (por defecto cada
  abogado ve solo sus casos y la gerencia ve todo) y panel de **avances** por abogado.

- **Portal del cliente** (`/portal`): el cliente entra con su propia cuenta mediante un enlace de
  invitación, ve todos sus casos, hace consultas a sus abogados y carga documentos. El estudio
  responde en `/consultas` y decide qué actuaciones y documentos comparte.

- **Asesoría de empresas**: además de juicios, cada cliente puede tener asuntos de asesoría
  (laboral y RRHH, contratos, corporativo, tributario…) con contratos y documentos que el
  cliente revisa en el portal: los aprueba o pide cambios, y el estudio los marca como firmados.
  El panel de avances avisa de los contratos por vencer.

## Stack

| Capa | Tecnología |
| --- | --- |
| Web | Next.js 16 (App Router, Server Actions), Tailwind CSS 4, TypeScript |
| Datos y auth | Supabase (PostgreSQL 17, Auth, RLS) |
| Pruebas de base | Script con PostgreSQL local que simula el entorno de Supabase |

## Estructura

```
supabase/
  migrations/   esquema, funciones y políticas RLS (orden por fecha)
  tests/        pruebas SQL de aislamiento, roles y auditoría
web/            aplicación Next.js
scripts/        utilidades (test-db.sh)
```

## Puesta en marcha

1. Crea un proyecto en [Supabase](https://supabase.com) (o usa `npx supabase start` con Docker).
2. Aplica las migraciones: `npx supabase link --project-ref <ref>` y luego `npx supabase db push`.
3. Configura la web:
   ```bash
   cd web
   cp .env.example .env.local   # completa URL y publishable key del proyecto
   pnpm install
   pnpm dev
   ```
4. Abre http://localhost:3000, crea una cuenta y luego tu estudio.

## Pruebas de base de datos

Requiere los binarios de PostgreSQL 16+ instalados localmente:

```bash
./scripts/test-db.sh
```

Levanta un PostgreSQL temporal, aplica las migraciones y ejecuta `supabase/tests/*.test.sql`.
Verifica, entre otras cosas, que un estudio no puede leer ni escribir datos de otro, que los
expedientes reservados solo los ve su equipo, que las notas privadas solo las ven autor y
socios, y que la auditoría registra cada cambio.

## Decisiones y pendientes

- El cliente no es miembro del estudio y no lee sus tablas: el portal usa funciones que devuelven
  solo columnas permitidas (`portal_mis_casos`, `portal_actuaciones`, `consultas_de_expediente`).
- La invitación al portal exige el enlace y que el email confirmado de la cuenta sea el invitado.
  En Supabase deben estar activas la confirmación de email y la URL `/auth/confirm` como redirección.
- Las claves foráneas entre tablas de negocio son compuestas `(estudio_id, id)`: una fila
  nunca puede apuntar a otra de otro estudio, aunque falle el código.
- No hay borrado físico desde la app: se usa `eliminado_en` (borrado lógico).
- Los catálogos de juzgados y fiscalías están vacíos: falta cargar los datos oficiales del
  Órgano Judicial y del Ministerio Público.
- Las etapas procesales base deben validarse con abogados bolivianos.
- Pendiente para siguientes iteraciones: invitaciones por email, edición de clientes y
  expedientes, avisos por email de consultas nuevas, motor de plazos (fase 2).
