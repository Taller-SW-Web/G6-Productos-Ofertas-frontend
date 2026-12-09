import { useContext, useEffect, useState } from "react";
import { DataModeContext } from "../../../app/config/DataModeContext";
import { InventoryError } from "../services/inventoryErrors";
import { getInventoryRepository } from "../services/inventoryProvider";
import { useInventoryChangeSignal } from "./useInventoryChangeSignal";
import type {
  DashboardFiltersQuery,
  InventoryAlert,
  InventoryKpiSummary,
  LocationDistribution,
  StockItem,
} from "../services/inventoryTypes";

// Estado de una sección del dashboard. `blockedReason` distingue una limitación
// del contrato (la operación no existe o no admite el filtro) de un fallo real
// de transporte/servidor, para no presentar ambas situaciones igual.
export interface DashboardSectionState {
  error: string | null;
  blockedReason: string | null;
}

export interface InventoryDashboardSections {
  kpis: DashboardSectionState;
  alerts: DashboardSectionState;
  distribution: DashboardSectionState;
  stockItems: DashboardSectionState;
}

const EMPTY_SECTION: DashboardSectionState = {
  error: null,
  blockedReason: null,
};

function describeSection(
  reason: unknown,
  fallback: string,
): DashboardSectionState {
  if (
    reason instanceof InventoryError &&
    reason.code === "CONTRATO_BLOQUEADO"
  ) {
    return { error: null, blockedReason: reason.message };
  }
  return {
    error:
      reason instanceof Error && reason.message ? reason.message : fallback,
    blockedReason: null,
  };
}

function sectionOf<T>(
  result: PromiseSettledResult<T>,
  fallback: string,
): DashboardSectionState {
  return result.status === "rejected"
    ? describeSection(result.reason, fallback)
    : EMPTY_SECTION;
}

function fulfilled<T>(result: PromiseSettledResult<T>, fallback: T): T {
  return result.status === "fulfilled" ? result.value : fallback;
}

export function useInventoryDashboard(filters: DashboardFiltersQuery, enabled = true) {
  const mode = useContext(DataModeContext);
  const revision = useInventoryChangeSignal();
  const { search, category, brand, locationId, status } = filters;

  // El mismo refresh explícito invalida ambas lecturas; cada filtro invalida solo la que lo usa.
  const [reloadToken, setReloadToken] = useState(0);
  const aggregateCategory = mode === "mock" ? category : undefined;
  const aggregateBrand = mode === "mock" ? brand : undefined;
  const aggregateKey = JSON.stringify([mode, aggregateCategory, aggregateBrand, locationId]);
  const detailKey = JSON.stringify([mode, search, category, brand, locationId, status]);
  const requestRevision = JSON.stringify([revision, reloadToken]);

  const [aggregate, setAggregate] = useState<{
    key: string;
    revision: string;
    kpis: InventoryKpiSummary | null;
    distribution: LocationDistribution[];
    kpiState: DashboardSectionState;
    distributionState: DashboardSectionState;
  }>();
  const [detail, setDetail] = useState<{
    key: string;
    revision: string;
    alerts: InventoryAlert[];
    stockItems: StockItem[];
    alertsState: DashboardSectionState;
    stockState: DashboardSectionState;
  }>();

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    const filters = mode === "mock"
      ? { category: aggregateCategory, brand: aggregateBrand, locationId }
      : { locationId };
    const repository = getInventoryRepository();
    // El adaptador HTTP comparte esta consulta entre las dos secciones y consumidores.
    void Promise.allSettled([
      repository.getDashboardKpis(filters),
      repository.getLocationDistribution(filters),
    ]).then(([kpis, distribution]) => {
      if (!active) return;
      setAggregate({
        key: aggregateKey,
        revision: requestRevision,
        kpis: fulfilled(kpis, null),
        distribution: fulfilled(distribution, []),
        kpiState: sectionOf(kpis, "Error al cargar los indicadores del dashboard."),
        distributionState: sectionOf(distribution, "Error al cargar la distribución por ubicación."),
      });
    });
    return () => { active = false; };
  }, [enabled, mode, aggregateCategory, aggregateBrand, locationId, aggregateKey, requestRevision]);

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    const filters = { search, category, brand, locationId, status };
    const repository = getInventoryRepository();
    void Promise.allSettled([
      repository.getDashboardAlerts(filters, controller.signal),
      repository.getStockItems(filters, controller.signal),
    ]).then(([alerts, stock]) => {
      if (controller.signal.aborted) return;
      setDetail({
        key: detailKey,
        revision: requestRevision,
        alerts: fulfilled(alerts, []),
        stockItems: fulfilled(stock, []),
        alertsState: sectionOf(alerts, "Error al cargar las alertas del dashboard."),
        stockState: sectionOf(stock, "Error al cargar las existencias por SKU."),
      });
    });
    return () => controller.abort();
  }, [enabled, search, category, brand, locationId, status, detailKey, requestRevision]);

  const currentAggregate = enabled && aggregate?.key === aggregateKey ? aggregate : undefined;
  const currentDetail = enabled && detail?.key === detailKey ? detail : undefined;
  const aggregateLoading = !enabled || !currentAggregate;
  const detailLoading = !enabled || !currentDetail;

  return {
    kpis: currentAggregate?.kpis ?? null,
    generatedAt: currentAggregate?.kpis?.generatedAt ?? null,
    distribution: currentAggregate?.distribution ?? [],
    alerts: currentDetail?.alerts ?? [],
    stockItems: currentDetail?.stockItems ?? [],
    sections: {
      kpis: currentAggregate?.kpiState ?? EMPTY_SECTION,
      alerts: currentDetail?.alertsState ?? EMPTY_SECTION,
      distribution: currentAggregate?.distributionState ?? EMPTY_SECTION,
      stockItems: currentDetail?.stockState ?? EMPTY_SECTION,
    } satisfies InventoryDashboardSections,
    aggregateLoading,
    detailLoading,
    loading: aggregateLoading || detailLoading,
    refreshing: Boolean(
      (currentAggregate && currentAggregate.revision !== requestRevision) ||
      (currentDetail && currentDetail.revision !== requestRevision),
    ),
    refetch: () => setReloadToken((token) => token + 1),
  };
}
