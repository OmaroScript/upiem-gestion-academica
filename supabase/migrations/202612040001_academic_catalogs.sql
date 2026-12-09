-- Run once in Supabase SQL Editor. Creates empty catalogs without changing structure snapshots.
BEGIN;
SET LOCAL search_path = public;

-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateTable
CREATE TABLE "cat_tipo_aula" (
    "id_tipo_aula" SERIAL NOT NULL,
    "nombre" VARCHAR(80) NOT NULL,
    "estatus" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "cat_tipo_aula_pkey" PRIMARY KEY ("id_tipo_aula")
);

-- CreateTable
CREATE TABLE "cat_nivel_academico" (
    "id_nivel_academico" SERIAL NOT NULL,
    "nombre" VARCHAR(50) NOT NULL,
    "estatus" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "cat_nivel_academico_pkey" PRIMARY KEY ("id_nivel_academico")
);

-- CreateTable
CREATE TABLE "cat_carreras" (
    "id_carrera" SERIAL NOT NULL,
    "clave" VARCHAR(20),
    "nombre" VARCHAR(200) NOT NULL,
    "id_nivel_academico" INTEGER,
    "estatus" INTEGER NOT NULL,

    CONSTRAINT "cat_carreras_pkey" PRIMARY KEY ("id_carrera")
);

-- CreateTable
CREATE TABLE "cat_ciclos" (
    "id_ciclo" SERIAL NOT NULL,
    "nombre" VARCHAR(10) NOT NULL,
    "fecha_inicio" DATE NOT NULL,
    "fecha_fin" DATE NOT NULL,
    "vigente" BOOLEAN NOT NULL DEFAULT false,
    "estatus" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "cat_ciclos_pkey" PRIMARY KEY ("id_ciclo")
);

-- CreateTable
CREATE TABLE "cat_modalidad" (
    "id_modalidad" SERIAL NOT NULL,
    "nombre" VARCHAR(50) NOT NULL,
    "estatus" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "cat_modalidad_pkey" PRIMARY KEY ("id_modalidad")
);

-- CreateTable
CREATE TABLE "cat_turno" (
    "id_turno" INTEGER NOT NULL,
    "clave" VARCHAR(1) NOT NULL,
    "nombre" VARCHAR(50) NOT NULL,
    "estatus" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "cat_turno_pkey" PRIMARY KEY ("id_turno")
);

-- CreateTable
CREATE TABLE "cat_grupos" (
    "id_grupo" BIGSERIAL NOT NULL,
    "id_carrera" INTEGER NOT NULL,
    "id_modalidad" INTEGER NOT NULL,
    "id_turno" INTEGER NOT NULL,
    "grupo" VARCHAR(30) NOT NULL,
    "semestre" INTEGER NOT NULL,
    "estatus" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "cat_grupos_pkey" PRIMARY KEY ("id_grupo")
);

-- CreateTable
CREATE TABLE "cat_especialidad_asignatura" (
    "id_especialidad_asignatura" SERIAL NOT NULL,
    "especialidad" VARCHAR(1) NOT NULL,
    "nombre" VARCHAR(50) NOT NULL,
    "estatus" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "cat_especialidad_asignatura_pkey" PRIMARY KEY ("id_especialidad_asignatura")
);

-- CreateTable
CREATE TABLE "cat_academias_licenciatura" (
    "id_academia" SERIAL NOT NULL,
    "nombre" VARCHAR(100) NOT NULL,
    "estatus" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "cat_academias_licenciatura_pkey" PRIMARY KEY ("id_academia")
);

-- CreateTable
CREATE TABLE "cat_materias_licenciatura" (
    "id_materia" SERIAL NOT NULL,
    "id_especialidad_asignatura" INTEGER NOT NULL,
    "id_tipo_aula" INTEGER NOT NULL,
    "id_academia" INTEGER NOT NULL,
    "clave_estructura" VARCHAR(30) NOT NULL,
    "clave_materia" VARCHAR(5) NOT NULL,
    "titular_materia" BOOLEAN NOT NULL DEFAULT true,
    "nombre" VARCHAR(250) NOT NULL,
    "creditos" DECIMAL(5,2),
    "horas_teoria" DECIMAL(5,2),
    "horas_practica" DECIMAL(5,2),
    "estatus" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "cat_materias_licenciatura_pkey" PRIMARY KEY ("id_materia")
);

