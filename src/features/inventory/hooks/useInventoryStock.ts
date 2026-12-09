import { useEffect, useState } from "react";
import { getInventoryRepository } from "../services/inventoryProvider";
import { stockPageSize } from "../services/stockPagination";
import { useInventoryChangeSignal } from "./useInventoryChangeSignal";
import type {
  StockFiltersQuery,
  StockPage,
} from "../services/inventoryTypes";

export function useInventoryStock(filters: StockFiltersQuery, page?: number, enabled = true) {
  const revision = useInventoryChangeSignal();
  const { search, category, brand, locationId, status } = filters;
  // Token de recarga explícito: permite reintentar una consulta fallida sin
  // depender de que cambien los filtros (si ya estaban vacíos, no habría refetch).
  const [reloadToken, setReloadToken] = useState(0);
  const queryKey = JSON.stringify([
    search,
    category,
    brand,
    locationId,
    status,
    revision,
    reloadToken,
  ]);
  const requestKey = JSON.stringify([queryKey, page]);

  const [response, setResponse] = useState<{
    queryKey: string;
    requestKey: string;
    result: StockPage;
    error: string | null;
  }>();

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();

    const repository = getInventoryRepository();
    const query = { search, category, brand, locationId, status };
    const load = page !== undefined && repository.getStockPage
      ? repository.getStockPage(query, page, stockPageSize, controller.signal)
      : repository.getStockItems(query, controller.signal).then(items => ({ items, total: items.length, pages: items.length ? 1 : 0 }));
    load
      .then((data) => {
        if (!controller.signal.aborted) {
          setResponse({ queryKey, requestKey, result: data, error: null });
        }
      })
      .catch((err: Error) => {
        if (!controller.signal.aborted) {
          setResponse({
            queryKey,
            requestKey,
            result: { items: [], total: 0, pages: 0 },
            error: err.message || "Error al cargar el inventario.",
          });
        }
      });

    return () => {
      controller.abort();
    };
  }, [enabled, search, category, brand, locationId, status, page, queryKey, requestKey]);

  const isCurrent = enabled && response?.requestKey === requestKey;
  const loading = !isCurrent;
  const result = isCurrent ? response.result : { items: [], total: 0, pages: 0 };
  const error = isCurrent ? response.error : null;
  const knownPageTotal = response?.queryKey === queryKey && !response.error
    ? response.result.total
    : undefined;
  const firstPageIndex = page === undefined ? 0 : (page - 1) * stockPageSize;
  const remainingKnownItems = (knownPageTotal ?? 0) - firstPageIndex;
  const expectedPageRows = remainingKnownItems > 0
    ? Math.min(stockPageSize, remainingKnownItems)
    : stockPageSize;

  return {
    ...result,
    loading,
    error,
    expectedPageRows,
    refetch: () => setReloadToken((token) => token + 1),
  };
}
