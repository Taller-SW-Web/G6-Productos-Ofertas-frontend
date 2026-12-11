import { useMemo, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import {
  Button,
  Group,
  Select,
  Stack,
  Text,
  Textarea,
  TextInput,
} from "@mantine/core";
import {
  ConfirmDialog,
  FeedbackAlert,
  PageHeader,
  SectionCard,
  useDismissibleValue,
} from "../../../components/shared";
import { SufijoResaltado } from "../components/SufijoResaltado";
import { useCategoryTree } from "../hooks/useCategoryTree";
import { useCreateCategory } from "../hooks/useCreateCategory";
import { buildCategoryParentOptions } from "../services/categoryParentOptions";

// MK-008-S02: crear categoría en `/categorias/nueva`.
// MK-008-S02-C: confirmación de slug SEO (mismo flujo; ruta `/categorias/confirmar-slug`).
export function CreateCategoryPage() {
  const navigate = useNavigate();
  const { state: treeState } = useCategoryTree();

  const {
    phase,
    slugCheck,
    slug,
    error,
    creado,
    secuencia,
    setSlug,
    comprobar,
    confirmar,
    cerrar,
    cerrarResultado,
    reconciliar,
  } = useCreateCategory();

  // La X solo oculta el aviso; el resultado confirmado y los campos escritos
  // se conservan. La secuencia permite que un alta posterior con el mismo
  // resultado vuelva a notificarse.
  const creacion = useDismissibleValue(creado, secuencia);

  const [nombre, setNombre] = useState("");
  const [padreId, setPadreId] = useState<string | null>(null);
  const [descripcion, setDescripcion] = useState("");
  const [nombreError, setNombreError] = useState<string | null>(null);

  const padres = useMemo(
    () =>
      treeState.status === "success"
        ? buildCategoryParentOptions(treeState.nodos)
        : [],
    [treeState],
  );

  const modalAbierto =
    phase === "comprobando" || phase === "confirmando" || phase === "guardando" || phase === "incierto";

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const limpio = nombre.trim();
    if (!limpio) {
      setNombreError("Ingresa el nombre de la categoría.");
      return;
    }
    setNombreError(null);
    comprobar(limpio);
  };

  const handleConfirmar = () => {
    if (
      !slugCheck || phase !== "confirmando"
    ) {
      return;
    }
    confirmar({
      nombre: nombre.trim(),
      slug: slug.trim(),
      padreId: padreId ?? undefined,
      descripcion: descripcion.trim() || undefined,
    });
  };

  // Acción explícita para iniciar otro alta: limpia el formulario y descarta el
  // comprobante. Nunca se invoca desde la X del aviso.
  const crearOtraCategoria = () => {
    setNombre("");
    setPadreId(null);
    setDescripcion("");
    setNombreError(null);
    cerrarResultado();
  };

  const mensajeCreada = creado
    ? `Se creó «${creado.nombre}» con el slug «${creado.slug}».`
    : null;

  const accionesCreada = creado ? (
    <Group gap="sm">
      <Button onClick={() => navigate(`/categorias/${creado.id}`)}>
        Ver categoría
      </Button>
      <Button variant="outline" onClick={() => navigate("/categorias")}>
        Volver al árbol de categorías
      </Button>
      <Button variant="subtle" onClick={crearOtraCategoria}>
        Crear otra categoría
      </Button>
    </Group>
  ) : null;

  return (
    <>
      <PageHeader
        title="Crear categoría"
        description="Registra una nueva categoría o subcategoría en la taxonomía de productos."
        breadcrumbs={[
          { label: "Categorías", to: "/categorias" },
          { label: "Crear" },
        ]}
      />
      <Stack gap="lg">
        {creado && creacion.visible ? (
          <FeedbackAlert
            semantic="success"
            title="Categoría creada"
            onDismiss={creacion.dismiss}
            actions={accionesCreada}
          >
            {mensajeCreada}
          </FeedbackAlert>
        ) : creado ? (
          <SectionCard
            title="Comprobante de creación"
          >
            <Stack gap="sm">
              <Text size="sm">{mensajeCreada}</Text>
              {accionesCreada}
            </Stack>
          </SectionCard>
        ) : (
          <>
            <SectionCard
              title="Datos de la categoría"
              description="El slug de la URL se propone a partir del nombre y se confirma en el siguiente paso."
            >
              <form onSubmit={handleSubmit} noValidate>
                <Stack gap="md">
                  <TextInput
                    label="Nombre"
                    withAsterisk
                    value={nombre}
                    error={nombreError}
                    placeholder="Ej. Calzado urbano"
                    disabled={phase === "comprobando"}
                    onChange={(event) => setNombre(event.currentTarget.value)}
                  />
                  <Select
                    label="Categoría padre (opcional)"
                    placeholder="Categoría raíz"
                    description="Indica el nivel de jerarquía (Nivel 0 raíz y Nivel 1 disponibles; Nivel 2 alcanza la profundidad máxima. En Taxonomía actual se admite hasta Nivel 1 hijo sobre Nivel 0)."
                    data={padres}
                    value={padreId}
                    clearable
                    searchable
                    nothingFoundMessage="Sin categorías disponibles"
                    disabled={phase === "comprobando"}
                    onChange={(value) => setPadreId(value)}
                  />
                  <Textarea
                    label="Descripción (opcional)"
                    value={descripcion}
                    autosize
                    minRows={3}
                    disabled={phase === "comprobando"}
                    onChange={(event) => setDescripcion(event.currentTarget.value)}
                  />
                  <Group justify="flex-end" gap="sm">
                    <Button
                      variant="outline"
                      disabled={phase === "comprobando"}
                      onClick={() => navigate("/categorias")}
                    >
                      Cancelar
                    </Button>
                    <Button type="submit" loading={phase === "comprobando"}>
                      Crear categoría
                    </Button>
                  </Group>
                </Stack>
              </form>
            </SectionCard>
          </>
        )}
      </Stack>

      <ConfirmDialog
        opened={modalAbierto}
        title="Confirmar slug SEO"
        confirmLabel="Crear categoría"
        submitting={phase === "guardando"}
        confirmDisabled={phase !== "confirmando" || !slugCheck}
        onCancel={cerrar}
        onConfirm={handleConfirmar}
        error={
          error ? (
            <FeedbackAlert semantic="error" title={phase === "incierto" ? "Resultado incierto" : "No se pudo crear la categoría"} actions={phase === "incierto" ? <Button variant="outline" onClick={() => void reconciliar()}>Reconciliar en el árbol</Button> : undefined}>
              {error}
            </FeedbackAlert>
          ) : undefined
        }
      >
        <Stack gap="md">
          {phase === "comprobando" ? (
            <Text size="sm" role="status">
              Verificando disponibilidad del slug…
            </Text>
          ) : (
            <>
              <Text size="sm" c="dimmed">
                El slug define la URL pública de la categoría. Confírmalo antes
                de crear.
              </Text>
              {slugCheck && !slugCheck.disponible && (
                <FeedbackAlert
                  semantic="warning"
                  title="El slug ya está en uso"
                  actions={
                    slugCheck.alternativo ? (
                      <Button
                        variant="outline"
                        onClick={() => {
                          if (slugCheck.alternativo) setSlug(slugCheck.alternativo);
                        }}
                      >
                        Usar alternativa
                      </Button>
                    ) : undefined
                  }
                >
                  <Text size="sm" component="span">
                    Sugerencia:{" "}
                  </Text>
                  {slugCheck.alternativo ? (
                    <SufijoResaltado
                      base={slugCheck.slug}
                      completo={slugCheck.alternativo}
                    />
                  ) : null}
                </FeedbackAlert>
              )}
              <TextInput
                label="Slug (URL)"
                value={slug}
                disabled={phase === "guardando"}
                onChange={(event) => setSlug(event.currentTarget.value)}
              />
            </>
          )}
        </Stack>
      </ConfirmDialog>
    </>
  );
}