-- CreateTable
CREATE TABLE "cat_planes" (
    "id_plan" SERIAL NOT NULL,
    "id_carrera" INTEGER NOT NULL,
    "clave" VARCHAR(30),
    "nombre" VARCHAR(200) NOT NULL,
    "version" VARCHAR(50),
    "vigente_desde" DATE,
    "vigente_hasta" DATE,
    "estatus" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "cat_planes_pkey" PRIMARY KEY ("id_plan")
);

-- CreateTable
CREATE TABLE "turno_rango" (
    "id_turno_rango" BIGSERIAL NOT NULL,
    "id_turno" INTEGER NOT NULL,
    "dia_semana" SMALLINT NOT NULL,
    "hora_inicio" TIME(0) NOT NULL,
    "hora_fin" TIME(0) NOT NULL,
    "estatus" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "turno_rango_pkey" PRIMARY KEY ("id_turno_rango")
);

-- CreateTable
CREATE TABLE "cat_rol_docente" (
    "id_rol_docente" SERIAL NOT NULL,
    "nombre" VARCHAR(30) NOT NULL,
    "estatus" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "cat_rol_docente_pkey" PRIMARY KEY ("id_rol_docente")
);

-- CreateTable
CREATE TABLE "cat_tipo_docente" (
    "id_tipo_docente" SERIAL NOT NULL,
    "nombre" VARCHAR(30) NOT NULL,
    "estatus" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "cat_tipo_docente_pkey" PRIMARY KEY ("id_tipo_docente")
);

-- CreateTable
CREATE TABLE "cat_nivel_max_estudios" (
    "id_nivel_estudios" SERIAL NOT NULL,
    "clave" VARCHAR(1) NOT NULL,
    "nombre" VARCHAR(45) NOT NULL,
    "estatus" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "cat_nivel_max_estudios_pkey" PRIMARY KEY ("id_nivel_estudios")
);

-- CreateTable
CREATE TABLE "cat_plazas_docentes" (
    "id_plaza_docente" SERIAL NOT NULL,
    "cve_cateogria" VARCHAR(6) NOT NULL,
    "nombre" VARCHAR(150) NOT NULL,
    "hrs_base" DECIMAL(5,2) NOT NULL,
    "hrs_min_frente_grupo_base" DECIMAL(5,2) NOT NULL,
    "hrs_max_frente_grupo_base" DECIMAL(5,2) NOT NULL,
    "hrs_min_descarga" DECIMAL(5,2) NOT NULL,
    "hrs_max_descarga" DECIMAL(5,2) NOT NULL,

    CONSTRAINT "cat_plazas_docentes_pkey" PRIMARY KEY ("id_plaza_docente")
);

-- CreateTable
CREATE TABLE "cat_zona_pagadora" (
    "id_zp" INTEGER NOT NULL,
    "ur" VARCHAR(7),
    "descripcion" VARCHAR(150) NOT NULL,
    "subunidad" VARCHAR(2) NOT NULL,
    "programa" VARCHAR(2) NOT NULL,
    "estatus" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "cat_zona_pagadora_pkey" PRIMARY KEY ("id_zp")
);

-- CreateTable
CREATE TABLE "param_configuracion_oferta" (
    "id_param_configuracion" BIGSERIAL NOT NULL,
    "id_ciclo" INTEGER NOT NULL,
    "nombre" VARCHAR(150) NOT NULL,
    "descripcion" TEXT,
    "vigente" BOOLEAN NOT NULL DEFAULT true,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "fecha_creacion" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "fecha_actualizacion" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "param_configuracion_oferta_pkey" PRIMARY KEY ("id_param_configuracion")
);

-- CreateTable
CREATE TABLE "param_configuracion_oferta_detalle" (
    "id_param_detalle" BIGSERIAL NOT NULL,
    "id_param_configuracion" BIGINT NOT NULL,
    "clave_regla" VARCHAR(80) NOT NULL,
    "nombre_regla" VARCHAR(150) NOT NULL,
    "descripcion_regla" VARCHAR(255),
    "ayuda_usuario" TEXT,
    "categoria" VARCHAR(50) NOT NULL,
    "tipo_valor" VARCHAR(20) NOT NULL,
    "valor_texto" VARCHAR(255),
    "valor_numero" DECIMAL(10,2),
    "valor_booleano" BOOLEAN,
    "valor_json" JSONB,
    "activo" BOOLEAN NOT NULL,
    "obligatorio" BOOLEAN NOT NULL,
    "editable" BOOLEAN NOT NULL,
    "visible_drag" BOOLEAN NOT NULL,
    "orden_visual" INTEGER NOT NULL DEFAULT 1,
    "bloque" VARCHAR(50),
    "color_etiqueta" VARCHAR(20),
    "observaciones" TEXT,
    "fecha_creacion" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "fecha_actualizacion" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "param_configuracion_oferta_detalle_pkey" PRIMARY KEY ("id_param_detalle")
);

