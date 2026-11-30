import { useState } from "react";
import { Link } from "react-router-dom";
import { Button, Stack } from "@mantine/core";
import { CurrentPriceResult } from "../components/CurrentPriceResult";
import { PriceFilters } from "../components/PriceFilters";
import { ApiCurrentPricePage } from "./ApiCurrentPricePage";
import { usePricingRuntime } from "../services/PricingContext";
import { usePricingContext } from "../hooks/usePricingContext";
import type { PriceQuery } from "../services/pricingRepository";
import { PricingPageFrame } from "../components/PricingPageFrame";

export function CurrentPricePage() {
  const { catalogSelection } = usePricingRuntime().service;
  return catalogSelection ? <ApiCurrentPricePage selection={catalogSelection} /> : <LocalCurrentPricePage />;
}

function LocalCurrentPricePage() {
  const context = usePricingContext();
  return (
    <PricingPageFrame
      title="Gestión de precios"
      description="Consulta los precios vigentes de productos y variantes (SKU)."
      actions={
        <Button
          component={Link}
          to={`/precios/importar${context.suffix}`}
          variant="outline"
        >
          Importar precios
        </Button>
      }
    >
      <CurrentPriceContent
        key={`${context.query.targetId}:${context.query.channel}`}
        query={context.query}
        onApply={(next) =>
          context.setParams((prev) => {
            const values = new URLSearchParams(prev);
            values.set("target", next.targetId);
            values.set("channel", next.channel);
            return values;
          })
        }
      />
    </PricingPageFrame>
  );
}
function CurrentPriceContent({
  query,
  onApply,
}: {
  query: PriceQuery;
  onApply: (query: PriceQuery) => void;
}) {
  const context = usePricingContext();
  const [draft, setDraft] = useState(query);
  const [revision, setRevision] = useState(0);
  return (
    <Stack gap="lg">
      <PriceFilters
        targets={context.targets}
        draft={draft}
        applied={query}
        onChange={setDraft}
        onConsult={() => {
          onApply(draft);
          setRevision((value) => value + 1);
        }}
      />
      <CurrentPriceResult query={query} revision={revision} onRetry={() => setRevision(value => value + 1)} />
    </Stack>
  );
}
