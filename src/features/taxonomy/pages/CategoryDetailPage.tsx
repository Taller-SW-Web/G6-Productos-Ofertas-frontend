import { useEffect } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ActionIcon, Anchor, Button, Group, Stack, Text } from "@mantine/core";
import { IconEye, IconPencil, IconPower, IconRefresh } from "@tabler/icons-react";
import {
  EntityTable,
  FeedbackAlert,
  PageHeader,
  PageSkeleton,
  SectionCard,
  StatusBadge,
  useDismissibleValue,
  type TableColumn,
} from "../../../components/shared";
import { CampoDato } from "../components/CampoDato";
import { ListaBloqueos } from "../components/ListaBloqueos";
import { useCategoryDetail } from "../hooks/useCategoryDetail";
import { useReactivarCategoria } from "../hooks/useReactivarCategoria";
import { estadoSemantic } from "../services/estadoSemantic";
import type { CategoryDetail, CategoryNode } from "../types";

const columnasHijas: TableColumn<CategoryNode>[] = [
  {
    key: "nombre",
    header: "Nombre",
    render: (nodo) => (
      <Text size="sm" fw={nodo.nivel === 0 ? 600 : 400}>
        {nodo.nombre}
      </Text>
    ),
  },
  {
    key: "nivel",
    header: "Nivel",
    width: 80,
    align: "right",
    render: (nodo) => nodo.nivel,
  },
  {
    key: "estado",
    header: "Estado",
    width: 180,
    render: (nodo) => (
      <StatusBadge semantic={estadoSemantic[nodo.estado]}>
        {nodo.estado}
      </StatusBadge>
    ),
  },
  {
    key: "acciones",
    header: "Acciones",
    width: 80,
    align: "right",
    render: (nodo) => (
      <ActionIcon
        component={Link}
        to={`/categorias/${nodo.id}`}
        aria-label={`Ver detalle de ${nodo.nombre}`}
        title="Ver detalle"
      >
        <IconEye size={16} stroke={2} aria-hidden="true" />
      </ActionIcon>
    ),
  },
];

// MK-008-S05: detalle de categoría en `/categorias/:id`.
// MK-008-S05-R: reactivación de categoría (misma pantalla; ruta `/categorias/:id/reactivar`
// disponible para deep-link; el botón Reactivar aparece según el estado).
export function CategoryDetailPage() {
  const { id } = useParams<{ id: string }>();
  if (!id) {
    return (
      <FeedbackAlert semantic="error" title="Categoría no encontrada">
        La dirección no incluye una categoría para consultar.
      </FeedbackAlert>
    );
  }
  return <CategoryDetailLoader key={id} id={id} />;
}

function CategoryDetailLoader({ id }: { id: string }) {
  const navigate = useNavigate();
  const { state, reload, refreshing } = useCategoryDetail(id);
  const reactivacion = useReactivarCategoria();

  // La X solo oculta el aviso: el resultado confirmado y el estado vigente se
  // conservan. La secuencia permite volver a notificar otra reactivación.
  const aviso = useDismissibleValue(
    reactivacion.state.status === "reactivada"
      ? reactivacion.state.result
      : null,
    reactivacion.secuencia,
  );

  const estadoReactivacion = reactivacion.state.status;
  // Tras confirmar la reactivación se relee el detalle para mostrar el estado
  // vigente; nunca se repite la mutación.
  useEffect(() => {
    if (estadoReactivacion === "reactivada") reload();
  }, [estadoReactivacion, reload]);

  // Mientras la reactivación esté confirmada, no se vuelve a ofrecer el botón
  // Reactivar: la conciliación se hace leyendo el detalle.
  const reactivacionConfirmada = estadoReactivacion === "reactivada";

  const titulo =
    state.status === "success" ? state.detalle.nombre : "Detalle de categoría";

  return (
    <>
      <PageHeader
        title={titulo}
        description="Consulta los datos de la categoría y sus subcategorías."
        breadcrumbs={[
          { label: "Categorías", to: "/categorias" },
          ...(state.status === "success" &&
          state.detalle.padreId &&
          state.detalle.padreNombre
            ? [
                {
                  label: state.detalle.padreNombre,
                  to: `/categorias/${state.detalle.padreId}`,
                },
              ]
            : []),
          {
            label: state.status === "success" ? state.detalle.nombre : "Detalle",
          },
        ]}
      />
      <Stack gap="lg">
        {reactivacion.state.status === "reactivada" && refreshing && (
          <FeedbackAlert semantic="info" title="Reactivación confirmada">
            Se confirmó la reactivación. Actualizando el detalle para mostrar el
            estado vigente…
          </FeedbackAlert>
        )}
        {reactivacion.state.status === "reactivada" &&
          !refreshing &&
          state.status !== "success" && (
            <FeedbackAlert
              semantic="warning"
              title="Reactivación confirmada, lectura pendiente"
              actions={
                <Button variant="outline" onClick={reload}>
                  Reintentar lectura
                </Button>
              }
            >
              La categoría se reactivó, pero no se pudo leer el detalle
              actualizado. Reintenta la lectura; la reactivación no se repetirá.
            </FeedbackAlert>
          )}
        {reactivacion.state.status === "reactivada" &&
          !refreshing &&
          state.status === "success" &&
          state.detalle.estado !== "Activo" && (
            <FeedbackAlert
              semantic="warning"
              title="Reactivación confirmada, detalle desactualizado"
              actions={
                <Group gap="sm">
                  <Button variant="outline" onClick={reload}>
                    Actualizar estado
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => navigate("/categorias")}
                  >
                    Volver al árbol
                  </Button>
                </Group>
              }
            >
              {`La reactivación se confirmó, pero el detalle aún muestra «${state.detalle.estado}». Actualiza el estado para conciliar la lectura; la reactivación no se repetirá.`}
            </FeedbackAlert>
          )}
        {reactivacion.state.status === "reactivada" &&
          !refreshing &&
          state.status === "success" &&
          state.detalle.estado === "Activo" &&
          aviso.visible && (
            <FeedbackAlert
              semantic="success"
              title="Categoría reactivada"
              onDismiss={aviso.dismiss}
              actions={
                <Button
                  variant="outline"
                  onClick={() => navigate("/categorias")}
                >
                  Volver al árbol
                </Button>
              }
            >
              {reactivacion.state.result.mensaje}
            </FeedbackAlert>
          )}

        {reactivacion.state.status === "bloqueada" && (
          <FeedbackAlert
            semantic="error"
            title="Reactivación bloqueada"
            actions={
              <Group gap="sm">
                <Button variant="outline" onClick={reactivacion.reiniciar}>
                  Entendido
                </Button>
                <Button
                  variant="outline"
                  onClick={() => navigate("/categorias")}
                >
                  Volver al árbol
                </Button>
              </Group>
            }
          >
            <Stack gap="sm">
              <Text size="sm">{reactivacion.state.result.mensaje}</Text>
              <ListaBloqueos bloqueos={reactivacion.state.result.bloqueos} />
            </Stack>
          </FeedbackAlert>
        )}

        {reactivacion.state.status === "error" && (
          <FeedbackAlert
            semantic="error"
            title="No se pudo reactivar la categoría"
            actions={
              <Button variant="outline" onClick={reactivacion.reiniciar}>
                Entendido
              </Button>
            }
          >
            {reactivacion.state.message}
          </FeedbackAlert>
        )}

        {state.status === "loading" && (
          <PageSkeleton variant="category" withHeader={false} label="Cargando categoría…" />
        )}
        {state.status === "error" && (
          <FeedbackAlert semantic="error" title="No se pudo cargar la categoría">
            {state.message}
          </FeedbackAlert>
        )}
        {state.status === "not-found" && (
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
        )}
        {state.status === "success" && (
          <CategoryDetailContent
            detalle={state.detalle}
            reactivando={estadoReactivacion === "enviando"}
            puedeReactivar={!reactivacionConfirmada}
            onReactivar={() => reactivacion.reactivar(state.detalle.id)}
          />
        )}
      </Stack>
    </>
  );
}

