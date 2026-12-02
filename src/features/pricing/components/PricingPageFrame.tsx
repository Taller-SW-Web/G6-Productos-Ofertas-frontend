import { Suspense, useState, type ReactNode } from "react";
import { Button, Group, Stack, Text } from "@mantine/core";
import { Link, useSearchParams } from "react-router-dom";
import {
  EmptyState,
  FeedbackAlert,
  PageHeader,
} from "../../../components/shared";
import { usePricingContext } from "../hooks/usePricingContext";
import { usePricingRead } from "../hooks/usePricingRequest";
import { priceChannelLabel } from "../services/pricePresentation";
import {
  RoutePricingCatalogContext,
  usePricingRuntime,
  useRetryPricingCatalog,
} from "../services/PricingContext";

interface FrameProps {
  title: string;
  description: string;
  children: ReactNode;
  requiresTarget?: boolean;
  actions?: ReactNode;
}

export function PricingPageFrame(props: FrameProps) {
  const [params] = useSearchParams();
  const selection = usePricingRuntime().service.catalogSelection;
  const targetId = params.get("target");
  const [attempt, setAttempt] = useState(0);
  const { state } = usePricingRead("pricing-route-target:" + targetId + ":" + attempt, async (signal) => {
    if (!selection) return [];
    if (targetId) {
      const target = await selection.resolve(targetId, signal);
      return target ? [target] : [];
    }
    const { items } = await selection.products(1, signal);
    return items.length ? [items[0]!.target] : [];
  }, undefined, !!selection && props.requiresTarget !== false);
  return selection ? (
    <RoutePricingCatalogContext.Provider value={state}>
      <PricingFrame {...props} retrySelection={() => setAttempt(value => value + 1)} />
    </RoutePricingCatalogContext.Provider>
  ) : <PricingFrame {...props} />;
}

function PricingFrame({
  title,
  description,
  children,
  requiresTarget = true,
  actions,
  retrySelection,
}: FrameProps & { retrySelection?: () => void }) {
  const context = usePricingContext(false, requiresTarget);
  const runtime = usePricingRuntime();
  const retryCatalog = useRetryPricingCatalog();
  const Tools = runtime.ReviewTools;
  return (
    <>
      <PageHeader
        title={title}
        description={description}
        breadcrumbs={[
          { label: "Precios", to: `/precios${context.suffix}` },
          { label: title },
        ]}
        actions={
          actions ?? (
            <Button
              component={Link}
              to={`/precios${context.suffix}`}
              variant="outline"
            >
              Volver a precios
            </Button>
          )
        }
      />
      <Stack gap="lg">
        {Tools && (
          <Suspense fallback={null}>
            <Tools />
          </Suspense>
        )}
        {requiresTarget && context.catalog.status === "loading" ? (
          <Text size="sm" role="status">
            Cargando productos y SKU…
          </Text>
        ) : requiresTarget && context.catalog.status === "error" ? (
          <FeedbackAlert
            semantic="error"
            title="Selección no disponible"
            actions={
              <Button variant="outline" onClick={retrySelection ?? retryCatalog}>
                Volver a cargar productos y SKU
              </Button>
            }
          >
            {context.catalog.message}
          </FeedbackAlert>
        ) : requiresTarget && context.invalid ? (
          <EmptyState
            title="Selecciona un objetivo válido"
            description="Selecciona un producto o SKU disponible en el catálogo conectado."
            action={
              <Button component={Link} to="/precios" variant="outline">
                Seleccionar producto o SKU
              </Button>
            }
          />
        ) : (
          children
        )}
      </Stack>
    </>
  );
}
export function PricingLinks({ suffix, canEdit = true }: { suffix: string; canEdit?: boolean }) {
  return (
    <Group gap="sm" aria-label="Tareas de precios">
      {canEdit && <Button component={Link} to={`/precios/editar${suffix}`}>
        Editar precio
      </Button>}
      <Button
        component={Link}
        to={`/precios/programaciones${suffix}`}
        variant="outline"
      >
        Programar precio
      </Button>
      <Button
        component={Link}
        to={`/precios/historico${suffix}`}
        variant="outline"
      >
        Consultar histórico
      </Button>
    </Group>
  );
}
export function PricingContextLabel({
  label,
  channel,
}: {
  label: string;
  channel: string;
}) {
  const channelLabel = channel === "global" || channel === "retail" || channel === "marketplace" || channel === "chatbot" || channel === "ventas"
    ? priceChannelLabel(channel) : "Global";
  return (
    <Text size="sm" fw={600}>
      {label} · Canal solicitado: {channelLabel}
    </Text>
  );
}