-- CreateTable
CREATE TABLE "cat_aulas" (
    "id_aula" SERIAL NOT NULL,
    "id_tipo_aula" INTEGER,
    "clave" VARCHAR(30) NOT NULL,
    "nombre" VARCHAR(120),
    "capacidad" INTEGER,
    "edificio" VARCHAR(120),
    "piso" VARCHAR(30),
    "estatus" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "cat_aulas_pkey" PRIMARY KEY ("id_aula")
);

-- CreateTable
CREATE TABLE "grupo_oferta" (
    "id_grupo_oferta" BIGSERIAL NOT NULL,
    "id_aula" INTEGER,

    CONSTRAINT "grupo_oferta_pkey" PRIMARY KEY ("id_grupo_oferta")
);

-- CreateTable
CREATE TABLE "horario_grupo" (
    "id_horario_grupo" BIGSERIAL NOT NULL,
    "id_aula" INTEGER,

    CONSTRAINT "horario_grupo_pkey" PRIMARY KEY ("id_horario_grupo")
);

-- CreateTable
CREATE TABLE "aso_plaza_docente" (
    "id_aso_plaza_docente" BIGSERIAL NOT NULL,
    "id_plaza_docente" INTEGER NOT NULL,
    "id_zp" INTEGER,

    CONSTRAINT "aso_plaza_docente_pkey" PRIMARY KEY ("id_aso_plaza_docente")
);

-- CreateIndex
CREATE UNIQUE INDEX "cat_tipo_aula_nombre_key" ON "cat_tipo_aula"("nombre");

-- CreateIndex
CREATE UNIQUE INDEX "cat_nivel_academico_nombre_key" ON "cat_nivel_academico"("nombre");

-- CreateIndex
CREATE UNIQUE INDEX "cat_ciclos_nombre_key" ON "cat_ciclos"("nombre");

-- CreateIndex
CREATE UNIQUE INDEX "cat_modalidad_nombre_key" ON "cat_modalidad"("nombre");

-- CreateIndex
CREATE UNIQUE INDEX "cat_turno_clave_key" ON "cat_turno"("clave");

-- CreateIndex
CREATE UNIQUE INDEX "cat_grupos_grupo_key" ON "cat_grupos"("grupo");

-- CreateIndex
CREATE UNIQUE INDEX "cat_especialidad_asignatura_nombre_key" ON "cat_especialidad_asignatura"("nombre");

-- CreateIndex
CREATE UNIQUE INDEX "cat_academias_licenciatura_nombre_key" ON "cat_academias_licenciatura"("nombre");

-- CreateIndex
CREATE UNIQUE INDEX "cat_materias_licenciatura_clave_estructura_key" ON "cat_materias_licenciatura"("clave_estructura");

-- CreateIndex
CREATE UNIQUE INDEX "uk_cat_planes_carrera_nombre" ON "cat_planes"("id_carrera", "nombre");

-- CreateIndex
CREATE UNIQUE INDEX "cat_rol_docente_nombre_key" ON "cat_rol_docente"("nombre");

-- CreateIndex
CREATE UNIQUE INDEX "cat_tipo_docente_nombre_key" ON "cat_tipo_docente"("nombre");

-- CreateIndex
CREATE UNIQUE INDEX "cat_nivel_max_estudios_clave_key" ON "cat_nivel_max_estudios"("clave");

-- CreateIndex
CREATE UNIQUE INDEX "param_configuracion_oferta_id_ciclo_nombre_key" ON "param_configuracion_oferta"("id_ciclo", "nombre");

-- CreateIndex
CREATE UNIQUE INDEX "param_configuracion_oferta_detalle_id_param_configuracion_c_key" ON "param_configuracion_oferta_detalle"("id_param_configuracion", "clave_regla");

-- CreateIndex
CREATE UNIQUE INDEX "cat_aulas_clave_key" ON "cat_aulas"("clave");

