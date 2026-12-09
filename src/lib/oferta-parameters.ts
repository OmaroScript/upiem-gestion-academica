export type OfertaParameterValue = {
  tipo_valor: string;
  valor_texto: string | null;
  valor_numero: string | number | null;
  valor_booleano: boolean | null;
  valor_json: unknown;
};

export function formatOfertaParameterValue(parameter: OfertaParameterValue) {
  switch (parameter.tipo_valor) {
    case "TEXT":
      return parameter.valor_texto ?? "";
    case "NUMERIC":
      return parameter.valor_numero?.toString() ?? "";
    case "BOOLEAN":
      return parameter.valor_booleano === null
        ? "Sin valor"
        : parameter.valor_booleano
          ? "ACTIVO"
          : "INACTIVO";
    case "JSON":
      return parameter.valor_json === null
        ? ""
        : JSON.stringify(parameter.valor_json) ?? "";
    default:
      return `Tipo de valor no reconocido: ${parameter.tipo_valor}`;
  }
}
