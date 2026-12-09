# UPIEM | Estructura (Next.js)

La nueva aplicación usa Next.js, React, TypeScript, Prisma y PostgreSQL de Supabase. No requiere Django
para ejecutarse. El proyecto Django se conserva temporalmente como referencia durante
la migración gradual.

## Requisitos

- Node.js 24 o posterior
- Un proyecto Supabase con PostgreSQL, Auth y Storage

## Configuración

1. Instala dependencias con `npm install`.
2. En Supabase, abre **Connect → Session pooler** y copia la conexión PostgreSQL
   (puerto 5432) a `DATABASE_URL` en `.env`. Usa la contraseña de la base, no una clave
   API ni la contraseña de tu usuario del login. No compartas esta URL; contiene
   credenciales. Si la contraseña contiene símbolos, codifícalos en la URL.
3. Ejecuta una sola vez en **SQL Editor** la migración
   `supabase/migrations/202612040001_academic_catalogs.sql`. Crea catálogos vacíos y
   relaciones; no modifica `structure_cycles`, `structure_versions` ni los originales.
   Habilita RLS y bloquea el acceso de los roles del navegador a los catálogos.
4. Genera el cliente de Prisma con `npm run db:generate`.
5. Inicia el servidor con `npm run dev`.

No se usa MySQL local ni existe un fallback a variables `DB_*`.
No ejecutes `prisma db push`, `migrate reset` ni una migración desde vacío directamente
sobre Supabase: el esquema Prisma no incluye las tablas de snapshots ya existentes.
Usa el SQL aditivo revisado. Las tablas mínimas `grupo_oferta`, `horario_grupo` y
`aso_plaza_docente` conservan las validaciones de referencias de los catálogos;
todavía no implementan la estructura operativa completa ni se cargan desde el Excel.

### Despliegue en Vercel

Usa el preset Next.js y configura las cinco variables de `.env.example` en Vercel,
sin subir el archivo de entorno real. El comando `npm run build` genera el cliente
Prisma antes de compilar Next.js; no ejecuta migraciones ni modifica la base de datos.
Las dependencias se descargan del registro público de npm mediante `.npmrc` y
`package-lock.json`, sin requerir acceso al registro corporativo.

### Integración C20

La pantalla **Profesores**, en Catálogos, permite consultar y buscar todos los
campos de las cuatro hojas del catálogo compartido vigente por ciclo. No duplica
los registros en otros catálogos ni modifica snapshots publicados: las
actualizaciones se realizan cargando y publicando una nueva versión desde
**Catálogo compartido C20**.

La estructura de entrada para el ciclo actual es `GeneradorC20/SIIEE.xlsx`, hoja
**Estructura 27-2** (primera hoja): 656 registros y 41 columnas. La administración
de estructuras procesa la primera hoja XLSX y permite guardar esa entrega para el
ciclo `27-2`.

El catálogo compartido está en `Catalogos_C20.xlsx` (idéntico al archivo del mismo
nombre dentro de `GeneradorC20`). La pantalla **Catálogo compartido C20** valida y
versiona las cuatro hojas (`Datos Docentes`, `Presidentes de Academia`,
`Jefes de Departamento`, `Materias por Departamento`) por ciclo, y conserva el
original en Storage privado. Los datos se mantienen como snapshots, con una sola
versión vigente por ciclo.

Para habilitar esa pantalla, ejecutar una sola vez
`supabase/migrations/202612080001_c20_catalog_versions.sql` después de crear
`structure_cycles` y el bucket `structure-originals`. Luego cargar
`Catalogos_C20.xlsx` para `27-2` desde **Catálogo compartido C20** y publicar el
borrador. La validación no imprime ni expone datos personales en respuestas.

La pantalla **Generador C20** crea un ZIP con un XLSX por docente usando la
estructura y el catálogo vigentes del mismo ciclo. La generación conserva la
plantilla `public/c20/Formato_C20.xlsx`, toma de la estructura académica carga,
grupos, aulas y horarios, completa los datos de docentes y responsables desde el
catálogo, e informa datos faltantes y clases que exceden el límite de 18 filas.
La salida se descarga desde la aplicación; no se guarda en el servidor ni se
envía por correo. No requiere otra migración de Supabase.

