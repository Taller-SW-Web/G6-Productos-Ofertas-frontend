import { Group, Skeleton } from "@mantine/core";

export function TablePaginationSkeleton() {
  return (
    <Group
      justify="space-between"
      p="md"
      style={{ borderTop: "1px solid var(--po-border)" }}
      data-skeleton-region="table-pagination"
      aria-hidden="true"
    >
      <Skeleton height={16} width={130} />
      <Group gap={8}>
        {[0, 1, 2, 3].map((button) => <Skeleton key={button} height={32} width={32} />)}
      </Group>
    </Group>
  );
}
