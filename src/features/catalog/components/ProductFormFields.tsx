import { DismissibleAlert as Alert } from "../../../components/shared/DismissibleAlert";
import {
  Group,
  NumberInput,
  Radio,
  Select,
  SimpleGrid,
  Stack,
  Text,
  Textarea,
  TextInput,
 } from "@mantine/core";
import { IconInfoCircle } from "@tabler/icons-react";
import { SectionCard } from "../../../components/shared";
import { CatalogImageUploadField } from "./CatalogImageUploadField";
import { calculateVolumeCm3 } from "../services/catalogPresentation";
import type { ProductFormData } from "../hooks/useProductForm";
import type {
  AttributeSchema,
  TaxonomyBrand,
  TaxonomyCategory,
  TaxonomyProductType,
} from "../services/taxonomyRepository";

interface ProductFormFieldsProps {
  formData: ProductFormData;
  updateField: <K extends keyof ProductFormData>(
    field: K,
    value: ProductFormData[K],
  ) => void;
  updateAttribute: (caracteristicaId: string, value: string | number) => void;
  errors: Record<string, string>;
  categories: TaxonomyCategory[];
  brands: TaxonomyBrand[];
  productTypes: TaxonomyProductType[];
  attributeSchema: AttributeSchema[];
  schemaLoading?: boolean;
  schemaConfirmed: boolean;
  isEdit?: boolean;
  canCorrectType?: boolean;
}

function parseNumericValue(val: string | number | undefined): number | undefined {
  if (val === undefined || val === "") return undefined;
  if (typeof val === "number") return Number.isNaN(val) ? undefined : val;
  const parsed = parseFloat(String(val).trim());
  return Number.isNaN(parsed) ? undefined : parsed;
}

