import { Link, useNavigate, useParams } from "react-router-dom";
import { Box, Button, Group, Stack } from "@mantine/core";
import { IconArrowLeft, IconCheck } from "@tabler/icons-react";
import { FeedbackAlert, PageHeader, PageSkeleton, UnsavedChangesModal } from "../../../components/shared";
import { useUnsavedChangesGuard } from "../../shared/useUnsavedChangesGuard";
import { useVariantDetail } from "../hooks/useVariantDetail";
import { useVariantForm } from "../hooks/useVariantForm";
import { VariantFormFields } from "../components/VariantFormFields";

export function VariantEditPage() {
  const { productId, variantId } = useParams<{ productId: string; variantId: string }>();
  const navigate = useNavigate();

  const { product, variant, loading, error } = useVariantDetail(productId, variantId);

  if (loading) {
    return <PageSkeleton variant="variant-form" label="Cargando variante para edición…" />;
  }

  if (error || !product || !variant) {
    return (
      <Box p="lg">
        <FeedbackAlert semantic="error" title="No se pudo cargar la variante">
          {error || "Variante o producto inexistente."}
        </FeedbackAlert>
        <Button
          component={Link}
          to={`/productos/${productId}/variantes`}
          mt="md"
          variant="subtle"
        >
          ← Volver a Variantes
        </Button>
      </Box>
    );
  }

  return (
    <VariantEditContent
      key={variantId}
      productId={productId!}
      variantId={variantId!}
      product={product}
      variant={variant}
      onNavigateBack={() => navigate(`/productos/${productId}/variantes/${variantId}`)}
    />
  );
}

interface VariantEditContentProps {
  productId: string;
  variantId: string;
  product: NonNullable<ReturnType<typeof useVariantDetail>["product"]>;
  variant: NonNullable<ReturnType<typeof useVariantDetail>["variant"]>;
  onNavigateBack: () => void;
}

function VariantEditContent({
  productId,
  variantId,
  product,
  variant,
  onNavigateBack,
}: VariantEditContentProps) {
  const form = useVariantForm({
    parentProduct: product,
    initialVariant: variant,
  });
  const guard = useUnsavedChangesGuard(form.isDirty, form.submitting);
  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    const saved = await form.handleSubmit(event);
    if (saved) {
      guard.allowNavigation();
      onNavigateBack();
    }
  };

  return (
    <Box p="lg">
      <form noValidate onSubmit={submit}>
        <PageHeader
          title={`Editar Variante: ${variant.sku}`}
          breadcrumbs={[
            { label: "Catálogo", to: "/productos" },
            { label: product.name, to: `/productos/${productId}` },
            { label: "Variantes", to: `/productos/${productId}/variantes` },
            { label: variant.sku, to: `/productos/${productId}/variantes/${variantId}` },
            { label: "Editar" },
          ]}
          actions={
            <Group gap="xs">
              <Button
                component={Link}
                to={`/productos/${productId}/variantes/${variantId}`}
                variant="subtle"
                leftSection={<IconArrowLeft size={16} />}
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                loading={form.submitting}
                disabled={form.saveDisabled}
                leftSection={<IconCheck size={16} />}
              >
                Guardar Cambios
              </Button>
            </Group>
          }
        />

        {form.generalError && (
          <Box mb="md">
            <FeedbackAlert semantic="error" title="No se pudo actualizar la variante">
              {form.generalError}
            </FeedbackAlert>
          </Box>
        )}

        <Stack gap="lg" mt="md">
          <VariantFormFields form={form} parentProduct={product} />

          <Group justify="flex-end" gap="xs">
            <Button
              component={Link}
              to={`/productos/${productId}/variantes/${variantId}`}
              variant="subtle"
            >
              Cancelar
            </Button>
            <Button type="submit" loading={form.submitting} disabled={form.saveDisabled}>
              Guardar Cambios
            </Button>
          </Group>
        </Stack>
      </form>
      <UnsavedChangesModal
        opened={guard.blocked}
        submitting={form.submitting}
        onStay={guard.stay}
        onDiscard={guard.discard}
      />
    </Box>
  );
}
