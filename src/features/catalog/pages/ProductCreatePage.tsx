import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Button, Group, Stack, Text } from "@mantine/core";
import { IconDeviceFloppy, IconX } from "@tabler/icons-react";
import {
  FeedbackAlert,
  FormErrorSummary,
  PageHeader,
  UnsavedChangesModal,
} from "../../../components/shared";
import { useProductForm } from "../hooks/useProductForm";
import { ProductFormFields } from "../components/ProductFormFields";
import { readCatalogScenario } from "../services/catalogPresentation";
import {
  focusFieldByKey,
  focusFirstFormError,
} from "../../shared/focusFirstFormError";
import { useUnsavedChangesGuard } from "../../shared/useUnsavedChangesGuard";

const PRODUCT_FIELD_ORDER = [
  "nombre",
  "descripcion",
  "categoriaId",
  "marcaId",
  "tipoProductoId",
  "skuBase",
  "precioBaseInicial",
  "pesoKg",
  "largoCm",
  "anchoCm",
  "altoCm",
] as const;

const PRODUCT_FIELD_LABELS: Record<string, string> = {
  nombre: "Nombre del producto",
  descripcion: "Descripción comercial",
  categoriaId: "Categoría",
  marcaId: "Marca",
  tipoProductoId: "Tipo de producto",
  skuBase: "SKU Base",
  precioBaseInicial: "Precio base inicial",
  pesoKg: "Peso (kg)",
  largoCm: "Largo (cm)",
  anchoCm: "Ancho (cm)",
  altoCm: "Alto (cm)",
};

export function ProductCreatePage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const scenario = readCatalogScenario(params);
  const [cancelModalOpened, setCancelModalOpened] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const allowExitRef = useRef<(() => void) | null>(null);

  const {
    formData,
    updateField,
    updateAttribute,
    errors,
    validationAttempt,
    generalError,
    classifiedError,
    submitting,
    isDirty,
    writeOutcomeUnknown,
    reconciledProductId,
    reconcileCreateBySku,
    categories,
    brands,
    productTypes,
    attributeSchema,
    schemaLoading,
    schemaError,
    schemaConfirmed,
    loadingMasters,
    retrySchema,
    handleSubmit,
  } = useProductForm({
    scenario,
    onSuccess: (created) => {
      allowExitRef.current?.();
      // FLOW-003 §4.1: On 201 BORRADOR success, navigate immediately to S06 preparation!
      navigate(`/productos/${created.id}/preparacion`, {
        state: { justCreated: true },
      });
    },
  });

  const guard = useUnsavedChangesGuard(isDirty, submitting);
  useLayoutEffect(() => {
    allowExitRef.current = guard.allowNavigation;
  }, [guard.allowNavigation]);

  const lastValidationAttemptRef = useRef(0);
  useEffect(() => {
    if (
      validationAttempt === 0 ||
      lastValidationAttemptRef.current === validationAttempt
    ) {
      return;
    }
    lastValidationAttemptRef.current = validationAttempt;
    focusFirstFormError(formRef.current, errors, PRODUCT_FIELD_ORDER);
  }, [validationAttempt, errors]);

  const handleCancelClick = () => {
    if (isDirty) {
      setCancelModalOpened(true);
    } else {
      navigate("/productos");
    }
  };

  return (
    <Stack gap="xl">
      <PageHeader
        title="Crear producto"
        description="Ingresa los datos mínimos para guardar el producto en BORRADOR. La preparación de precio e inventario se inicia automáticamente al guardar."
        breadcrumbs={[
          { label: "Inicio", to: "/productos" },
          { label: "Catálogo", to: "/productos" },
          { label: "Productos", to: "/productos" },
          { label: "Crear producto" },
        ]}
      />

      {generalError && (
        <FeedbackAlert
          semantic="error"
          title={classifiedError?.title ?? "No se pudo guardar el borrador"}
        >
          <Stack gap="xs">
            <Text size="sm">{generalError}</Text>
            {classifiedError && (
              <Text size="xs" c="dimmed">
                {classifiedError.recoveryHint}
              </Text>
            )}
          </Stack>
        </FeedbackAlert>
      )}
      {writeOutcomeUnknown && (
        <Button
          variant="outline"
          onClick={async () => {
            const id = await reconcileCreateBySku();
            if (id) {
              guard.allowNavigation();
              navigate(`/productos/${id}`);
            }
          }}
        >
          Consultar Catálogo por SKU
        </Button>
      )}
      {reconciledProductId && (
        <Button
          variant="subtle"
          onClick={() => {
            guard.allowNavigation();
            navigate(`/productos/${reconciledProductId}`);
          }}
        >
          Abrir producto encontrado
        </Button>
      )}

      <FormErrorSummary
        errors={errors}
        fieldLabels={{
          ...PRODUCT_FIELD_LABELS,
          ...Object.fromEntries(attributeSchema.map((schema) => [`attr_${schema.caracteristicaId}`, schema.nombre])),
        }}
        onSelectField={(key) => focusFieldByKey(formRef.current, key)}
      />

      <form ref={formRef} noValidate onKeyDown={(event) => {
        // Enter in an editable input must not implicitly submit and move focus.
        if (event.key === "Enter" && !event.nativeEvent.isComposing && event.target instanceof HTMLInputElement) event.preventDefault();
      }} onSubmit={handleSubmit}>
        <Stack gap="xl">
          <ProductFormFields
            formData={formData}
            updateField={updateField}
            updateAttribute={updateAttribute}
            errors={errors}
            categories={categories}
            brands={brands}
            productTypes={productTypes}
            attributeSchema={attributeSchema}
            schemaConfirmed={schemaConfirmed}
            isEdit={false}
          />

          {schemaLoading && (
            <FeedbackAlert semantic="info" title="Cargando esquema">
              Confirmando las características de Taxonomía…
            </FeedbackAlert>
          )}
          {schemaError && (
            <FeedbackAlert semantic="error" title="Esquema no disponible">
              {schemaError}
              <Button onClick={retrySchema} variant="subtle">
                Reintentar esquema
              </Button>
            </FeedbackAlert>
          )}

          <Group justify="flex-start" gap="md" mt="md">
            <Button
              type="submit"
              loading={submitting}
              disabled={!schemaConfirmed || loadingMasters || writeOutcomeUnknown}
              leftSection={<IconDeviceFloppy size={16} />}
            >
              Guardar borrador
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={handleCancelClick}
              disabled={submitting}
              leftSection={<IconX size={16} />}
            >
              Cancelar
            </Button>
          </Group>
        </Stack>
      </form>

      <UnsavedChangesModal
        opened={cancelModalOpened || guard.blocked}
        submitting={submitting}
        description="Tienes cambios en el formulario que aún no has guardado. Si sales ahora, la información ingresada se perderá."
        onStay={() => {
          setCancelModalOpened(false);
          guard.stay();
        }}
        onDiscard={() => {
          setCancelModalOpened(false);
          if (guard.blocked) {
            guard.discard();
          } else {
            guard.allowNavigation();
            navigate("/productos");
          }
        }}
      />
    </Stack>
  );
}
