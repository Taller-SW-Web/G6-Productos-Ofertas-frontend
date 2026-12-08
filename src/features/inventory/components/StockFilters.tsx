import { useEffect, useEffectEvent, useRef, useState } from "react";
import { useDebouncedValue } from "@mantine/hooks";
import { Button, Group, Select, TextInput } from "@mantine/core";
import { IconSearch, IconX } from "@tabler/icons-react";
import { FilterBar } from "../../../components/shared";
import { withPendingSelectOption } from "../services/filterUrlValidation";
import type { StockFiltersQuery } from "../services/inventoryTypes";
import type { InventoryLocationOption } from "../services/inventoryCatalogRepository";

interface StockFiltersProps {
  filters: StockFiltersQuery;
  locations?: InventoryLocationOption[];
  loading?: boolean;
  exactSku?: boolean;
  onChange: (next: StockFiltersQuery) => void;
  onReset: () => void;
}

export function StockFilters({
  filters,
  locations = [],
  loading = false,
  exactSku = false,
  onChange,
  onReset,
}: StockFiltersProps) {
  const externalSearch = filters.search ?? "";
  const [searchText, setSearchText] = useState(externalSearch);
  const [debouncedSearch] = useDebouncedValue(searchText, 250);
  const committedSearch = useRef(externalSearch);

  useEffect(() => {
    if (externalSearch === committedSearch.current) return;
    committedSearch.current = externalSearch;
    setSearchText(externalSearch);
  }, [externalSearch]);

  const commitSearch = useEffectEvent((value: string) => {
    onChange({ ...filters, search: value });
  });

  useEffect(() => {
    if (debouncedSearch !== searchText || debouncedSearch === committedSearch.current) {
      return;
    }
    committedSearch.current = debouncedSearch;
    commitSearch(debouncedSearch);
  }, [debouncedSearch, searchText]);

  const locationData = withPendingSelectOption(
    [
      { value: "all", label: "Todas las ubicaciones" },
      ...locations.map((loc) => ({
        value: loc.id,
        label: loc.name,
      })),
    ],
    filters.locationId,
  );

  return (
    <FilterBar>
      <TextInput
        placeholder={
          exactSku ? "Buscar por SKU exacto..." : "Buscar SKU o producto..."
        }
        leftSection={<IconSearch size={16} />}
        value={searchText}
        onChange={(e) => setSearchText(e.currentTarget.value)}
        style={{ flex: 1, minWidth: 240 }}
        aria-label={exactSku ? "Buscar por SKU exacto" : "Buscar SKU o producto"}
      />
      <Select
        placeholder="Ubicación"
        value={filters.locationId ?? "all"}
        data={locationData}
        disabled={loading}
        onChange={(val) =>
          onChange({ ...filters, locationId: val ?? "all" })
        }
        style={{ minWidth: 200 }}
        aria-label="Filtrar por ubicación"
      />
      <Select
        placeholder="Estado de stock"
        value={filters.status ?? "all"}
        data={[
          { value: "all", label: "Todos los estados" },
          { value: "DISPONIBLE", label: "Disponible" },
          { value: "STOCK_BAJO", label: "Stock bajo" },
          { value: "AGOTADO", label: "Agotado" },
        ]}
        onChange={(val) =>
          onChange({ ...filters, status: val ?? "all" })
        }
        style={{ minWidth: 160 }}
        aria-label="Filtrar por estado"
      />
      <Group gap="xs">
        <Button
          variant="subtle"
          color="gray"
          leftSection={<IconX size={16} />}
          onClick={() => {
            committedSearch.current = "";
            setSearchText("");
            onReset();
          }}
        >
          Limpiar
        </Button>
      </Group>
    </FilterBar>
  );
}
