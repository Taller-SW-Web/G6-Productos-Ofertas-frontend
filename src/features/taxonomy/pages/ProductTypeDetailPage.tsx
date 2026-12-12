import { useAuthSession } from "../../../app/config/useAuthSession";
import { canAdminister } from "../../auth/authorization";
import { useContext } from "react";
import { DataModeContext } from "../../../app/config/DataModeContext";
import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Button, Group, Stack, Switch, Text } from "@mantine/core";
import { IconPlus, IconPower, IconRefresh } from "@tabler/icons-react";
import {
  ConfirmDialog,
  EntityTable,
  FeedbackAlert,
  PageHeader,
  PageSkeleton,
  SectionCard,
  StatusBadge,
  type TableColumn,
  type TableState,
} from "../../../components/shared";
import { CampoDato } from "../components/CampoDato";
import { useActualizarObligatoriedad } from "../hooks/useActualizarObligatoriedad";
import { useDesactivarTipoProducto } from "../hooks/useDesactivarTipoProducto";
import { useDesasociarCaracteristica } from "../hooks/useDesasociarCaracteristica";
import { useProductTypeDetail } from "../hooks/useProductTypeDetail";
import { useReactivarTipoProducto } from "../hooks/useReactivarTipoProducto";
import { estadoCaracteristicaSemantic } from "../services/estadoSemantic";
import type { ProductTypeAssociation } from "../types";
import tableClasses from "../../../components/shared/EntityTable.module.css";

export function ProductTypeDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { view } = useAuthSession();
  if (!id) {
    return (
      <FeedbackAlert semantic="error" title="Tipo de producto no encontrado">
        La dirección no incluye un tipo de producto para consultar.
      </FeedbackAlert>
    );
  }
  return <ProductTypeDetailContent key={`${id}:${view.user?.id ?? "anonymous"}`} id={id} />;
}