export function ProductFormFields({
  formData,
  updateField,
  updateAttribute,
  errors,
  categories,
  brands,
  productTypes,
  attributeSchema,
  schemaLoading = false,
  schemaConfirmed,
  isEdit = false,
  canCorrectType = false,
}: ProductFormFieldsProps) {
  const categoryOptions = categories.map((c) => ({
    value: c.id,
    label: c.nombre,
    disabled: !c.activo,
  }));
  const brandOptions = brands.map((b) => ({
    value: b.id,
    label: b.nombre,
    disabled: !b.activo,
  }));
  const typeOptions = productTypes.map((t) => ({
    value: t.id,
    label: t.nombre,
    disabled: !t.activo,
  }));

  const volume = calculateVolumeCm3(
    formData.largoCm,
    formData.anchoCm,
    formData.altoCm,
  );

  return (
    <Stack gap="xl" maw={880}>
      {/* CARD 1: Identidad y Datos Generales */}
      <SectionCard
        title="1. Identidad y Datos Generales"
        description="Ingresa la información descriptiva y clasificaciones taxonómicas."
      >
        <Stack gap="md">
          <TextInput
            data-field="nombre"
            name="nombre"
            label="Nombre del producto"
            required
            placeholder="Ej. Camiseta Running Endurance"
            value={formData.nombre}
            onChange={(e) => updateField("nombre", e.currentTarget.value)}
            error={errors.nombre}
          />

          <Textarea
            data-field="descripcion"
            name="descripcion"
            label="Descripción comercial"
            required
            rows={3}
            placeholder="Describe las características principales, materiales, uso recomendado..."
            value={formData.descripcion}
            onChange={(e) => updateField("descripcion", e.currentTarget.value)}
            error={errors.descripcion}
          />

          <SimpleGrid cols={{ base: 1, sm: 3 }} spacing="md">
            <Select
              data-field="categoriaId"
              name="categoriaId"
              label="Categoría"
              required
              data={categoryOptions}
              value={formData.categoriaId}
              onChange={(val) => updateField("categoriaId", val || "")}
              error={errors.categoriaId}
            />

            <Select
              data-field="marcaId"
              name="marcaId"
              label="Marca"
              required
              data={brandOptions}
              value={formData.marcaId}
              onChange={(val) => updateField("marcaId", val || "")}
              error={errors.marcaId}
            />

            <div>
              <Select
                data-field="tipoProductoId"
                name="tipoProductoId"
                label="Tipo de producto"
                required
                data={typeOptions}
                value={formData.tipoProductoId}
                onChange={(val) => updateField("tipoProductoId", val || "")}
                error={errors.tipoProductoId}
                disabled={isEdit && !canCorrectType}
              />
              {isEdit && (
                <Text size="xs" c="dimmed" mt={4}>
                  {canCorrectType
                    ? "Catálogo verificará la versión y los atributos antes de guardar la corrección."
                    : "Catálogo no confirmó que este producto pueda corregir su tipo."}
                </Text>
              )}
            </div>
          </SimpleGrid>
        </Stack>
      </SectionCard>

      {/* CARD 2: Modelo de Venta y Precio Inicial */}
      <SectionCard
        title="2. Modelo de Venta y Precio Inicial"
        description="Define si el producto es simple o maneja variantes, y establece su SKU base."
      >
        <Stack gap="md">
          <div>
            <Text size="sm" fw={600} mb={6}>
              Modelo de venta {!isEdit && <span style={{ color: "red" }}>*</span>}
            </Text>
            <Radio.Group
              value={formData.tieneVariantes ? "variants" : "simple"}
              onChange={(val) => updateField("tieneVariantes", val === "variants")}
            >
              <Group gap="xl">
                <Radio
                  value="simple"
                  label="Producto Simple (Unidad vendible directa con SKU propio)"
                  disabled={isEdit}
                />
                <Radio
                  value="variants"
                  label="Producto con Variantes (Padre agrupador de SKUs vendibles)"
                  disabled={isEdit}
                />
              </Group>
            </Radio.Group>
            {isEdit && (
              <Text size="xs" c="dimmed" mt={4}>
                El modelo de venta queda fijado permanentemente en el alta.
              </Text>
            )}
          </div>

          <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="md">
            <div>
              <TextInput
                data-field="skuBase"
                name="skuBase"
                label="SKU Base"
                required={!isEdit}
                placeholder="Ej. CAM-RUN-001"
                value={formData.skuBase}
                onChange={(e) =>
                  updateField("skuBase", e.currentTarget.value.toUpperCase())
                }
                error={errors.skuBase}
                disabled={isEdit}
              />
              {isEdit && (
                <Text size="xs" c="dimmed" mt={4}>
                  El SKU base constituye la identidad inmutable del producto.
                </Text>
              )}
            </div>

            <div>
              <NumberInput
                data-field="precioBaseInicial"
                name="precioBaseInicial"
                label="Precio base inicial (S/.)"
                required={!isEdit}
                min={0.01}
                clampBehavior="none"
                step={0.5}
                decimalScale={2}
                placeholder="0.00"
                value={formData.precioBaseInicial ?? ""}
                onChange={(val) =>
                  updateField("precioBaseInicial", parseNumericValue(val))
                }
                error={errors.precioBaseInicial}
                disabled={isEdit}
              />
              {isEdit ? (
                <Text size="xs" c="dimmed" mt={4}>
                  El precio vigente se gestiona desde el módulo de Precios.
                </Text>
              ) : (
                <Text size="xs" c="dimmed" mt={4}>
                  Iniciará la preparación automática de Pricing tras guardar el borrador.
                </Text>
              )}
            </div>
          </SimpleGrid>
        </Stack>
      </SectionCard>

      {/* CARD 3: Perfil Físico (Simple Only) */}
      <SectionCard
        title="3. Perfil Físico"
        description={
          formData.tieneVariantes
            ? "No aplica para producto con variantes"
            : "Medidas y peso del SKU simple vendible."
        }
      >
        {formData.tieneVariantes ? (
          <Alert dismissBehavior="dismiss" icon={<IconInfoCircle size={16} />} color="blue" variant="light">
            Las dimensiones y el peso se gestionan en cada variante.
          </Alert>
        ) : (
          <Stack gap="md">
            <SimpleGrid cols={{ base: 2, sm: 4 }} spacing="md">
              <NumberInput
                data-field="pesoKg"
                name="pesoKg"
                label="Peso (kg)"
                min={0.01}
                clampBehavior="none"
                step={0.1}
                placeholder="0.00"
                value={formData.pesoKg ?? ""}
                onChange={(val) =>
                  updateField("pesoKg", parseNumericValue(val))
                }
                error={errors.pesoKg}
              />
              <NumberInput
                data-field="largoCm"
                name="largoCm"
                label="Largo (cm)"
                min={0.1}
                clampBehavior="none"
                step={1}
                placeholder="0.0"
                value={formData.largoCm ?? ""}
                onChange={(val) =>
                  updateField("largoCm", parseNumericValue(val))
                }
                error={errors.largoCm}
              />
              <NumberInput
                data-field="anchoCm"
                name="anchoCm"
                label="Ancho (cm)"
                min={0.1}
                clampBehavior="none"
                step={1}
                placeholder="0.0"
                value={formData.anchoCm ?? ""}
                onChange={(val) =>
                  updateField("anchoCm", parseNumericValue(val))
                }
                error={errors.anchoCm}
              />
              <NumberInput
                data-field="altoCm"
                name="altoCm"
                label="Alto (cm)"
                min={0.1}
                clampBehavior="none"
                step={1}
                placeholder="0.0"
                value={formData.altoCm ?? ""}
                onChange={(val) =>
                  updateField("altoCm", parseNumericValue(val))
                }
                error={errors.altoCm}
              />
            </SimpleGrid>

            {volume !== null && (
              <Text size="sm" c="dimmed" fw={500}>
                Volumen derivado estimado: <strong>{volume.toLocaleString()} cm³</strong> (no enviado como campo independiente).
              </Text>
            )}

            <Text size="xs" c="dimmed">
              Nota: en BORRADOR se permiten medidas parciales (siempre que los valores ingresados sean &gt; 0). Para publicar en ACTIVO se exigirán las 4 medidas completas.
            </Text>
          </Stack>
        )}
      </SectionCard>

      {/* CARD 4: Imagen y Características Técnicas */}
      <SectionCard
        title="4. Imagen y Características Técnicas"
        description="Agrega la referencia visual y los atributos según el tipo de producto seleccionado."
      >
        <Stack gap="lg">
          <CatalogImageUploadField
            label="Imagen de publicación"
            description="Sube un archivo PNG, JPEG o WebP (máx. 5 MiB). En borrador es opcional; se exigirá una imagen verificada para activar el producto."
            imageId={formData.imageId}
            imageUrl={formData.imageUrl}
            verified={formData.imageVerified}
            error={errors.imageUrl}
            onChange={(next) => {
              updateField("imageId", next.imageId);
              updateField("imageUrl", next.imageUrl);
              updateField("imageVerified", next.verified);
            }}
          />

          <div>
            <Text size="sm" fw={600} mb="xs">
              Características técnicas del tipo {schemaConfirmed ? `(${attributeSchema.length})` : "(sin confirmar)"}
            </Text>

            {schemaLoading ? (
              <Text size="sm" c="dimmed" role="status">
                Confirmando las características de Taxonomía…
              </Text>
            ) : !schemaConfirmed ? (
              <Text size="sm" c="dimmed">Las características no están disponibles hasta confirmar el esquema.</Text>
            ) : attributeSchema.length === 0 ? (
              <Text size="sm" c="dimmed">
                Este tipo de producto no tiene características asociadas en Taxonomía.
              </Text>
            ) : (
              <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="md">
                {attributeSchema.map((schema) => {
                  const currentValue = formData.atributos[schema.caracteristicaId];
                  const label = `${schema.nombre}${schema.obligatorio ? " *" : ""}`;
                  const field = `attr_${schema.caracteristicaId}`;
                  const inputProps = { "data-field": field, name: field, error: errors[field] };

                  if (schema.tipo === "TEXTO") {
                    return (
                      <TextInput
                        key={schema.caracteristicaId}
                        {...inputProps}
                        label={label}
                        placeholder={`Ingresa ${schema.nombre.toLowerCase()}...`}
                        value={currentValue !== undefined ? String(currentValue) : ""}
                        onChange={(e) =>
                          updateAttribute(
                            schema.caracteristicaId,
                            e.currentTarget.value,
                          )
                        }
                      />
                    );
                  }

                  if (schema.tipo === "NUMERO") {
                    return (
                      <NumberInput
                        key={schema.caracteristicaId}
                        {...inputProps}
                        label={`${label} ${schema.unidad ? `(${schema.unidad})` : ""}`}
                        placeholder="0"
                        value={typeof currentValue === "number" ? currentValue : ""}
                        onChange={(val) => {
                          const parsed = parseNumericValue(val);
                          updateAttribute(
                            schema.caracteristicaId,
                            parsed !== undefined ? parsed : "",
                          );
                        }}
                      />
                    );
                  }

                  if (schema.tipo === "LISTA") {
                    const opts =
                      schema.opciones?.map((o) => ({
                        value: o.id,
                        label: o.valor,
                      })) || [];
                    return (
                      <Select
                        key={schema.caracteristicaId}
                        {...inputProps}
                        label={label}
                        placeholder="Selecciona una opción"
                        data={opts}
                        value={currentValue ? String(currentValue) : null}
                        onChange={(val) =>
                          updateAttribute(schema.caracteristicaId, val || "")
                        }
                      />
                    );
                  }

                  return null;
                })}
              </SimpleGrid>
            )}
          </div>
        </Stack>
      </SectionCard>
    </Stack>
  );
}
