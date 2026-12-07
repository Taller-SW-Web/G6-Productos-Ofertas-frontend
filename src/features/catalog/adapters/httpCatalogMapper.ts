import type { PhysicalProfile, ProductAttributeValue, ProductDetailView, ProductPreparationView, VariantDetailView } from "../services/catalogRepository";
import type { AttributeSchema } from "../services/taxonomyRepository";
import { formatAttributeValue, getPhysicalDimensions, type RawPhysicalProfileLike } from "../services/catalogPresentation";
import { array, blockedCatalog, boolean, choice, integer, object, string } from "./catalogHttp";

export function mapPreparation(value: unknown): ProductPreparationView {
  const dto = object(value);
  const dependency = (value: unknown) => {
    const state = object(value);
    return { status: choice(state.status, ["PENDING", "COMPLETED", "REJECTED"] as const),
      manualRetryAllowed: boolean(state.manual_retry_allowed),
      code: state.code == null ? null : string(state.code) };
  };
  const hasVariants = boolean(dto.tiene_variantes);
  if ((hasVariants && dto.inventario !== null) || (!hasVariants && dto.inventario === null))
    return blockedCatalog("La preparación no corresponde al modelo de venta del producto.");
  return { productId: string(dto.product_id), hasVariants, pricing: dependency(dto.pricing),
    inventario: dto.inventario === null ? null : dependency(dto.inventario),
    variantes: array(dto.variantes).map(value => { const row = object(value); return {
      variantId: string(row.variant_id), sku: string(row.sku), inventario: dependency(row.inventario) };
    }) };
}

