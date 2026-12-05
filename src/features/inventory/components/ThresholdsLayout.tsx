import type { ReactNode } from "react";
import { Grid, Group, Skeleton, Stack, VisuallyHidden } from "@mantine/core";
import { SectionCard } from "../../../components/shared/SectionCard";

interface ThresholdsLayoutProps {
  global: ReactNode;
  sku: ReactNode;
  exceptions: ReactNode;
}

export function ThresholdsLayout({ global, sku, exceptions }: ThresholdsLayoutProps) {
  return (
    <Stack gap="lg">
      <Grid gap="lg">
        <Grid.Col span={{ base: 12, md: 6 }}>
          <SectionCard
            title="Umbral global por defecto"
            description="Aplica como valor base a todos los SKUs que no tengan un override específico."
          >
            {global}
          </SectionCard>
        </Grid.Col>
        <Grid.Col span={{ base: 12, md: 6 }}>
          <SectionCard
            title="Configurar excepción por SKU"
            description="Sobrescribe el umbral global para un SKU específico (prioridad alta)."
          >
            {sku}
          </SectionCard>
        </Grid.Col>
      </Grid>
      <SectionCard
        title="Excepciones activas por SKU"
        description="Listado de SKUs con umbral diferenciado sobre el global vigente."
      >
        {exceptions}
      </SectionCard>
    </Stack>
  );
}

function ThresholdFieldLoading({ description = false }: { description?: boolean }) {
  return (
    <Stack gap={6}>
      <Skeleton height={20} width="45%" />
      {description && <Skeleton height={16} width="75%" />}
      <Skeleton height={42} />
    </Stack>
  );
}

export function ThresholdsLoading() {
  return (
    <div
      aria-busy="true"
      data-skeleton-variant="thresholds"
    >
      <VisuallyHidden role="status">Cargando configuración de umbrales</VisuallyHidden>
      <ThresholdsLayout
        global={(
          <Stack gap="md" aria-hidden="true">
            <ThresholdFieldLoading description />
            <Group justify="flex-end"><Skeleton width={190} height={40} /></Group>
          </Stack>
        )}
        sku={(
          <Stack gap="md" aria-hidden="true">
            <ThresholdFieldLoading />
            <ThresholdFieldLoading description />
            <Group justify="flex-end"><Skeleton width={142} height={40} /></Group>
          </Stack>
        )}
        exceptions={<Skeleton height={20} width="60%" aria-hidden="true" />}
      />
    </div>
  );
}
