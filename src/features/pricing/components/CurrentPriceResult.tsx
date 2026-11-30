import { useContext } from "react";
import { useSearchParams } from "react-router-dom";
import { Button, Skeleton, Stack, Text } from "@mantine/core";
import { EmptyState, FeedbackAlert } from "../../../components/shared";
import { DataModeContext } from "../../../app/config/DataModeContext";
import { useCurrentPrice } from "../hooks/useCurrentPrice";
import { priceChannelLabel } from "../services/pricePresentation";
import type { PriceQuery, PriceTarget } from "../services/pricingRepository";
import { PriceSummary } from "./PriceSummary";
import { PriceBreakdown } from "./PriceBreakdown";
import { PricingLinks } from "./PricingPageFrame";

export function CurrentPriceResult({ query, revision, onRetry, target }: {
  query: PriceQuery;
  revision: number;
  onRetry: () => void;
  target?: PriceTarget;
}) {
  const [params] = useSearchParams();
  const mode = useContext(DataModeContext);
  const actionParams = new URLSearchParams(params);
  if (mode === "api") {
    actionParams.set("target", query.targetId);
    actionParams.set("channel", query.channel);
  }
  const { state, previous } = useCurrentPrice(query, revision, target);
  const snapshot = state.status === "success" ? state.result : previous;
  const fresh = state.status === "success" && state.result !== null;
  return (
    <Stack gap="lg">
      {state.status === "loading" && (
        <Stack gap="sm" role="status">
          <Text size="sm">
            {previous ? "Actualizando consulta…" : "Cargando precio…"}
          </Text>
          {!previous && <Skeleton height={120} radius="md" />}
        </Stack>
      )}
      {state.status === "error" && (
        <FeedbackAlert
          semantic="error"
          title="Precio no disponible"
          actions={
            <Button
              variant="outline"
              onClick={onRetry}
            >
              Volver a consultar
            </Button>
          }
        >
          {state.message}
        </FeedbackAlert>
      )}
      {snapshot && (
        <>
          {!fresh && (
            <FeedbackAlert
              semantic="warning"
              title="Última consulta disponible"
            >
              Se conserva la última lectura de este objetivo; no se presenta
              como una consulta actualizada. Las acciones que requieren lectura
              vigente están bloqueadas.
            </FeedbackAlert>
          )}
          {query.channel !== "global" &&
            snapshot.price.channel === "global" && (
              <FeedbackAlert semantic="info" title="Fallback al precio global">
                Para el canal {priceChannelLabel(query.channel)} seleccionado, el precio disponible
                corresponde al alcance global.
              </FeedbackAlert>
            )}
          <PriceSummary price={snapshot.price} />
          {fresh && <PricingLinks suffix={`?${actionParams.toString()}`} canEdit={mode !== "api" ||
            (!snapshot.price.inherited && snapshot.price.channel === query.channel)} />}
          <PriceBreakdown rows={snapshot.breakdown} />
        </>
      )}
      {state.status === "success" && !state.result && (
        <EmptyState
          title="Sin precio aplicable"
          description="No hay un precio disponible para la selección."
        />
      )}
    </Stack>
  );
}
