import { Group, Skeleton } from "@mantine/core";

// The product and location cells can span several lines.
export const stockLoadingTable = { rows: 10, rowHeight: 74 };

export function StockPaginationSkeleton() {
  return (
    <Group justify="space-between" aria-hidden="true" data-skeleton-region="stock-pagination">
      <Skeleton height={20} width={126} />
      <Skeleton height={36} width={172} />
    </Group>
  );
}
