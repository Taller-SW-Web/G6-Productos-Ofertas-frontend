import type { ReactNode } from "react";
import {
  Box,
  Group,
  Paper,
  SimpleGrid,
  Skeleton,
  Stack,
  Table,
  Text,
} from "@mantine/core";
import { tokens } from "../../theme/tokens";

export type PageSkeletonVariant =
  | "shell"
  | "list"
  | "variant-list"
  | "product"
  | "variant"
  | "entity"
  | "brand"
  | "category"
  | "audit"
  | "schema"
  | "form"
  | "brand-form"
  | "category-form"
  | "characteristic-form"
  | "characteristic-association"
  | "characteristic-values"
  | "seo-form"
  | "price"
  | "price-target"
  | "price-edit"
  | "price-batch"
  | "thresholds"
  | "preparation"
  | "combo"
  | "combo-form"
  | "campaign"
  | "campaign-form"
  | "recommendation"
  | "recommendation-form"
  | "coupon"
  | "coupon-form"
  | "bulk-progress"
  | "bulk-result";

export interface PageSkeletonProps {
  variant: PageSkeletonVariant;
  label?: string;
  /** Set to false when the page renders its own heading and breadcrumbs. */
  withHeader?: boolean;
}

const grid = { base: 1, sm: 2, md: 3 };

