import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams, Link } from "react-router-dom";
import { Button, Group, Stack, Text } from "@mantine/core";
import { IconDeviceFloppy, IconX } from "@tabler/icons-react";
import {
  FeedbackAlert,
  FormErrorSummary,
  PageHeader,
  PageSkeleton,
  UnsavedChangesModal,
} from "../../../components/shared";
import { useProductDetail } from "../hooks/useProductDetail";
import { CatalogReadError } from "../components/CatalogReadError";
import { useProductForm } from "../hooks/useProductForm";
import { ProductFormFields } from "../components/ProductFormFields";
import { readCatalogScenario } from "../services/catalogPresentation";
import {
  focusFieldByKey,
  focusFirstFormError,
} from "../../shared/focusFirstFormError";
import { useUnsavedChangesGuard } from "../../shared/useUnsavedChangesGuard";

const EDIT_FIELD_ORDER = [
  "nombre",
  "descripcion",
  "categoriaId",
  "marcaId",
  "tipoProductoId",
  "pesoKg",
  "largoCm",
  "anchoCm",
  "altoCm",
] as const;

const EDIT_FIELD_LABELS: Record<string, string> = {
  nombre: "Nombre del producto",
  descripcion: "Descripción comercial",
  categoriaId: "Categoría",
  marcaId: "Marca",
  tipoProductoId: "Tipo de producto",
  pesoKg: "Peso (kg)",
  largoCm: "Largo (cm)",
  anchoCm: "Ancho (cm)",
  altoCm: "Alto (cm)",
};

export function ProductEditPage() {
  const { productId } = useParams<{ productId: string }>();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const scenario = readCatalogScenario(params);

  const detailState = useProductDetail(productId || "", scenario);

  if (detailState.status === "loading") {
    return (
      <PageSkeleton
        variant="product-edit"
        label="Cargando datos del producto..."
      />
    );
  }

  if (["error", "forbidden", "session"].includes(detailState.status))
    return <CatalogReadError error={detailState.error} />;

  if (detailState.status === "not_found" || !detailState.product) {
    return (
      <Stack gap="xl">
        <PageHeader
          title="Producto no encontrado"
          breadcrumbs={[
            { label: "Inicio", to: "/productos" },
            { label: "Catálogo", to: "/productos" },
            { label: "Productos", to: "/productos" },
            { label: "No encontrado" },
          ]}
        />
        <FeedbackAlert semantic="error" title="404 - Producto inexistente">
          El producto solicitado no existe o fue dado de baja.
        </FeedbackAlert>
        <Button component={Link} to="/productos" variant="outline" w="fit-content">
          Volver al listado de productos
        </Button>
      </Stack>
    );
  }

  if (detailState.product.catalogVersion === null) {
    return (
      <Stack gap="md">
        <PageHeader
          title={`Detalle de solo lectura: ${detailState.product.name}`}
          breadcrumbs={[
            { label: "Catálogo", to: "/productos" },
            { label: "Edición no disponible" },
          ]}
        />
        <FeedbackAlert semantic="warning" title="No se puede editar este producto">
          Para guardar cambios se necesita una versión confirmada del registro
          administrativo.
        </FeedbackAlert>
        <Button
          component={Link}
          to={`/productos/${detailState.product.id}`}
          variant="outline"
          w="fit-content"
        >
          Volver al detalle
        </Button>
      </Stack>
    );
  }

  return (
    <ProductEditFormContent
      product={detailState.product}
      scenario={scenario}
      onNavigateBack={() => navigate(`/productos/${detailState.product?.id}`)}
    />
  );
}

function ProductEditFormContent({
  product,
  scenario,
  onNavigateBack,
}: {
  product: NonNullable<ReturnType<typeof useProductDetail>["product"]>;
  scenario?: string;
  onNavigateBack: () => void;
}) {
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
    categories,
    brands,
    productTypes,
    attributeSchema,
    schemaLoading,
    schemaError,
    schemaConfirmed,
    canCorrectType,
    loadingMasters,
    retrySchema,
    handleSubmit,
  } = useProductForm({
    initialProduct: product,
    scenario,
    onSuccess: () => {
      allowExitRef.current?.();
      onNavigateBack();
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
    focusFirstFormError(formRef.current, errors, EDIT_FIELD_ORDER);
  }, [validationAttempt, errors]);

  const handleCancelClick = () => {
    if (isDirty) {
      setCancelModalOpened(true);
    } else {
      onNavigateBack();
    }
  };

  return (
    <Stack gap="xl">
      <PageHeader
        title={`Editar: ${product.name}`}
        description="Modifica los campos descriptivos y características autorizadas. El SKU base y modelo de venta permanecen inmutables."
        breadcrumbs={[
          { label: "Inicio", to: "/productos" },
          { label: "Catálogo", to: "/productos" },
          { label: "Productos", to: "/productos" },
          { label: product.name, to: `/productos/${product.id}` },
          { label: "Editar producto" },
        ]}
      />

      {generalError && (
        <FeedbackAlert
          semantic="error"
          title={classifiedError?.title ?? "No se pudieron guardar los cambios"}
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

      <FormErrorSummary
        errors={errors}
        fieldLabels={{
          ...EDIT_FIELD_LABELS,
          ...Object.fromEntries(attributeSchema.map((schema) => [`attr_${schema.caracteristicaId}`, schema.nombre])),
        }}
        onSelectField={(key) => focusFieldByKey(formRef.current, key)}
      />

      {schemaError && (
        <FeedbackAlert semantic="error" title="Esquema no disponible">
          {schemaError}
          <Button onClick={retrySchema} variant="subtle">
            Reintentar esquema
          </Button>
        </FeedbackAlert>
      )}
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
            schemaLoading={schemaLoading}
            schemaConfirmed={schemaConfirmed}
            isEdit={true}
            canCorrectType={canCorrectType}
          />

          <Group justify="flex-start" gap="md" mt="md">
            <Button
              type="submit"
              loading={submitting}
              disabled={!schemaConfirmed || loadingMasters || writeOutcomeUnknown}
              leftSection={<IconDeviceFloppy size={16} />}
            >
              Guardar cambios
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
        description="Tienes modificaciones pendientes que no han sido guardadas. Si continúas, se descartarán todos los cambios."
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
            onNavigateBack();
          }
        }}
      />
    </Stack>
  );
}