La primera pantalla está disponible en `http://localhost:3000`. Los catálogos
migrados incluyen `/catalogos/aulas`, `/catalogos/tipos-aula`,
`/catalogos/niveles-academicos`, `/catalogos/carreras`, `/catalogos/ciclos`,
`/catalogos/turnos`, `/catalogos/turno-rango` y `/catalogos/grupos`.
El catálogo de planes de estudio está en `/catalogos/planes`.
Otros catálogos CRUD reutilizables están disponibles en `modalidades`, `academias`,
`especialidades`, `roles-docente`, `tipos-docente` y `niveles-estudio`.
Materias de licenciatura está disponible en `/catalogos/materias`.
Zonas pagadoras y plazas docentes están disponibles en `/catalogos/zonas-pagadoras`
y `/catalogos/plazas-docentes`.
La herramienta `/herramientas/revision-estructura` permite revisar localmente un CSV
exportado desde Excel o libros XLSX, sin cargar el archivo al servidor. En XLSX procesa
la primera hoja. Muestra todas las columnas detectadas y ofrece un borrador local
paginado: permite editar cualquier fila, revalidar y descargar un CSV con todos los
registros. Las celdas que podrían interpretarse como fórmulas reciben un apóstrofo de
protección en las descargas. Los avisos de traslape incluyen accesos directos para
abrir cualquiera de las filas implicadas. Una estructura sin errores de formato ni
encabezados pendientes puede importarse y recuperarse localmente en el mismo navegador;
esto no procesa ni persiste datos en el servidor o la base de datos. No admite el formato
antiguo `.xls`.
La consulta `/parametros/oferta` muestra en modo de solo lectura los parámetros de la
configuración vigente del ciclo activo.
El módulo `/herramientas/simulador-horarios` contiene docentes, preferencias,
actividades, optimización de horarios y reportes con datos exclusivamente ficticios;
los cambios se guardan en el almacenamiento local del navegador. Se pueden respaldar
o importar en JSON local, con validación de estructura e identificadores.
Las estructuras revisadas y guardadas localmente se pueden agregar al simulador
como actividades semanales de prueba; las filas “No ofertar” y los registros sin
materia, grupo u horas válidas se omiten, y se informa el conteo.

**La aplicación no crea ni modifica tablas automáticamente.** El esquema Prisma
describe mapeos a las tablas existentes; no ejecutar `prisma db push` ni migraciones
hasta contrastar el esquema real de producción.

## Migración

### Preparación de Supabase para estructuras versionadas

Los catálogos usan Prisma sobre PostgreSQL de Supabase. Los ciclos y versiones de
estructura usan las tablas de snapshots y Storage por separado.
Esta preparación no conecta todavía las pantallas locales a Supabase.

1. En el proyecto Supabase nuevo y vacío, abrir **SQL Editor** y revisar/ejecutar
   [la migración inicial](./supabase/migrations/202612030001_structure_versions.sql)
   una sola vez. Es transaccional y no elimina tablas. No se ejecuta automáticamente.
2. En **Project Settings / API**, obtener la URL del proyecto, una clave publicable
   `sb_publishable_...` y una clave secreta `sb_secret_...`. Configurar
   `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` y `SUPABASE_SECRET_KEY` en `.env`.
   Añadir `SUPABASE_ADMIN_EMAILS` como lista separada por comas de correos con cuenta
   confirmada en Supabase Auth. No compartir la clave secreta, subirla al repositorio
   ni usar el prefijo `NEXT_PUBLIC_`.
3. En **Authentication / Users**, invitar o crear las cuentas de los administradores
   y confirmar sus correos. La pantalla usa inicio de sesión con contraseña.
4. Reiniciar Next.js después de configurar el entorno.

El esquema conserva el archivo de encabezados y todas las filas como snapshots JSON
por versión, evitando perder columnas antes de definir las asociaciones definitivas.
Cada ciclo puede tener borradores y versiones archivadas, pero solo una activa.
La función `publish_structure_version` archiva la anterior y activa la elegida en
una transacción, bloqueando publicaciones simultáneas por ciclo. También permite
reactivar una versión archivada. Los contenidos publicados no se pueden editar.

