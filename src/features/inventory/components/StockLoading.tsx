import { Group, Skeleton } from "@mantine/core";

export function StockPaginationSkeleton() {
  return (
    <Group justify="space-between" aria-hidden="true" data-skeleton-region="stock-pagination">
      <Skeleton height={20} width={126} />
      <Skeleton height={36} width={172} />
    </Group>
  );
}
