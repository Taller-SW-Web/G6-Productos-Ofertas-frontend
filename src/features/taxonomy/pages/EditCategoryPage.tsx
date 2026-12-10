import { useMemo, useState, type FormEvent } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  Button,
  Group,
  NumberInput,
  Select,
  Stack,
  Text,
  Textarea,
  TextInput,
} from "@mantine/core";
import {
  FeedbackAlert,
  PageHeader,
  PageSkeleton,
  SectionCard,
  useDismissibleValue,
} from "../../../components/shared";
import { useCategoryDetail } from "../hooks/useCategoryDetail";
import { useCategoryTree } from "../hooks/useCategoryTree";
import { useUpdateCategory } from "../hooks/useUpdateCategory";
import { buildCategoryParentOptions } from "../services/categoryParentOptions";
import type { CategoryDetail } from "../types";

// MK-008-S03: editar categoría en `/categorias/:id/editar`.
export function EditCategoryPage() {
  const { id } = useParams<{ id: string }>();
  if (!id) {
    return (
      <FeedbackAlert semantic="error" title="Categoría no encontrada">
        La dirección no incluye una categoría para editar.
      </FeedbackAlert>
    );
  }
  return <EditCategoryLoader key={id} id={id} />;
}

function EditCategoryLoader({ id }: { id: string }) {
  const navigate = useNavigate();
  const { state } = useCategoryDetail(id);

  const contenido =
    state.status === "loading" ? (
      <PageSkeleton variant="category-form" withHeader={false} label="Cargando categoría…" />
    ) : state.status === "error" ? (
      <FeedbackAlert semantic="error" title="No se pudo cargar la categoría">
        {state.message}
      </FeedbackAlert>
    ) : state.status === "not-found" ? (
      <FeedbackAlert
        semantic="warning"
        title="Categoría no encontrada"
        actions={
          <Button variant="outline" onClick={() => navigate("/categorias")}>
            Volver al árbol de categorías
          </Button>
        }
      >
        La categoría solicitada no existe o ya no está disponible.
      </FeedbackAlert>
    ) : (
      <EditCategoryForm detalle={state.detalle} />
    );

  return (
    <>
      <PageHeader
        title="Editar categoría"
        description="Actualiza los datos de la categoría seleccionada."
        breadcrumbs={[
          { label: "Categorías", to: "/categorias" },
          { label: "Editar" },
        ]}
      />
      <Stack gap="lg">{contenido}</Stack>
    </>
  );
}

function parseNonNegativeOrder(raw: number | string | null): number | null {
  if (raw === null) return null;
  if (typeof raw === "number") {
    return Number.isSafeInteger(raw) && raw >= 0 ? raw : null;
  }
  const trimmed = raw.trim();
  if (!trimmed || !/^\d+$/.test(trimmed)) return null;
  const parsed = Number(trimmed);
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : null;
}

