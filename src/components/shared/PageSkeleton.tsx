import { Group, Paper, SimpleGrid, Skeleton, Stack, Text } from "@mantine/core";

export type PageSkeletonVariant =
  | "shell"
  | "list"
  | "detail"
  | "form"
  | "preparation";

export interface PageSkeletonProps {
  variant?: PageSkeletonVariant;
  label?: string;
}

/**
 * Esqueleto contextual por tipo de vista para evitar saltos de layout y spinners globales (UX-P0-02).
 */
export function PageSkeleton({
  variant = "detail",
  label = "Cargando contenido…",
}: PageSkeletonProps) {
  return (
    <Stack
      data-testid="page-skeleton"
      gap="xl"
      role="status"
      aria-busy="true"
      aria-live="polite"
      aria-label={label}
    >
      {/* Cabecera contextual (breadcrumbs + título + acción) */}
      <Stack gap="xs">
        <Skeleton height={14} width={220} radius="xs" />
        <Group justify="space-between" align="center" wrap="wrap">
          <Stack gap={6} style={{ flex: 1, minWidth: 240 }}>
            <Skeleton height={28} width="45%" radius="xs" />
            <Skeleton height={16} width="70%" radius="xs" />
          </Stack>
          <Skeleton height={36} width={150} radius="sm" />
        </Group>
      </Stack>

      <Text size="xs" c="dimmed">
        {label}
      </Text>

      {variant === "list" && (
        <Stack gap="md">
          <Paper p="md" withBorder>
            <Group gap="md" wrap="wrap">
              <Skeleton height={36} style={{ flex: 1, minWidth: 200 }} radius="sm" />
              <Skeleton height={36} width={160} radius="sm" />
              <Skeleton height={36} width={160} radius="sm" />
            </Group>
          </Paper>
          <Paper p="md" withBorder>
            <Stack gap="sm">
              <Skeleton height={20} width="35%" radius="xs" />
              <Skeleton height={32} radius="xs" />
              <Skeleton height={32} radius="xs" />
              <Skeleton height={32} radius="xs" />
              <Skeleton height={32} radius="xs" />
            </Stack>
          </Paper>
        </Stack>
      )}

      {variant === "form" && (
        <Stack gap="lg" maw={880}>
          <Paper p="lg" withBorder>
            <Stack gap="md">
              <Skeleton height={22} width="35%" radius="xs" />
              <Skeleton height={38} radius="sm" />
              <Skeleton height={80} radius="sm" />
              <SimpleGrid cols={{ base: 1, sm: 3 }} spacing="md">
                <Skeleton height={38} radius="sm" />
                <Skeleton height={38} radius="sm" />
                <Skeleton height={38} radius="sm" />
              </SimpleGrid>
            </Stack>
          </Paper>
          <Paper p="lg" withBorder>
            <Stack gap="md">
              <Skeleton height={22} width="30%" radius="xs" />
              <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="md">
                <Skeleton height={38} radius="sm" />
                <Skeleton height={38} radius="sm" />
              </SimpleGrid>
            </Stack>
          </Paper>
        </Stack>
      )}

      {(variant === "detail" || variant === "shell") && (
        <SimpleGrid cols={{ base: 1, md: 2 }} spacing="lg">
          <Paper p="lg" withBorder>
            <Stack gap="md">
              <Skeleton height={22} width="45%" radius="xs" />
              <Skeleton height={18} width="80%" radius="xs" />
              <Skeleton height={18} width="65%" radius="xs" />
              <Skeleton height={120} radius="sm" />
            </Stack>
          </Paper>
          <Paper p="lg" withBorder>
            <Stack gap="md">
              <Skeleton height={22} width="50%" radius="xs" />
              <Skeleton height={44} radius="sm" />
              <Skeleton height={44} radius="sm" />
              <Skeleton height={44} radius="sm" />
            </Stack>
          </Paper>
        </SimpleGrid>
      )}

      {variant === "preparation" && (
        <Stack gap="lg">
          <SimpleGrid cols={{ base: 1, md: 2 }} spacing="lg">
            <Paper p="lg" withBorder>
              <Stack gap="sm">
                <Skeleton height={22} width="40%" radius="xs" />
                <Skeleton height={28} width={120} radius="sm" />
                <Skeleton height={52} radius="sm" />
              </Stack>
            </Paper>
            <Paper p="lg" withBorder>
              <Stack gap="sm">
                <Skeleton height={22} width="40%" radius="xs" />
                <Skeleton height={28} width={120} radius="sm" />
                <Skeleton height={52} radius="sm" />
              </Stack>
            </Paper>
          </SimpleGrid>
          <Paper p="lg" withBorder>
            <Skeleton height={84} radius="sm" />
          </Paper>
        </Stack>
      )}
    </Stack>
  );
}
