import { Anchor, List, Stack, Text } from "@mantine/core";
import { FeedbackAlert } from "./FeedbackAlert";

export interface FormErrorSummaryProps {
  errors: Record<string, string>;
  fieldLabels?: Readonly<Record<string, string>>;
  title?: string;
  onSelectField?: (fieldKey: string) => void;
}

/**
 * Resumen accesible de errores de validación con salto directo al campo afectado (UX-P0-04).
 */
export function FormErrorSummary({
  errors,
  fieldLabels = {},
  title = "Revisa los campos marcados antes de continuar",
  onSelectField,
}: FormErrorSummaryProps) {
  const entries = Object.entries(errors).filter(([, msg]) => Boolean(msg));
  if (entries.length === 0) return null;

  return (
    <FeedbackAlert semantic="error" title={title}>
      <Stack gap="xs">
        <Text size="sm">
          Tus datos válidos se conservan. Corrige {entries.length}{" "}
          {entries.length === 1 ? "campo pendiente" : "campos pendientes"}:
        </Text>
        <List size="sm" spacing={4}>
          {entries.map(([key]) => {
            const label = fieldLabels[key] ?? key;
            return (
              <List.Item key={key}>
                {onSelectField ? (
                  <Anchor
                    component="button"
                    type="button"
                    size="sm"
                    fw={600}
                    onClick={() => onSelectField(key)}
                  >
                    {label}
                  </Anchor>
                ) : (
                  <Text component="span" size="sm" fw={600}>
                    {label}
                  </Text>
                )}
                {`: requiere revisión (ir al campo)`}
              </List.Item>
            );
          })}
        </List>
      </Stack>
    </FeedbackAlert>
  );
}