function EditCategoryForm({ detalle }: { detalle: CategoryDetail }) {
  const navigate = useNavigate();

  const { state: treeState } = useCategoryTree();
  const {
    phase,
    error,
    resultado,
    secuencia,
    isUnknownIntent,
    actualizar,
    reconciliar,
    reconciliarUltimo,
    cerrarResultado,
  } = useUpdateCategory();

  // La X solo oculta la confirmación; el resultado y el bloqueo se conservan.
  const confirmacion = useDismissibleValue(resultado, secuencia);

  const [nombre, setNombre] = useState(detalle.nombre);
  const [padreId, setPadreId] = useState<string | null>(detalle.padreId ?? null);
  const [descripcion, setDescripcion] = useState(detalle.descripcion ?? "");
  const [orden, setOrden] = useState<number | string>(detalle.orden ?? "");
  const [ordenDirty, setOrdenDirty] = useState(false);
  const [nombreError, setNombreError] = useState<string | null>(null);
  const [reconciliando, setReconciliando] = useState(false);

  const parsedOrden = parseNonNegativeOrder(orden);
  const ordenError =
    ordenDirty && parsedOrden === null
      ? "El orden debe ser un número entero mayor o igual a 0."
      : null;

  const padres = useMemo(() => {
    if (treeState.status !== "success") return [];
    return buildCategoryParentOptions(treeState.nodos, detalle.id);
  }, [treeState, detalle.id]);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const limpio = nombre.trim();
    if (!limpio) {
      setNombreError("Ingresa el nombre de la categoría.");
      return;
    }
    setNombreError(null);
    setOrdenDirty(true);
    if (parsedOrden === null) return;
    actualizar({
      id: detalle.id,
      nombre: limpio,
      // Slugs are edited independently in the SEO workflow.
      slug: detalle.slug ?? "",
      padreId: padreId ?? undefined,
      descripcion: descripcion.trim() || undefined,
      orden: parsedOrden,
    });
  };

  const requiereLectura = Boolean(resultado?.actualizadaSinLectura);

  const mensajeResultado = resultado
    ? `Se actualizaron los datos de «${resultado.nombre}». El slug se administra por separado en SEO.`
    : null;

  // Inicia otra edición de forma explícita. La X del aviso nunca llega aquí.
  const editarDeNuevo = () => {
    if (resultado) {
      setNombre(resultado.nombre);
      setPadreId(resultado.padreId ?? null);
      setDescripcion(resultado.descripcion ?? "");
      setOrden(resultado.orden ?? "");
    }
    setOrdenDirty(false);
    setNombreError(null);
    cerrarResultado();
  };

  const accionesResultado = resultado ? (
    <Group gap="sm">
      <Button onClick={() => navigate(`/categorias/${resultado.id}`)}>
        Ver categoría
      </Button>
      <Button variant="outline" onClick={() => navigate("/categorias")}>
        Volver al árbol
      </Button>
      <Button variant="subtle" onClick={() => editarDeNuevo()}>
        Editar de nuevo
      </Button>
    </Group>
  ) : null;

  const handleReconciliarLectura = async () => {
    setReconciliando(true);
    try {
      await reconciliarUltimo();
    } finally {
      setReconciliando(false);
    }
  };

  return (
    <>
      {resultado ? (
        requiereLectura ? (
          <FeedbackAlert
            semantic="warning"
            title="Cambios confirmados, lectura pendiente"
            actions={
              <Button
                loading={reconciliando}
                onClick={() => void handleReconciliarLectura()}
              >
                Reconciliar lectura
              </Button>
            }
          >
            <Stack gap="sm">
              <Text size="sm">
                {`Se confirmó el cambio de «${resultado.nombre}», pero no se pudo actualizar la lectura. El formulario permanece bloqueado para no reenviar una operación ya confirmada; reconcilia el detalle antes de otra modificación. El slug se administra por separado en SEO.`}
              </Text>
              {error && <Text size="sm">{error}</Text>}
            </Stack>
          </FeedbackAlert>
        ) : confirmacion.visible ? (
          <FeedbackAlert
            semantic="success"
            title="Categoría actualizada"
            onDismiss={confirmacion.dismiss}
            actions={accionesResultado}
          >
            {mensajeResultado}
          </FeedbackAlert>
        ) : (
          <SectionCard
            title="Comprobante de edición"
            actions={accionesResultado}
          >
            <Text size="sm">{mensajeResultado}</Text>
          </SectionCard>
        )
      ) : (
        <>
          <SectionCard
            title="Datos de la categoría"
            description="Actualiza nombre, categoría padre, descripción y orden. El slug se administra por separado en SEO."
          >
            {error && <FeedbackAlert semantic={isUnknownIntent({ id: detalle.id, nombre: nombre.trim(), slug: detalle.slug ?? "", padreId: padreId ?? undefined, descripcion: descripcion.trim() || undefined, orden: parsedOrden ?? detalle.orden ?? 0 }) ? "warning" : "error"} title={isUnknownIntent({ id: detalle.id, nombre: nombre.trim(), slug: detalle.slug ?? "", padreId: padreId ?? undefined, descripcion: descripcion.trim() || undefined, orden: parsedOrden ?? detalle.orden ?? 0 }) ? "Resultado incierto" : "No se pudo guardar"} actions={parsedOrden !== null && isUnknownIntent({ id: detalle.id, nombre: nombre.trim(), slug: detalle.slug ?? "", padreId: padreId ?? undefined, descripcion: descripcion.trim() || undefined, orden: parsedOrden }) ? <Button variant="outline" onClick={() => void reconciliar({ id: detalle.id, nombre: nombre.trim(), slug: detalle.slug ?? "", padreId: padreId ?? undefined, descripcion: descripcion.trim() || undefined, orden: parsedOrden })}>Consultar categoría</Button> : undefined}>{error}</FeedbackAlert>}
            <form onSubmit={handleSubmit} noValidate>
              <Stack gap="md">
                <TextInput
                  label="Nombre"
                  withAsterisk
                  value={nombre}
                  error={nombreError}
                  onChange={(event) => setNombre(event.currentTarget.value)}
                />
                <Select
                  label="Categoría padre (opcional)"
                  placeholder="Categoría raíz"
                  description="Indica la jerarquía (Nivel 0 raíz y Nivel 1 disponibles; Nivel 2 alcanza la profundidad máxima. En Taxonomía actual se admite hasta Nivel 1 hijo sobre Nivel 0)."
                  data={padres}
                  value={padreId}
                  clearable
                  searchable
                  nothingFoundMessage="Sin categorías disponibles"
                  onChange={(value) => setPadreId(value)}
                />
                <NumberInput
                  label="Orden"
                  min={0}
                  allowDecimal={false}
                  clampBehavior="none"
                  value={orden}
                  error={ordenError}
                  onChange={(value) => {
                    setOrdenDirty(true);
                    setOrden(value);
                  }}
                />
                <Textarea
                  label="Descripción (opcional)"
                  value={descripcion}
                  autosize
                  minRows={3}
                  onChange={(event) => setDescripcion(event.currentTarget.value)}
                />
                <Group justify="flex-end" gap="sm">
                  <Button
                    variant="outline"
                    onClick={() => navigate(`/categorias/${detalle.id}`)}
                  >
                    Cancelar
                  </Button>
                  <Button
                    type="submit"
                    loading={phase === "guardando"}
                    disabled={
                      Boolean(ordenError) ||
                      (parsedOrden !== null &&
                        isUnknownIntent({
                          id: detalle.id,
                          nombre: nombre.trim(),
                          slug: detalle.slug ?? "",
                          padreId: padreId ?? undefined,
                          descripcion: descripcion.trim() || undefined,
                          orden: parsedOrden,
                        }))
                    }
                  >
                    Guardar cambios
                  </Button>
                </Group>
              </Stack>
            </form>
          </SectionCard>
        </>
      )}

    </>
  );
}
