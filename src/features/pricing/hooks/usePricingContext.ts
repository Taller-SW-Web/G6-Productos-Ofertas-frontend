import { useContext } from "react";
import { useSearchParams } from "react-router-dom";
import { RoutePricingCatalogContext, usePricingCatalog, usePricingRuntime } from "../services/PricingContext";
import type { PriceQuery } from "../services/pricingRepository";
import { DataModeContext } from "../../../app/config/DataModeContext";
const channels: PriceQuery["channel"][] = ["global", "retail", "marketplace", "chatbot", "ventas"];

export function usePricingContext(skuLookup = false, watchCatalog = true) {
  const [params, setParams] = useSearchParams();
  const mode = useContext(DataModeContext);
  const routeCatalog = useContext(RoutePricingCatalogContext);
  const { service } = usePricingRuntime();
  const legacyCatalog = usePricingCatalog(watchCatalog && !service.catalogSelection);
  const catalog = routeCatalog ?? legacyCatalog;
  const targets = catalog.status === "success" ? catalog.result : [];
  const raw = params.get("target");
  // Default only to an available product. Never select a variant or fabricate an ID.
  const target = raw
    ? targets.find((row) => row.id === raw)
    : targets.find((row) => row.kind === "product");
  const query: PriceQuery = {
    targetId: target?.id ?? "",
    channel: (mode === "api" || skuLookup || target?.kind === "variant") && channels.includes(params.get("channel") as PriceQuery["channel"])
      ? params.get("channel") as PriceQuery["channel"] : "global",
  };
  return {
    params,
    setParams,
    catalog,
    targets,
    target,
    query,
    suffix: `?${params.toString()}`,
    invalid: catalog.status === "success" && !target,
  };
}
