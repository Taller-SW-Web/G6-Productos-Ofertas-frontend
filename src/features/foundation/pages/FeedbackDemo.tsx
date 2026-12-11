import { useState } from "react";
import { Button, Group, SimpleGrid, Stack, Text, TextInput } from "@mantine/core";
import {
  ConfirmDialog,
  EmptyState,
  FeedbackAlert,
  PageHeader,
  SectionCard,
  StatusBadge,
  useDismissibleValue,
} from "../../../components/shared";
import type { Semantic } from "../../../theme/tokens";

const badges: { semantic: Semantic; label: string }[] = [
  { semantic: "neutral", label: "Sin verificar" },
  { semantic: "info", label: "Solicitud recibida" },
  { semantic: "success", label: "Confirmado" },
  { semantic: "warning", label: "Con observaciones" },
  { semantic: "error", label: "No disponible" },
  { semantic: "promotion", label: "Promoción de ejemplo" },
];
export function FeedbackDemo() {
  const [dialog, setDialog] = useState(false);
  const [loading, setLoading] = useState(false);
  const [operation, setOperation] = useState<{ id: number; message: string } | null>(null);
  const [exampleName, setExampleName] = useState("");
  const [exampleError, setExampleError] = useState<string | null>(null);
  const successNotice = useDismissibleValue(operation?.id ?? null);
  return (
    <>
      <PageHeader
        title="Mensajes y estados"
        description="Feedback persistente y semántico, con explicación textual y foco independiente."
        breadcrumbs={[
          { label: "Componentes" },
          { label: "Mensajes y estados" },
        ]}
      />
      <Stack gap="lg">
        <SectionCard
          title="Estados semánticos"
          description="El componente recibe una intención visual; cada feature decide el significado con sus fuentes."
        >
          <Group gap="sm">
            {badges.map(({ semantic, label }) => (
              <StatusBadge key={semantic} semantic={semantic}>
                {label}
              </StatusBadge>
            ))}
          </Group>
        </SectionCard>
        <SimpleGrid cols={2} spacing="lg">
          <FeedbackAlert semantic="success" title="Resultado confirmado">
            Ejemplo de resultado confirmado. El texto explica el alcance de la
            confirmación.
          </FeedbackAlert>
          <FeedbackAlert semantic="warning" title="Resultado con observaciones">
            Ejemplo parcial: conserva lo confirmado y explica qué queda
            pendiente.
          </FeedbackAlert>
          <FeedbackAlert semantic="info" title="Solicitud recibida">
            Ejemplo de admisión. No equivale a una operación terminada.
          </FeedbackAlert>
          <FeedbackAlert semantic="error" title="Consulta no disponible">
            Ejemplo de error. No sustituye el dato desconocido por cero ni por
            «Agotado».
          </FeedbackAlert>
        </SimpleGrid>
        <SectionCard
          title="Mensajes descartables (UX-P1-09)"
          description="Solo las confirmaciones temporales muestran la X. El resultado de la operación y los avisos no verificables permanecen visibles."
        >
          <Group gap="sm">
            <Button
              onClick={() =>
                setOperation({
                  id: (operation?.id ?? 0) + 1,
                  message: `Operación de ejemplo confirmada (${(operation?.id ?? 0) + 1}).`,
                })
              }
            >
              Simular operación confirmada
            </Button>
          </Group>
          <Stack gap="md" mt="md">
            {operation && successNotice.visible && (
              <FeedbackAlert
                semantic="success"
                title="Operación confirmada"
                onDismiss={successNotice.dismiss}
              >
                {operation.message} El resultado confirmado se conserva aunque
                cierres este aviso.
              </FeedbackAlert>
            )}
            <FeedbackAlert
              semantic="warning"
              title="Información parcial no verificable"
            >
              Este aviso no es descartable: la pantalla no puede verificar el
              dato y debe explicarlo mientras exista esa condición.
            </FeedbackAlert>
          </Stack>
        </SectionCard>
        <SectionCard
          title="Validación que no se descarta"
          description="El error de un campo desaparece cuando el dato es válido, no mediante un botón de cierre."
        >
          <Stack gap="sm" maw={420}>
            <TextInput
              label="Nombre del ejemplo"
              required
              value={exampleName}
              error={exampleError ?? undefined}
              onChange={(event) => {
                setExampleName(event.currentTarget.value);
                setExampleError(null);
              }}
            />
            <Button
              variant="outline"
              onClick={() =>
                setExampleError(
                  exampleName.trim()
                    ? null
                    : "Ingresa un nombre para continuar.",
                )
              }
            >
              Validar ejemplo
            </Button>
          </Stack>
        </SectionCard>
        <SectionCard title="Acciones y carga localizada">
          <Group gap="sm">
            <Button onClick={() => setDialog(true)}>Abrir confirmación</Button>
            <Button
              variant="outline"
              onClick={() => setLoading((value) => !value)}
            >
              {loading
                ? "Finalizar carga de ejemplo"
                : "Mostrar carga de ejemplo"}
            </Button>
            <Button variant="subtle" disabled>
              Acción deshabilitada
            </Button>
          </Group>
          <Text size="sm" c="dimmed">
            La acción deshabilitada no está disponible en esta demostración.
          </Text>
          {loading && (
            <>
              <Button loading disabled>
                Consultando ejemplo
              </Button>
              <Text size="sm" role="status">
                Consulta de ejemplo en curso. Usa «Finalizar carga de ejemplo»
                para terminar la revisión.
              </Text>
            </>
          )}
        </SectionCard>
        <SectionCard title="Región sin resultados">
          <EmptyState
            title="Sin coincidencias"
            description="No hay resultados para la búsqueda actual. Una feature puede proporcionar aquí una acción para limpiar sus filtros."
          />
        </SectionCard>
      </Stack>
      <ConfirmDialog
        opened={dialog}
        title="Descartar ejemplo"
        confirmLabel="Descartar ejemplo"
        destructive
        onCancel={() => setDialog(false)}
        onConfirm={() => setDialog(false)}
      >
        <Text size="sm">
          Esta confirmación muestra la variante destructiva. Solo cierra este
          ejemplo; no elimina registros.
        </Text>
      </ConfirmDialog>
    </>
  );
}