RLS está habilitado y las tablas no se exponen al navegador. El formulario `/login`
inicia sesión mediante Supabase Auth; el servidor crea cookies HttpOnly/SameSite Strict
y solo acepta usuarios confirmados cuyo correo esté en `SUPABASE_ADMIN_EMAILS`.
El acceso tiene un diseño adaptable a móvil, permite mostrar/ocultar la contraseña
y presenta estados de validación y errores sin guardar credenciales en el navegador.
La ruta `/login` se muestra sin encabezado, navegación ni enlace para volver al inicio.
Después de iniciar sesión, la aplicación usa un menú lateral adaptable y una interfaz
visual consistente con el login para navegar entre estructuras, catálogos y herramientas.
El proxy exige una sesión autorizada en todas las páginas y APIs, incluidos los
catálogos y herramientas. Sin sesión, las páginas redirigen a `/login` y las APIs
devuelven 401; solo el login, su API y los recursos internos de Next.js son públicos.
El proxy renueva las sesiones vencidas y exige el mismo origen para modificar datos
mediante APIs. Los endpoints administrativos conservan además su propia validación.
Cada usuario puede cambiar su contraseña desde **Cambiar contraseña** en la navegación;
la aplicación solicita la contraseña actual y valida la nueva con al menos 12 caracteres
antes de actualizarla en Supabase Auth.
El bucket `structure-originals` es
privado y admite CSV/XLSX de hasta 10 MB. No se han subido archivos ni ejecutado SQL
contra el proyecto remoto desde la aplicación. La pantalla administrativa permite
guardar borradores con su archivo original privado, listar versiones, descargar el
original, publicar y reactivar versiones. Aún falta probar el flujo de escritura con
una cuenta autorizada y revisar cualquier diferencia de configuración del proyecto.
Las versiones archivadas no sustituyen los respaldos externos de la base y Storage.

El corte actual incluye el layout y navegación; catálogos de aulas, tipos de aula,
nivel académico, carreras, ciclos, turnos, rangos de turno, grupos, planes de estudio
y materias de licenciatura, zonas pagadoras y plazas docentes, además de seis
catálogos CRUD reutilizables. Incluye búsqueda, filtros y exportación CSV donde
aplica, así como las reglas de activación/desactivación y protección por referencias
migradas. La revisión local de estructura reconoce el formato oficial 27-2 de 41
columnas: los índices 0–34 corresponden al importador legado y las últimas seis son
columnas calculadas visibles en la plantilla. También acepta CSV/XLSX y presenta un
resumen. Todavía no procesa ni persiste estructuras reales ni ejecuta validaciones
ligadas a entidades normalizadas de Supabase.
También detecta posibles traslapes de docente, grupo y aula dentro del propio CSV;
los nombres no se cotejan con entidades reales. La herramienta señala posibles
desajustes en los 41 encabezados y permite descargar un reporte CSV
seguro con observaciones y traslapes. También señala valores no numéricos o negativos
en horas de materia, base, interinas y parciales; esta validación preventiva no
sustituye las reglas del procesamiento de estructuras. La herramienta también
resume localmente los intervalos horarios válidos por docente, número de grupos y
registros, y permite descargar ese resumen como CSV; no representa horas de plaza ni
confirma identidades docentes.

La conexión PostgreSQL y los CRUD remotos deben verificarse tras instalar el adaptador,
ejecutar la migración de catálogos y configurar `DATABASE_URL` de Supabase.
La edición de parámetros, asociaciones reales de docentes, Inscritos/SAED,
aprovechamiento y los reportes con datos reales todavía no están migrados; la
migración continúa por etapas antes de retirar el backend legado.

La vista previa de XLSX lee la primera hoja y convierte sus celdas a una representación CSV en el
navegador; requiere soporte del navegador para `deflate-raw`. El simulador incluye
un algoritmo acotado de búsqueda que maximiza actividades programadas y luego
preferencias. Aproxima reglas encontradas en el generador legado: bloques de hasta
dos horas, ventana base de 07:00 a 21:00, límite predeterminado de tres horas al día,
preferencias opcionales, búsqueda en intervalos de 30 minutos y descomposición
greedy de horas semanales en bloques de 2, 1.5 y 1 hora. No incorpora los
rangos de turno, parámetros del ciclo, reglas de aulas por tipo ni la descomposición
de horas semanales. Permite reportes CSV y una gráfica local por día; sigue siendo
una herramienta de análisis con datos ficticios, no el optimizador operativo.
