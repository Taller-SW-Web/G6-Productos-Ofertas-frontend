import { useContext } from "react";
import { Box, Button, Group, Paper, SimpleGrid, Skeleton, Stack, Text } from "@mantine/core";
import { IconPlus } from "@tabler/icons-react";
import { Link, useSearchParams } from "react-router-dom";
import { DataModeContext } from "../../../app/config/DataModeContext";
import { FilterBar, PageHeader, TableSkeleton } from "../../../components/shared";
import { TablePaginationSkeleton } from "../../../components/shared/TablePaginationSkeleton";
import { catalogPageSize, catalogProductRowHeight } from "../services/catalogListLayout";
import { readPositiveInteger } from "../services/catalogPresentation";

export function ProductsListHeader({ loading = false }: { loading?: boolean }) {
  return (
    <PageHeader
      title="Gestión de productos"
      description="Administra productos simples y productos con variantes. Consulta el estado de catálogo y las preparaciones antes de publicar."
      breadcrumbs={[
        { label: "Inicio", to: "/productos" },
        { label: "Catálogo", to: "/productos" },
        { label: "Productos" },
      ]}
      actions={loading ? <Skeleton height={36} width={147} /> : (
        <Button component={Link} to="/productos/nuevo" leftSection={<IconPlus size={16} />}>
          Crear producto
        </Button>
      )}
    />
  );
}

export function ProductsListLoading() {
  const mode = useContext(DataModeContext);
  const [params] = useSearchParams();
  const rows = readPositiveInteger(params.get("tamanio"), catalogPageSize, catalogPageSize);
  return (
    <Stack gap="xl" data-route-loading="product-list" aria-busy="true">
      <ProductsListHeader loading />
      <FilterBar>
        <SimpleGrid cols={{ base: 1, sm: 2, md: 5 }} spacing="sm" w="100%" aria-hidden="true">
          {["search", "category", "type", ...(mode === "api" ? [] : ["model"])].map((filter) => (
            <Stack key={filter} gap={4} style={{ gridColumn: filter === "search" ? "span 2" : undefined }}>
              <Skeleton height={18} width={72} />
              <Skeleton height={36} />
            </Stack>
          ))}
        </SimpleGrid>
        <Box mt="xs" w="100%" aria-hidden="true"><Skeleton height={30} width={220} /></Box>
        <Group w="100%" aria-hidden="true"><Skeleton height={16} width={175} /></Group>
      </FilterBar>
      <Paper style={{ overflow: "hidden" }} role="status" aria-label="Cargando listado de productos">
        <Stack gap="xs">
          <Text px="md" pt="xs" size="sm">Cargando…</Text>
          <TableSkeleton count={6} minWidth={980} rows={rows} rowHeight={catalogProductRowHeight} />
        </Stack>
        <TablePaginationSkeleton />
      </Paper>
    </Stack>
  );
}
