import { notFound } from "next/navigation";
import { basicCatalogs, getBasicCatalog } from "@/lib/catalog-definitions";
import BasicCatalogManager from "./BasicCatalogManager";

export function generateStaticParams() {
  return basicCatalogs.map(({ slug }) => ({ catalogo: slug }));
}

export default async function BasicCatalogPage({
  params,
}: {
  params: Promise<{ catalogo: string }>;
}) {
  const { catalogo } = await params;
  const definition = getBasicCatalog(catalogo);
  if (!definition) notFound();
  return <BasicCatalogManager catalog={definition} key={definition.slug} />;
}