function ProductTypeDetailContent({ id }: { id: string }) {
  const navigate = useNavigate();
  const { view } = useAuthSession();
  const mode = useContext(DataModeContext);
  const canManage = mode !== "api" || canAdminister(view.user);
  const { state, reload } = useProductTypeDetail(id);
  const desasociar = useDesasociarCaracteristica(id, (result) => {
    if (result.resultado === "exito") reload();
  });
  const desactivar = useDesactivarTipoProducto(id, (result) => {
    if (result.resultado === "exito") reload();
  });
  const obligatoriedad = useActualizarObligatoriedad(id, () => reload());
  const reactivar = useReactivarTipoProducto(id, () => reload());
  const [confirmDesactivar, setConfirmDesactivar] = useState(false);
  const [confirmReactivar, setConfirmReactivar] = useState(false);
  const [confirmDesasociar, setConfirmDesasociar] = useState<string | null>(
    null,
  );

  const detalle = state.status === "success" ? state.detalle : undefined;
  const tipoActivo = detalle?.estado === "Activo";

  const confirmarDesasociar = () => {
    if (!confirmDesasociar) return;
    desasociar.enviar(confirmDesasociar);
    setConfirmDesasociar(null);
  };

  const confirmarDesactivar = () => {
    setConfirmDesactivar(false);
    desactivar.enviar();
  };

  const confirmarReactivar = () => {
    setConfirmReactivar(false);
    reactivar.enviar();
  };

  const columnasAsociaciones: TableColumn<ProductTypeAssociation>[] = [
    {
      key: "nombre",
      header: "Característica",
      width: 190,
      render: (asoc) => (
        <Text size="sm" fw={600}>
          {asoc.caracteristica?.nombre ?? `ID ${asoc.caracteristicaId} · detalles no disponibles`}
        </Text>
      ),
    },
    {
      key: "tipo",
      header: "Tipo",
      width: 100,
      render: (asoc) => asoc.caracteristica?.tipo ?? "No disponible",
    },
    {
      key: "regla",
      header: "Regla",
      width: 180,
      render: (asoc) => {
        if (asoc.caracteristica?.tipo === "LISTA") {
          return `${asoc.caracteristica?.valoresActivos ?? "—"} valores activos`;
        }
        if (asoc.caracteristica?.tipo === "NUMERO") {
          return asoc.caracteristica?.unidad ?? "sin definir";
        }
        return asoc.caracteristica ? "Texto" : "Datos no disponibles";
      },
    },
    {
      key: "estado",
      header: "Estado",
      width: 120,
      render: (asoc) => asoc.caracteristica ? (
        <StatusBadge semantic={estadoCaracteristicaSemantic[asoc.caracteristica.estado]}>{asoc.caracteristica.estado}</StatusBadge>
      ) : <Text size="sm">Datos no disponibles</Text>,
    },
    {
      key: "obligatoria",
      header: "Condición",
      width: 210,
      render: (asoc) => (
        <Group gap="xs" wrap="nowrap">
          <Switch
            aria-label={`Condición obligatoria de ${asoc.caracteristica?.nombre ?? `ID ${asoc.caracteristicaId} · detalles no disponibles`}`}
            checked={asoc.obligatoria}
            disabled={
              !canManage || !tipoActivo || obligatoriedad.state.status === "enviando"
            }
            onChange={(event) =>
              obligatoriedad.enviar(
                asoc.caracteristicaId,
                event.currentTarget.checked,
              )
            }
          />
          <Text size="sm">
            {asoc.obligatoria ? "Obligatoria" : "Opcional"}
          </Text>
        </Group>
      ),
    },
    {
      key: "acciones",
      header: "Acciones",
      width: 120,
      align: "right",
      render: (asoc) =>
        canManage && tipoActivo ? (
          <Button
            variant="outline"
            size="xs"
            onClick={() => setConfirmDesasociar(asoc.caracteristicaId)}
          >
            Desasociar
          </Button>
        ) : (
          <Text size="sm" c="dimmed">
            —
          </Text>
        ),
    },
  ];

  const filas = detalle?.asociadas ?? [];
  const tablaState: TableState = { status: "success" };
  const desasociarPendiente =
    desasociar.state.status === "success" &&
    desasociar.state.result.resultado === "pendiente"
      ? desasociar.state.result.operacionId
      : undefined;
  const desactivarPendiente =
    desactivar.state.status === "success" &&
    desactivar.state.result.resultado === "pendiente"
      ? desactivar.state.result.operacionId
      : undefined;
  const { seguimiento: seguimientoDesactivar, consultarEstado: consultarDesactivacion } = desactivar;
  useEffect(() => {
    if (!desactivarPendiente || seguimientoDesactivar.status === "consultando" ||
      (seguimientoDesactivar.status === "success" && seguimientoDesactivar.result.estado !== "pendiente") ||
      seguimientoDesactivar.status === "error") return;
    const timer = setTimeout(() => consultarDesactivacion(desactivarPendiente, (result) => {
      if (result.estado === "confirmada") reload();
    }), 2000);
    return () => clearTimeout(timer);
  }, [desactivarPendiente, seguimientoDesactivar, consultarDesactivacion, reload]);
  const obligatoriedadSuccess =
    obligatoriedad.state.status === "success" ? obligatoriedad.state : undefined;
  const caracteristicaActualizada = obligatoriedadSuccess
    ? obligatoriedadSuccess.detalle.asociadas.find(
        (asoc) =>
          asoc.caracteristicaId === obligatoriedadSuccess.caracteristicaId,
      )?.caracteristica?.nombre
    : undefined;

  // La alerta de «solicitud admitida» (estado success + resultado pendiente) solo
  // se muestra mientras el seguimiento no ha resuelto un estado. Cuando la
  // desasociación/desactivación se confirma, rechaza o sigue en verificación, esa
  // alerta se oculta para no convivir con avisos contradictorios ni duplicados.
  return (
    <>
      <PageHeader
        title={detalle?.nombre ?? "Detalle de tipo de producto"}
        description="Esquema del tipo de producto y características asociadas."
        breadcrumbs={[
          { label: "Catálogo", to: "/tipos-producto" },
          { label: "Tipos de producto", to: "/tipos-producto" },
          { label: detalle?.nombre ?? "Detalle" },
        ]}
      />
      <Stack gap="lg">
        {desasociar.state.status === "enviando" && (
          <FeedbackAlert
            semantic="warning"
            title="Verificando desasociación"
            actions={
              <Button variant="outline" onClick={desasociar.reiniciar}>
                Cancelar comprobación
              </Button>
            }
          >
            Estamos comprobando si la característica puede retirarse sin dejar
            productos o variantes activos en un estado incompatible.
          </FeedbackAlert>
        )}
        {desasociar.state.status === "success" &&
          desasociar.seguimiento.status !== "success" && (
            <FeedbackAlert
              semantic={
                desasociar.state.result.resultado === "exito"
                  ? "success"
                  : desasociar.state.result.resultado === "rechazada"
                    ? "error"
                    : "warning"
              }
              title={
                desasociar.state.result.resultado === "pendiente"
                  ? "Desasociación admitida"
                  : desasociar.state.result.resultado === "rechazada"
                    ? "No se pudo completar"
                    : "Desasociación completada"
              }
              actions={
                <Group gap="sm">
                  {desasociarPendiente && (
                    <Button
                      loading={desasociar.seguimiento.status === "consultando"}
                      onClick={() =>
                        desasociar.consultarEstado(desasociarPendiente, (result) => {
                          if (result.estado === "confirmada") reload();
                        })
                      }
                    >
                      Consultar estado
                    </Button>
                  )}
                  <Button onClick={desasociar.reiniciar}>Entendido</Button>
                </Group>
              }
            >
              {desasociar.state.result.mensaje}
            </FeedbackAlert>
          )}
        {desasociar.seguimiento.status === "success" &&
          desasociar.seguimiento.result.estado === "confirmada" && (
            <FeedbackAlert
              semantic="success"
              title="Desasociación confirmada"
              onDismiss={desasociar.reiniciar}
              actions={<Button onClick={desasociar.reiniciar}>Entendido</Button>}
            >
              {desasociar.seguimiento.result.mensaje}
            </FeedbackAlert>
          )}
        {desasociar.seguimiento.status === "success" &&
          desasociar.seguimiento.result.estado === "pendiente" && (
            <FeedbackAlert
              semantic="warning"
              title="Desasociación aún en verificación"
              actions={
                <Group gap="sm">
                  {desasociarPendiente && (
                    <Button
                      onClick={() =>
                        desasociar.consultarEstado(desasociarPendiente, (result) => {
                          if (result.estado === "confirmada") reload();
                        })
                      }
                    >
                      Consultar estado
                    </Button>
                  )}
                  <Button onClick={desasociar.reiniciar}>Entendido</Button>
                </Group>
              }
            >
              {desasociar.seguimiento.result.mensaje}
            </FeedbackAlert>
          )}
        {desasociar.seguimiento.status === "success" &&
          desasociar.seguimiento.result.estado === "rechazada" && (
            <FeedbackAlert
              semantic="error"
              title="Desasociación rechazada"
              actions={<Button onClick={desasociar.reiniciar}>Entendido</Button>}
            >
              {desasociar.seguimiento.result.mensaje}
            </FeedbackAlert>
          )}
        {desasociar.seguimiento.status === "success" &&
          desasociar.seguimiento.result.estado === "no-concluyente" && (
            <FeedbackAlert
              semantic="warning"
              title="Verificación no concluyente"
              actions={<Button onClick={desasociar.reiniciar}>Entendido</Button>}
            >
              {desasociar.seguimiento.result.mensaje}
            </FeedbackAlert>
          )}
        {desasociar.seguimiento.status === "error" && (
          <FeedbackAlert
            semantic="error"
            title="No se pudo consultar la desasociación"
          >
            {desasociar.seguimiento.message}
          </FeedbackAlert>
        )}
        {desasociar.state.status === "error" && (
          <FeedbackAlert
            semantic="error"
            title="No se pudo desasociar"
            actions={
              <Button variant="outline" onClick={desasociar.reiniciar}>
                Cerrar
              </Button>
            }
          >
            {desasociar.state.message}
          </FeedbackAlert>
        )}

        {desactivar.state.status === "enviando" && (
          <FeedbackAlert
            semantic="warning"
            title="Verificando uso en catálogo"
            actions={
              <Button variant="outline" onClick={desactivar.reiniciar}>
                Cancelar comprobación
              </Button>
            }
          >
            Estamos comprobando si el cambio puede realizarse de forma segura.
            No se ha modificado el esquema todavía.
          </FeedbackAlert>
        )}
        {desactivar.state.status === "success" &&
          desactivar.seguimiento.status !== "success" && (
            <FeedbackAlert
              semantic={
                desactivar.state.result.resultado === "exito"
                  ? "success"
                  : desactivar.state.result.resultado === "rechazada"
                    ? "error"
                    : "warning"
              }
              title={
                desactivar.state.result.resultado === "pendiente"
                  ? "Solicitud de desactivación admitida"
                  : desactivar.state.result.resultado === "rechazada"
                    ? "No se realizó la desactivación"
                    : "Tipo de producto desactivado"
              }
              actions={
                <Group gap="sm">
                  {desactivarPendiente && (
                    <Button
                      loading={desactivar.seguimiento.status === "consultando"}
                      onClick={() =>
                        desactivar.consultarEstado(desactivarPendiente, (result) => {
                          if (result.estado === "confirmada") reload();
                        })
                      }
                    >
                      Consultar estado
                    </Button>
                  )}
                  <Button onClick={desactivar.reiniciar}>Entendido</Button>
                </Group>
              }
            >
              {desactivar.state.result.mensaje}
            </FeedbackAlert>
          )}
        {desactivar.seguimiento.status === "success" &&
          desactivar.seguimiento.result.estado === "confirmada" && (
            <FeedbackAlert
              semantic="success"
              title="Tipo de producto desactivado"
              onDismiss={desactivar.reiniciar}
              actions={<Button onClick={desactivar.reiniciar}>Entendido</Button>}
            >
              {desactivar.seguimiento.result.mensaje}
            </FeedbackAlert>
          )}
        {desactivar.seguimiento.status === "success" &&
          desactivar.seguimiento.result.estado === "pendiente" && (
            <FeedbackAlert
              semantic="warning"
              title="Desactivación aún en verificación"
              actions={
                <Group gap="sm">
                  {desactivarPendiente && (
                    <Button
                      onClick={() =>
                        desactivar.consultarEstado(desactivarPendiente, (result) => {
                          if (result.estado === "confirmada") reload();
                        })
                      }
                    >
                      Consultar estado
                    </Button>
                  )}
                  <Button onClick={desactivar.reiniciar}>Entendido</Button>
                </Group>
              }
            >
              {desactivar.seguimiento.result.mensaje}
            </FeedbackAlert>
          )}
        {desactivar.seguimiento.status === "success" &&
          desactivar.seguimiento.result.estado === "rechazada" && (
            <FeedbackAlert
              semantic="error"
              title="Desactivación rechazada"
              actions={<Button onClick={desactivar.reiniciar}>Entendido</Button>}
            >
              {desactivar.seguimiento.result.mensaje}
            </FeedbackAlert>
          )}
        {desactivar.seguimiento.status === "success" &&
          desactivar.seguimiento.result.estado === "no-concluyente" && (
            <FeedbackAlert
              semantic="warning"
              title="Verificación no concluyente"
              actions={<Button onClick={desactivar.reiniciar}>Entendido</Button>}
            >
              {desactivar.seguimiento.result.mensaje}
            </FeedbackAlert>
          )}
        {desactivar.seguimiento.status === "error" && (
          <FeedbackAlert
            semantic="error"
            title="No se pudo consultar la desactivación"
          >
            {desactivar.seguimiento.message}
          </FeedbackAlert>
        )}
        {desactivar.state.status === "error" && (
          <FeedbackAlert
            semantic="error"
            title="No se pudo desactivar el tipo"
            actions={
              <Button variant="outline" onClick={desactivar.reiniciar}>
                Cerrar
              </Button>
            }
          >
            {desactivar.state.message}
          </FeedbackAlert>
        )}

        {obligatoriedad.state.status === "enviando" && (
          <FeedbackAlert
            semantic="warning"
            title="Actualizando condición"
            actions={
              <Button variant="outline" onClick={obligatoriedad.reiniciar}>
                Cancelar comprobación
              </Button>
            }
          >
            Estamos guardando la nueva condición del esquema. La versión solo
            aumenta cuando el cambio se confirma.
          </FeedbackAlert>
        )}
        {obligatoriedadSuccess && (
          <FeedbackAlert
            semantic="success"
            title="Condición actualizada"
            onDismiss={obligatoriedad.reiniciar}
            actions={
              <Button onClick={obligatoriedad.reiniciar}>Entendido</Button>
            }
          >
            La condición de {caracteristicaActualizada ?? "la característica"}{" "}
            ahora es{" "}
            {obligatoriedadSuccess.obligatoria ? "Obligatoria" : "Opcional"}.
            Versión del esquema actualizada a v
            {obligatoriedadSuccess.detalle.schemaVersion}. No se desactivan
            productos existentes: la exigencia se aplica al editar, guardar o
            reactivar cada producto.
          </FeedbackAlert>
        )}
        {obligatoriedad.state.status === "error" && (
          <FeedbackAlert
            semantic="error"
            title="No se pudo cambiar la condición"
            actions={
              <Button variant="outline" onClick={obligatoriedad.reiniciar}>
                Cerrar
              </Button>
            }
          >
            {obligatoriedad.state.message}
          </FeedbackAlert>
        )}
        {reactivar.state.status === "enviando" && (
          <FeedbackAlert
            semantic="warning"
            title="Reactivando tipo de producto"
            actions={
              <Button variant="outline" onClick={reactivar.reiniciar}>
                Cancelar comprobación
              </Button>
            }
          >
            Estamos reactivando el mismo tipo y conservando su identificador,
            asociaciones y versión de esquema.
          </FeedbackAlert>
        )}
        {reactivar.state.status === "success" && (
          <FeedbackAlert
            semantic="success"
            title="Tipo de producto reactivado"
            onDismiss={reactivar.reiniciar}
            actions={<Button onClick={reactivar.reiniciar}>Entendido</Button>}
          >
            Se reactivó el tipo {reactivar.state.detalle.nombre} con el mismo
            identificador {reactivar.state.detalle.tipoProductoId} y su esquema
            v{reactivar.state.detalle.schemaVersion}. No se creó un tipo nuevo.
          </FeedbackAlert>
        )}
        {reactivar.state.status === "error" && (
          <FeedbackAlert
            semantic="error"
            title="No se pudo reactivar el tipo"
            actions={
              <Button variant="outline" onClick={reactivar.reiniciar}>
                Cerrar
              </Button>
            }
          >
            {reactivar.state.message}
          </FeedbackAlert>
        )}

        {state.status === "loading" && (
          <PageSkeleton variant="category" withHeader={false} label="Cargando tipo de producto…" />
        )}
        {state.status === "error" && (
          <FeedbackAlert
            semantic="error"
            title="No se pudo cargar el tipo de producto"
            actions={
              <Button variant="outline" onClick={() => navigate("/tipos-producto")}>
                Volver al listado
              </Button>
            }
          >
            {state.message}
          </FeedbackAlert>
        )}
        {state.status === "not-found" && (
          <FeedbackAlert
            semantic="warning"
            title="Tipo de producto no encontrado"
            actions={
              <Button variant="outline" onClick={() => navigate("/tipos-producto")}>
                Volver al listado
              </Button>
            }
          >
            El tipo de producto solicitado no existe o no está disponible.
          </FeedbackAlert>
        )}

        {detalle && (
          <SectionCard
            title="Ficha del tipo de producto"
            actions={
              <Group gap="sm">
                <StatusBadge semantic="neutral">
                  v{detalle.schemaVersion}
                </StatusBadge>
                {canManage && tipoActivo && (
                  <Button
                    variant="outline"
                    leftSection={
                      <IconPlus size={16} stroke={2} aria-hidden="true" />
                    }
                    onClick={() =>
                      navigate(`/tipos-producto/${detalle.tipoProductoId}/asociar`)
                    }
                    disabled={detalle.limiteCaracteristicas !== null && detalle.caracteristicasAsignadas >= detalle.limiteCaracteristicas}
                  >
                    Asociar característica
                  </Button>
                )}
                {canManage && detalle.estado !== "Verificando baja" && (tipoActivo ? (
                  <Button
                    variant="outline"
                    leftSection={
                      <IconPower size={16} stroke={2} aria-hidden="true" />
                    }
                    disabled={desactivar.state.status === "enviando" || Boolean(desactivarPendiente)}
                    onClick={() => setConfirmDesactivar(true)}
                  >
                    Desactivar tipo
                  </Button>
                ) : (
                  <Button
                    variant="outline"
                    leftSection={
                      <IconRefresh size={16} stroke={2} aria-hidden="true" />
                    }
                    onClick={() => setConfirmReactivar(true)}
                  >
                    Reactivar tipo
                  </Button>
                ))}
              </Group>
            }
          >
            <Stack gap="sm">
              <CampoDato etiqueta="Nombre">{detalle.nombre}</CampoDato>
              <CampoDato etiqueta="Estado">
                <StatusBadge semantic="neutral">{detalle.estado}</StatusBadge>
              </CampoDato>
              <CampoDato etiqueta="Versión del esquema">
                {detalle.schemaVersion}
              </CampoDato>
              <CampoDato etiqueta="Características asignadas">
                {detalle.caracteristicasAsignadas} de{" "}
                {detalle.limiteCaracteristicas}
              </CampoDato>
            </Stack>
          </SectionCard>
        )}

        {detalle && (
          <SectionCard title="Características asociadas">
            <EntityTable
              caption="Características asociadas al tipo de producto"
              columns={columnasAsociaciones}
              rows={filas}
              rowKey={(asoc) => asoc.caracteristicaId}
              state={tablaState}
              minWidth={920}
              cellClassName={tableClasses.readableCellContent}
              tableClassName={tableClasses.fixedColumnTable}
              empty={{
                title: "Sin características",
                description: "No hay características vinculadas a este tipo.",
              }}
            />
          </SectionCard>
        )}

        <ConfirmDialog
          opened={confirmDesasociar !== null}
          title="Desasociar característica"
          confirmLabel="Continuar"
          destructive
          onCancel={() => setConfirmDesasociar(null)}
          onConfirm={confirmarDesasociar}
        >
          <Stack gap="sm">
            <Text size="sm">
              Antes de retirar esta característica debemos comprobar que el
              cambio no deje productos o variantes activos en un estado
              incompatible. Toda desasociación, sea obligatoria u opcional,
              requiere verificación con Catálogo antes de confirmarse.
            </Text>
          </Stack>
        </ConfirmDialog>

        <ConfirmDialog
          opened={confirmDesactivar}
          title="Desactivar tipo de producto"
          confirmLabel="Confirmar desactivación"
          destructive
          onCancel={() => setConfirmDesactivar(false)}
          onConfirm={confirmarDesactivar}
        >
          <Stack gap="sm">
            <Text size="sm">
              Antes de desactivar este tipo debemos comprobar que no tenga
              productos activos que dependan de él. La solicitud puede quedar en
              verificación con Catálogo.
            </Text>
          </Stack>
        </ConfirmDialog>

        <ConfirmDialog
          opened={confirmReactivar}
          title="Reactivar tipo de producto"
          confirmLabel="Reactivar"
          onCancel={() => setConfirmReactivar(false)}
          onConfirm={confirmarReactivar}
          submitting={reactivar.state.status === "enviando"}
          error={
            reactivar.state.status === "error" ? (
              <Text size="sm">{reactivar.state.message}</Text>
            ) : undefined
          }
        >
          <Stack gap="sm">
            <Text size="sm">
              Se conservará el identificador «{id}», sus asociaciones y la
              versión de esquema actual. No se crea un tipo nuevo ni se
              reescribe el historial.
            </Text>
          </Stack>
        </ConfirmDialog>
      </Stack>
    </>
  );
}