function CategoryDetailContent({
  detalle,
  onReactivar,
  reactivando,
  puedeReactivar,
}: {
  detalle: CategoryDetail;
  onReactivar: () => void;
  reactivando: boolean;
  puedeReactivar: boolean;
}) {
  const navigate = useNavigate();

  const esActivo = detalle.estado === "Activo";

  return (
    <>
      <SectionCard
        title="Información general"
        description="Datos de la categoría en la taxonomía."
        actions={
          <Group gap="sm">
            <Button
              leftSection={<IconPencil size={16} stroke={2} aria-hidden="true" />}
              onClick={() => navigate(`/categorias/${detalle.id}/editar`)}
            >
              Editar
            </Button>
            {esActivo ? (
              <Button
                variant="outline"
                leftSection={<IconPower size={16} stroke={2} aria-hidden="true" />}
                onClick={() => navigate(`/categorias/${detalle.id}/desactivar`)}
              >
                Desactivar
              </Button>
            ) : puedeReactivar ? (
              <Button
                variant="outline"
                leftSection={<IconRefresh size={16} stroke={2} aria-hidden="true" />}
                loading={reactivando}
                onClick={onReactivar}
              >
                Reactivar
              </Button>
            ) : null}
          </Group>
        }
      >
        <Stack gap="sm">
          <CampoDato etiqueta="Nombre">{detalle.nombre}</CampoDato>
          <CampoDato etiqueta="Slug">{detalle.slug ?? "No publicado"}</CampoDato>
          <CampoDato etiqueta="Nivel">{detalle.nivel ?? "No disponible"}</CampoDato>
          <CampoDato etiqueta="Orden">{detalle.orden ?? "No publicado"}</CampoDato>
          <CampoDato etiqueta="Estado">
            <StatusBadge semantic={estadoSemantic[detalle.estado]}>
              {detalle.estado}
            </StatusBadge>
          </CampoDato>
          <CampoDato etiqueta="Categoría padre">
            {detalle.padreId && detalle.padreNombre ? (
              <Anchor
                component={Link}
                to={`/categorias/${detalle.padreId}`}
                size="sm"
              >
                {detalle.padreNombre}
              </Anchor>
            ) : (
              <Text size="sm" c="dimmed">
                Categoría raíz
              </Text>
            )}
          </CampoDato>
          <CampoDato etiqueta="Descripción">
            {detalle.descripcion ? (
              detalle.descripcion
            ) : (
              <Text size="sm" c="dimmed">
                Sin descripción
              </Text>
            )}
          </CampoDato>
        </Stack>
      </SectionCard>

      <SectionCard
        title="Subcategorías"
        description="Categorías hijas directas de esta categoría."
      >
        <EntityTable
          caption="Subcategorías"
          columns={columnasHijas}
          rows={detalle.hijas}
          rowKey={(nodo) => nodo.id}
          state={{ status: "success" }}
          minWidth={520}
          empty={{
            title: "Sin subcategorías",
            description: "Esta categoría no tiene subcategorías registradas.",
          }}
        />
      </SectionCard>
    </>
  );
}
