import { useCallback } from "react";
import {
  usePricingRevision,
  usePricingRuntime,
} from "../services/PricingContext";
import type { PriceQuery, PriceTarget } from "../services/pricingRepository";
import { usePricingRead } from "./usePricingRequest";

export function useCurrentPrice(query: PriceQuery, revision: number, target?: PriceTarget) {
  const { service } = usePricingRuntime();
  const update = usePricingRevision("read");
  const { targetId, channel } = query;
  const read = useCallback(
    (signal: AbortSignal) => service.read({ targetId, channel }, signal, target),
    [service, targetId, channel, target],
  );
  return usePricingRead(
    `${targetId}:${channel}:${revision}:${update}`,
    read,
    `${targetId}:${channel}`,
  );
}