export function TableSkeleton({
  columns,
  count,
  rows = 3,
  minWidth = 0,
}:
  | {
      columns: readonly { key: string; width?: number | string; align?: "left" | "right" }[];
      count?: never;
      rows?: number;
      minWidth?: number;
    }
  | {
      columns?: never;
      count: number;
      rows?: number;
      minWidth?: number;
    }) {
  const cells =
    columns ??
    Array.from({ length: count }, (_, i) => ({
      key: String(i),
      width: undefined,
      align: undefined,
    }));
  return (
    <Box
      style={{ overflow: "hidden" }}
      aria-hidden="true"
      data-skeleton-region="table"
    >
      <Table style={{ minWidth }}>
        <Table.Thead>
          <Table.Tr>
            {cells.map(({ key, width, align }) => (
              <Table.Th key={key} style={{ width, height: 40 }}>
                <Skeleton height={12} width="64%" ml={align === "right" ? "auto" : undefined} />
              </Table.Th>
            ))}
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {Array.from({ length: rows }, (_, row) => (
            <Table.Tr key={row}>
              {cells.map(({ key, align }) => (
                <Table.Td key={key} style={{ height: 48 }}>
                  <Skeleton height={14} width={align === "right" ? "52%" : "78%"} ml={align === "right" ? "auto" : undefined} />
                </Table.Td>
              ))}
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
    </Box>
  );
}

function Panel({ region, children }: { region: string; children: ReactNode }) {
  return (
    <Paper withBorder p="lg" data-skeleton-region={region}>
      <Stack gap="md">
        <Skeleton height={20} width="32%" />
        {children}
      </Stack>
    </Paper>
  );
}

function Facts({ count, fields = false }: { count: number; fields?: boolean }) {
  return (
    <SimpleGrid cols={grid} spacing="md">
      {Array.from({ length: count }, (_, i) => (
        <Stack key={i} gap={6}>
          <Skeleton height={12} width="45%" />
          <Skeleton height={fields ? 40 : 18} width={fields ? "100%" : "78%"} />
        </Stack>
      ))}
    </SimpleGrid>
  );
}

function FactRows({ count }: { count: number }) {
  return (
    <Stack gap="sm">
      {Array.from({ length: count }, (_, row) => (
        <Group key={row} gap="xs" wrap="nowrap">
          <Skeleton height={14} width={100} />
          <Skeleton height={14} width={row % 2 === 0 ? "32%" : "46%"} />
        </Group>
      ))}
    </Stack>
  );
}

function Filters() {
  return (
    <Group gap="sm" wrap="wrap" data-skeleton-region="filters">
      <Skeleton height={40} style={{ flex: "1 1 240px" }} />
      {[0, 1, 2].map((filter) => (
        <Skeleton key={filter} height={40} width={136} />
      ))}
    </Group>
  );
}

export function MetricsSkeleton({
  count,
  region = "metrics",
}: {
  count: number;
  region?: string;
}) {
  return (
    <SimpleGrid
      cols={grid}
      spacing="lg"
      data-skeleton-region={region}
      aria-hidden="true"
    >
      {Array.from({ length: count }, (_, i) => (
        <Paper withBorder p="md" key={i}>
          <Stack gap="xs" mih={100}>
            <Skeleton height={16} width="66%" />
            <Skeleton height={28} width="32%" />
            <Skeleton height={12} width="82%" />
          </Stack>
        </Paper>
      ))}
    </SimpleGrid>
  );
}

function CatalogDetail({ product }: { product: boolean }) {
  return (
    <Group align="flex-start" gap="xl" wrap="wrap">
      <Stack gap="xl" style={{ flex: "1 1 600px", minWidth: "min(320px, 100%)" }}>
        <Panel region="identity">
          <Skeleton height={16} width="88%" />
          <Facts count={6} />
        </Panel>
        <Panel region={product ? "sku-section" : "physical-profile"}>
          {product ? (
            <Stack gap="sm">
              <Skeleton height={14} width="64%" />
              <Skeleton height={104} />
            </Stack>
          ) : <Facts count={4} />}
        </Panel>
        <Panel region="technical-attributes">
          <Facts count={4} />
        </Panel>
      </Stack>
      <Stack gap="xl" style={{ flex: "0 1 320px", maxWidth: "100%", width: 320 }}>
        <Panel region="publication-image">
          <Skeleton height={product ? 224 : 156} />
        </Panel>
        <Panel region="preparation-status">
          <Facts count={2} />
        </Panel>
      </Stack>
    </Group>
  );
}

function Editor({ variant }: { variant: "form" | "thresholds" }) {
  return (
    <Stack gap="lg" maw={variant === "form" ? 880 : undefined}>
      <Panel
        region={variant === "thresholds" ? "global-threshold" : "form-fields"}
      >
        <Facts count={variant === "thresholds" ? 1 : 6} fields />
        {variant === "form" && <Skeleton height={78} />}
        <Group justify="flex-end">
          <Skeleton height={40} width={140} />
        </Group>
      </Panel>
      {variant === "thresholds" && (
        <Panel region="sku-overrides">
          <Facts count={2} fields />
          <TableSkeleton count={3} />
        </Panel>
      )}
    </Stack>
  );
}

function PageBody({ variant }: { variant: PageSkeletonVariant }) {
  switch (variant) {
    case "shell":
      return (
        <Stack gap="sm" py="xl">
          <Skeleton height={24} width="38%" />
          <Skeleton height={16} width="64%" />
        </Stack>
      );
    case "list":
      return (
        <Stack gap="lg">
          <Filters />
          <Panel region="listing">
            <TableSkeleton count={6} />
          </Panel>
        </Stack>
      );
    case "variant-list":
      return (
        <Stack gap="lg">
          <Panel region="parent-product">
            <Facts count={3} />
          </Panel>
          <Group gap="sm" data-skeleton-region="filters">
            <Skeleton height={16} width={48} />
            <Skeleton height={32} width={180} />
          </Group>
          <TableSkeleton count={6} />
        </Stack>
      );
    case "product":
    case "variant":
      return <CatalogDetail product={variant === "product"} />;
    case "entity":
      return (
        <Panel region="identity">
          <Facts count={6} />
        </Panel>
      );
    case "brand":
      return (
        <Panel region="identity">
          <Group>
            <Skeleton height={60} circle data-skeleton-region="brand-logo" />
            <Stack gap={6} w={160}>
              <Skeleton height={18} width="74%" />
              <Skeleton height={14} />
            </Stack>
          </Group>
          <FactRows count={5} />
        </Panel>
      );
    case "category":
      return (
        <Stack gap="xl">
          <Panel region="identity">
            <FactRows count={7} />
          </Panel>
          <Panel region="hierarchy">
            <TableSkeleton count={3} rows={2} />
          </Panel>
        </Stack>
      );
    case "audit":
      return (
        <Stack gap="xl">
          <Panel region="entry-metadata">
            <Facts count={6} />
          </Panel>
          <Panel region="price-delta">
            <Facts count={4} />
          </Panel>
        </Stack>
      );
    case "schema":
      return (
        <Stack gap="xl">
          <Panel region="type-info">
            <Facts count={3} />
          </Panel>
          <Panel region="characteristics">
            <TableSkeleton count={5} />
          </Panel>
        </Stack>
      );
    case "form":
    case "thresholds":
      return <Editor variant={variant} />;
    case "brand-form":
      return (
        <Panel region="brand-fields">
          <Skeleton height={40} />
          <Skeleton height={78} />
          <Skeleton height={40} />
          <Skeleton height={40} />
          <Group justify="flex-end">
            <Skeleton height={40} width={140} />
          </Group>
        </Panel>
      );
    case "category-form":
    case "characteristic-form":
    case "seo-form":
      return (
        <Stack gap="lg">
          <Panel region="form-fields">
            <Facts count={variant === "characteristic-form" ? 2 : 4} fields />
            {variant === "category-form" && <Skeleton height={78} />}
            <Group justify="flex-end">
              <Skeleton height={40} width={140} />
            </Group>
          </Panel>
          {variant === "seo-form" && (
            <Panel region="slug-history">
              <TableSkeleton count={3} />
            </Panel>
          )}
        </Stack>
      );
    case "characteristic-association":
      return (
        <Panel region="association-fields">
          <Skeleton height={40} />
          <Stack gap="sm">
            {[0, 1].map((option) => (
              <Group key={option} gap="xs">
                <Skeleton height={20} circle />
                <Skeleton height={14} width="42%" />
              </Group>
            ))}
          </Stack>
          <Group justify="flex-end">
            <Skeleton height={40} width={104} />
            <Skeleton height={40} width={104} />
          </Group>
        </Panel>
      );
    case "characteristic-values":
      return (
        <Stack gap="lg">
          <Panel region="new-value">
            <Group align="flex-end">
              <Skeleton height={40} style={{ flex: 1 }} />
              <Skeleton height={40} width={124} />
            </Group>
          </Panel>
          <Stack gap="sm" data-skeleton-region="value-list">
            <Skeleton height={40} width="50%" />
            <TableSkeleton count={4} />
          </Stack>
        </Stack>
      );
    case "price":
      return (
        <Stack gap="xl">
          <Panel region="current-price">
            <Facts count={4} />
          </Panel>
          <Panel region="price-breakdown">
            <TableSkeleton count={3} />
          </Panel>
        </Stack>
      );
    case "price-target":
      return (
        <Group align="flex-end">
          <Box style={{ flex: "0 1 640px" }}>
            <Facts count={3} fields />
          </Box>
          <Skeleton height={40} width={115} />
        </Group>
      );
    case "price-edit":
      return (
        <Stack gap="lg">
          <Panel region="price-summary">
            <MetricsSkeleton count={3} />
            <Skeleton height={14} width="60%" />
          </Panel>
          <Box maw={tokens.layout.form}>
            <Panel region="price-proposal">
              <Skeleton height={16} width="82%" />
              <SimpleGrid cols={2} spacing="lg">
                <Skeleton height={58} />
                <Skeleton height={58} />
              </SimpleGrid>
              <Stack gap="xs" data-skeleton-region="offer-actions">
                <Skeleton height={14} width={128} />
                <Group gap="md">
                  {[0, 1, 2].map((option) => (
                    <Group key={option} gap="xs">
                      <Skeleton height={18} circle />
                      <Skeleton height={14} width={86} />
                    </Group>
                  ))}
                </Group>
              </Stack>
              <Skeleton height={86} data-skeleton-region="change-reason" />
              <Group justify="flex-end">
                <Skeleton height={40} width={136} />
              </Group>
            </Panel>
          </Box>
        </Stack>
      );
    case "price-batch":
      return (
        <Stack gap="lg">
          <Panel region="batch-status">
            <Skeleton height={16} width="64%" />
          </Panel>
          <MetricsSkeleton count={3} region="batch-counters" />
          <TableSkeleton count={5} />
        </Stack>
      );
    case "preparation":
      return (
        <Stack gap="xl">
          <SimpleGrid cols={{ base: 1, md: 2 }} spacing="xl">
            {["pricing-preparation", "inventory-preparation"].map((region) => (
              <Paper key={region} withBorder radius="md" p="lg" data-skeleton-region={region}>
                <Stack gap="sm">
                  <Group justify="space-between" mb="xs">
                    <Skeleton height={20} width="46%" />
                    <Skeleton height={24} width={108} />
                  </Group>
                  <Skeleton height={14} width="62%" />
                  <Skeleton height={52} />
                </Stack>
              </Paper>
            ))}
          </SimpleGrid>
          <Panel region="activation-checklist">
            {[0, 1, 2].map((row) => (
              <Group gap="xs" key={row} wrap="nowrap">
                <Skeleton height={20} circle />
                <Skeleton height={14} width={row === 0 ? "54%" : "34%"} />
              </Group>
            ))}
          </Panel>
        </Stack>
      );
    case "combo":
      return (
        <Stack gap="xl">
          <Panel region="commercial-summary">
            <Facts count={6} />
          </Panel>
          <Panel region="reference-prices">
            <Facts count={4} />
          </Panel>
          <Panel region="components">
            <TableSkeleton count={6} minWidth={700} />
          </Panel>
        </Stack>
      );
    case "combo-form":
      return (
        <Stack gap="xl">
          <Panel region="commercial-summary">
            <Facts count={3} fields />
          </Panel>
          <Panel region="components">
            <Filters />
            <TableSkeleton count={6} minWidth={700} />
          </Panel>
          <Panel region="combo-price">
            <Facts count={3} fields />
          </Panel>
        </Stack>
      );
    case "campaign-form":
    case "recommendation-form":
    case "coupon-form":
      return (
        <Stack gap="xl">
          <Panel region="rule-fields">
            <Facts count={4} fields />
          </Panel>
          {variant === "campaign-form" && (
            <Panel region="eligibility-fields">
              <Filters />
              <Facts count={3} fields />
            </Panel>
          )}
          {variant === "recommendation-form" && (
            <Panel region="candidate-fields">
              <Filters />
              <TableSkeleton count={4} />
            </Panel>
          )}
          {variant === "coupon-form" && (
            <Panel region="limit-fields">
              <Facts count={6} fields />
            </Panel>
          )}
          <Group justify="flex-end">
            <Skeleton height={40} width={144} />
          </Group>
        </Stack>
      );
    case "campaign":
    case "recommendation":
    case "coupon":
      return (
        <Stack gap="xl">
          <Panel region="rule-details">
            {variant === "coupon" ? (
              <Facts count={6} />
            ) : (
              <FactRows count={variant === "campaign" ? 5 : 4} />
            )}
          </Panel>
          {variant === "campaign" && (
            <Panel region="eligible-products">
              <FactRows count={2} />
            </Panel>
          )}
          {variant === "recommendation" && (
            <Panel region="products-and-conditions">
              <TableSkeleton count={4} />
            </Panel>
          )}
          {variant === "coupon" && (
            <Panel region="validity-and-limits">
              <MetricsSkeleton count={3} />
              <Facts count={2} />
            </Panel>
          )}
          {variant === "campaign" && (
            <Panel region="combination-policy">
              <FactRows count={4} />
            </Panel>
          )}
        </Stack>
      );
    case "bulk-progress":
    case "bulk-result":
      return (
        <Stack gap="lg">
          <Panel region="batch-status">
            <Group justify="space-between">
              <Skeleton height={14} width="44%" />
              <Skeleton height={28} width={120} />
            </Group>
            <MetricsSkeleton count={3} region="batch-counters" />
            <Skeleton height={56} />
            <Stack gap="sm" data-skeleton-region="batch-domain-breakdown">
              <Skeleton height={16} width="32%" />
              <MetricsSkeleton count={3} />
            </Stack>
          </Panel>
          <Panel region="batch-rows">
            <TableSkeleton count={8} minWidth={1270} />
          </Panel>
        </Stack>
      );
  }
}

export function PageSkeleton({
  variant,
  label = "Cargando contenido…",
  withHeader = variant !== "shell",
}: PageSkeletonProps) {
  return (
    <Stack
      data-testid="page-skeleton"
      data-skeleton-variant={variant}
      gap="lg"
      role="status"
      aria-busy="true"
      aria-label={label}
    >
      {withHeader && (
        <Stack gap="sm" data-skeleton-region="header" aria-hidden="true">
          <Skeleton height={18} width={190} />
          <Group justify="space-between" wrap="wrap">
            <Stack gap="sm" style={{ flex: "1 1 420px" }}>
              <Skeleton height={36} width="58%" />
              <Skeleton height={16} width="76%" />
            </Stack>
            <Group gap="xs">
              {variant === "product" || variant === "variant" ? (
                [0, 1, 2].map((action) => (
                  <Skeleton key={action} height={40} width={82} />
                ))
              ) : (
                <Skeleton height={40} width={146} />
              )}
            </Group>
          </Group>
        </Stack>
      )}
      <Text size="xs" c="dimmed">
        {label}
      </Text>
      <Stack gap="xl" aria-hidden="true">
        <PageBody variant={variant} />
      </Stack>
    </Stack>
  );
}