export function requestAttributes(attributes?: ProductAttributeValue[]) {
  if (attributes?.some(a => a.valorDisponible === false || a.valor === null || typeof a.valor === "boolean"))
    return blockedCatalog("No se puede guardar un atributo cuyo valor comercial no está disponible o no tiene una representación editable confirmada.");
  return attributes?.map(a => ({ caracteristica_id: a.caracteristicaId, nombre: a.nombre,
    valor: a.valor, ...(a.valorId === undefined ? {} : { valor_id: a.valorId }) }));
}
export function requestPhysical(profile?: RawPhysicalProfileLike | null) {
  if (profile === undefined || profile === null) return profile;
  const { pesoKg, largo, ancho, alto } = getPhysicalDimensions(profile);
  return { pesoKg: pesoKg ?? undefined, dimensionesCm: { largo: largo ?? undefined, ancho: ancho ?? undefined, alto: alto ?? undefined } };
}
function physical(value: unknown): Partial<PhysicalProfile> | null {
  if (value === null) return null;
  const dto = object(value);
  const dims = object(dto.dimensionesCm);
  const measure = (value: unknown) => {
    if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) return blockedCatalog("El perfil físico recibido no tiene las medidas contractuales completas.");
    return value;
  };
  return { pesoKg: measure(dto.pesoKg), largoCm: measure(dims.largo), anchoCm: measure(dims.ancho), altoCm: measure(dims.alto) };
}
export function mapAdminPhysical(value: unknown): Partial<PhysicalProfile> | null {
  if (value === null) return null;
  const dto = object(value);
  const dimensions = object(dto.dimensionesCm);
  const measure = (input: unknown) => {
    if (input === null) return undefined;
    if (typeof input !== "number" || !Number.isFinite(input) || input <= 0)
      return blockedCatalog("Catálogo devolvió una medida física inválida.");
    return input;
  };
  return { pesoKg: measure(dto.pesoKg), largoCm: measure(dimensions.largo),
    anchoCm: measure(dimensions.ancho), altoCm: measure(dimensions.alto) };
}
export type CatalogAttributeMetadata = Pick<AttributeSchema, "caracteristicaId" | "tipo" | "unidad" | "opciones">;
export function mapCommercialAttributes(value: unknown, schemas: CatalogAttributeMetadata[]): ProductAttributeValue[] {
  return array(value).map(value => {
    const dto = object(value); const id = string(dto.caracteristica_id);
    const schema = schemas.find(s => s.caracteristicaId === id);
    if (!schema) return blockedCatalog("No se puede interpretar la característica sin su esquema autoritativo de Taxonomía.");
    const referenceId = typeof dto.valor_id === "string" ? dto.valor_id : (() => {
      if (!dto.valor || typeof dto.valor !== "object" || Array.isArray(dto.valor)) return undefined;
      const reference = dto.valor as Record<string, unknown>;
      const candidate = reference.valor_id ?? reference.valorId ?? reference.id;
      return typeof candidate === "string" && candidate.length > 0 ? candidate : undefined;
    })();
    const option = referenceId ? schema.opciones?.find(item => item.id === referenceId) : undefined;
    let readable: string | number | boolean | null;
    let available = true;
    if (option) readable = option.valor;
    else if (referenceId && schema.tipo === "LISTA") { readable = null; available = false; }
    else if (typeof dto.valor === "string" || typeof dto.valor === "boolean" || (typeof dto.valor === "number" && Number.isFinite(dto.valor))) readable = dto.valor;
    else { readable = null; available = false; }
    return { caracteristicaId: id, nombre: string(dto.nombre), tipo: schema.tipo, valor: readable,
      valorDisponible: available, ...(referenceId ? { valorReferenciaId: referenceId } : {}),
      ...(referenceId && option ? { valorId: referenceId } : typeof dto.valor_id === "string" ? { valorId: dto.valor_id } : {}), unidad: schema.unidad };
  });
}
export function mapVariant(value: unknown, productId: string, preparation: ProductPreparationView, schemas: CatalogAttributeMetadata[]): VariantDetailView {
  const dto = object(value); const id = string(dto.variant_id); const sku = string(dto.sku);
  const prep = preparation.variantes.find(p => p.variantId === id && p.sku === sku);
  if (preparation.productId !== productId || !prep) return blockedCatalog("No se recibió preparación autoritativa para esta variante.");
  const images = array(dto.images ?? []).map(string);
  return { variantId: id, productId, sku, status: choice(dto.status, ["BORRADOR", "ACTIVA", "INACTIVA"] as const),
    catalogVersion: dto.catalog_version === undefined ? null : integer(dto.catalog_version), identifyingAttributes: mapCommercialAttributes(dto.identifying_attributes ?? [], schemas),
    nonIdentifyingAttributes: mapCommercialAttributes(dto.non_identifying_attributes ?? [], schemas), images, imageUrl: images[0] ?? "",
    ...(typeof dto.image_id === "string" ? { imageId: dto.image_id } : {}),
    imageVerified:
      typeof dto.image_verified === "boolean"
        ? dto.image_verified
        : dto.imageVerified === true,
    physicalProfile: dto.physical_profile === undefined ? undefined : physical(dto.physical_profile), inventoryPreparationStatus: prep.inventario.status,
    inventoryStatus: prep.inventario.status, inventoryManualRetryAllowed: prep.inventario.manualRetryAllowed,
    inventoryPreparationCode: prep.inventario.code };
}
export function mapProduct(value: unknown, preparation: ProductPreparationView, schemas: CatalogAttributeMetadata[]): ProductDetailView {
  const dto = object(value); const id = string(dto.product_id); const hasVariants = boolean(dto.tiene_variantes);
  if (id !== preparation.productId || hasVariants !== preparation.hasVariants) return blockedCatalog("La preparación recibida pertenece a otro producto.");
  const variants = array(dto.variants).map(v => mapVariant(v, id, preparation, schemas));
  const images = array(dto.images ?? []).map(string);
  const mappedImages = Array.isArray(dto.images_metadata)
    ? dto.images_metadata.map((entry, idx) => {
        const meta = object(entry);
        return {
          url: string(meta.url),
          ...(typeof meta.image_id === "string" ? { imageId: meta.image_id } : {}),
          verified: meta.verified === true,
          principal: idx === 0,
        };
      })
    : images.map((url, idx) => ({ url, verified: false, principal: idx === 0 }));
  const statuses = [preparation.pricing.status, ...(preparation.inventario ? [preparation.inventario.status] : []),
    ...variants.filter(v => v.status === "ACTIVA").map(v => v.inventoryPreparationStatus)];
  const summary = statuses.every(s => s === "COMPLETED") ? "COMPLETED" : statuses.every(s => s === "PENDING") ? "PENDING"
    : statuses.includes("REJECTED") ? "REJECTED" : "PARTIAL";
  return { id, name: string(dto.name), skuBase: dto.sku_base == null ? null : string(dto.sku_base), hasVariants,
    categoryId: string(dto.categoria_id), categoryName: string(dto.categoria_id),
    typeId: string(dto.tipo_producto_id), typeName: string(dto.tipo_producto_id),
    brandId: string(dto.marca_id), brandName: string(dto.marca_id),
    status: choice(dto.status, ["BORRADOR", "ACTIVO", "INACTIVO"] as const), catalogVersion: dto.catalog_version === undefined ? null : integer(dto.catalog_version),
    preparationSummary: summary, description: dto.description == null ? "" : string(dto.description),
    imageUrl: mappedImages[0]?.url ?? images[0], images: mappedImages, attributes: mapCommercialAttributes(dto.attributes ?? [], schemas),
    physicalProfile: dto.perfil_fisico === undefined ? undefined : physical(dto.perfil_fisico), preparation,
    variants: variants.map(v => ({ variantId: v.variantId, sku: v.sku,
      attributesSummary: v.identifyingAttributes.map(formatAttributeValue).join(" / "), status: v.status,
      preparationStatus: v.inventoryPreparationStatus, manualRetryAllowed: v.inventoryManualRetryAllowed })) };
}