-- AddForeignKey
ALTER TABLE "cat_carreras" ADD CONSTRAINT "cat_carreras_id_nivel_academico_fkey" FOREIGN KEY ("id_nivel_academico") REFERENCES "cat_nivel_academico"("id_nivel_academico") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "cat_grupos" ADD CONSTRAINT "cat_grupos_id_carrera_fkey" FOREIGN KEY ("id_carrera") REFERENCES "cat_carreras"("id_carrera") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "cat_grupos" ADD CONSTRAINT "cat_grupos_id_modalidad_fkey" FOREIGN KEY ("id_modalidad") REFERENCES "cat_modalidad"("id_modalidad") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "cat_grupos" ADD CONSTRAINT "cat_grupos_id_turno_fkey" FOREIGN KEY ("id_turno") REFERENCES "cat_turno"("id_turno") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "cat_materias_licenciatura" ADD CONSTRAINT "cat_materias_licenciatura_id_especialidad_asignatura_fkey" FOREIGN KEY ("id_especialidad_asignatura") REFERENCES "cat_especialidad_asignatura"("id_especialidad_asignatura") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "cat_materias_licenciatura" ADD CONSTRAINT "cat_materias_licenciatura_id_tipo_aula_fkey" FOREIGN KEY ("id_tipo_aula") REFERENCES "cat_tipo_aula"("id_tipo_aula") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "cat_materias_licenciatura" ADD CONSTRAINT "cat_materias_licenciatura_id_academia_fkey" FOREIGN KEY ("id_academia") REFERENCES "cat_academias_licenciatura"("id_academia") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "cat_planes" ADD CONSTRAINT "cat_planes_id_carrera_fkey" FOREIGN KEY ("id_carrera") REFERENCES "cat_carreras"("id_carrera") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "turno_rango" ADD CONSTRAINT "turno_rango_id_turno_fkey" FOREIGN KEY ("id_turno") REFERENCES "cat_turno"("id_turno") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "param_configuracion_oferta" ADD CONSTRAINT "param_configuracion_oferta_id_ciclo_fkey" FOREIGN KEY ("id_ciclo") REFERENCES "cat_ciclos"("id_ciclo") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "param_configuracion_oferta_detalle" ADD CONSTRAINT "param_configuracion_oferta_detalle_id_param_configuracion_fkey" FOREIGN KEY ("id_param_configuracion") REFERENCES "param_configuracion_oferta"("id_param_configuracion") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "cat_aulas" ADD CONSTRAINT "cat_aulas_id_tipo_aula_fkey" FOREIGN KEY ("id_tipo_aula") REFERENCES "cat_tipo_aula"("id_tipo_aula") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "grupo_oferta" ADD CONSTRAINT "grupo_oferta_id_aula_fkey" FOREIGN KEY ("id_aula") REFERENCES "cat_aulas"("id_aula") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "horario_grupo" ADD CONSTRAINT "horario_grupo_id_aula_fkey" FOREIGN KEY ("id_aula") REFERENCES "cat_aulas"("id_aula") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "aso_plaza_docente" ADD CONSTRAINT "aso_plaza_docente_id_plaza_docente_fkey" FOREIGN KEY ("id_plaza_docente") REFERENCES "cat_plazas_docentes"("id_plaza_docente") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "aso_plaza_docente" ADD CONSTRAINT "aso_plaza_docente_id_zp_fkey" FOREIGN KEY ("id_zp") REFERENCES "cat_zona_pagadora"("id_zp") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Prisma uses a private server database connection; browser roles get no catalog access.
DO $$
DECLARE
  target_table text;
  sequence_name text;
BEGIN
  FOREACH target_table IN ARRAY ARRAY[
    'cat_tipo_aula', 'cat_nivel_academico', 'cat_carreras', 'cat_ciclos',
    'cat_modalidad', 'cat_turno', 'cat_grupos', 'cat_especialidad_asignatura',
    'cat_academias_licenciatura', 'cat_materias_licenciatura', 'cat_planes',
    'turno_rango', 'cat_rol_docente', 'cat_tipo_docente', 'cat_nivel_max_estudios',
    'cat_plazas_docentes', 'cat_zona_pagadora', 'param_configuracion_oferta',
    'param_configuracion_oferta_detalle', 'cat_aulas', 'grupo_oferta',
    'horario_grupo', 'aso_plaza_docente'
  ] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', target_table);
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM anon, authenticated, service_role', target_table);
    FOR sequence_name IN
      SELECT pg_get_serial_sequence(format('public.%I', target_table), column_name)
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND information_schema.columns.table_name = target_table
        AND column_default LIKE 'nextval(%'
    LOOP
      IF sequence_name IS NOT NULL THEN
        EXECUTE format('REVOKE ALL ON SEQUENCE %s FROM anon, authenticated, service_role', sequence_name);
      END IF;
    END LOOP;
  END LOOP;
END;
$$;

COMMIT;
