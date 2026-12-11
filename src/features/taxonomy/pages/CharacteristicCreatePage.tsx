import classes from "./CharacteristicCreatePage.module.css";
import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { ActionIcon, Badge, Button, Group, Select, Stack, Text, TextInput } from "@mantine/core";
import { IconArrowDown, IconArrowUp, IconPlus, IconX } from "@tabler/icons-react";
import {
  FeedbackAlert,
  PageHeader,
  SectionCard,
  useDismissibleValue,
} from "../../../components/shared";
import { useCreateCharacteristic } from "../hooks/useCreateCharacteristic";
import { characteristicConfigDefaults } from "../services/characteristicRepository";
import {
  describirReglaTipo,
  etiquetaTipoCaracteristica,
} from "../services/characteristicPresentation";
import type {
  CharacteristicType,
} from "../types";

const tipos: { value: CharacteristicType; label: string }[] = [
  { value: "TEXTO", label: "Texto" },
  { value: "NUMERO", label: "Número" },
  { value: "LISTA", label: "Lista" },
];

export function CharacteristicCreatePage() {
  const navigate = useNavigate();

  const {
    phase,
    error,
    creado,
    secuencia,
    crear,
    cerrarResultado,
    reconciliar,
  } = useCreateCharacteristic();

  const creada = useDismissibleValue(creado, secuencia);

  const [nombre, setNombre] = useState("");
  const [tipo, setTipo] = useState<CharacteristicType>("TEXTO");
  const [unidad, setUnidad] = useState("");
  const [valores, setValores] = useState<string[]>([]);
  const [nuevoValor, setNuevoValor] = useState("");
  const [valorError, setValorError] = useState<string | null>(null);
  const [nombreError, setNombreError] = useState<string | null>(null);
  const [unidadError, setUnidadError] = useState<string | null>(null);

  const normalizarValor = (texto: string) =>
    texto
      .trim()
      .replace(/\s+/g, " ")
      .toLocaleLowerCase("es")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");

  const agregarValorInicial = () => {
    const limpio = nuevoValor.trim();
    if (!limpio) {
      setValorError("Ingresa un valor antes de agregarlo.");
      return;
    }
    const maxLista = characteristicConfigDefaults.maxValoresLista ?? 50;
    if (valores.length >= maxLista) {
      setValorError(`No puedes registrar más de ${maxLista} valores iniciales.`);
      return;
    }
    const clave = normalizarValor(limpio);
    if (valores.some((item) => normalizarValor(item) === clave)) {
      setValorError("Ese valor ya está en la lista inicial.");
      return;
    }
    setValores((prev) => [...prev, limpio]);
    setNuevoValor("");
    setValorError(null);
  };

  const eliminarValorInicial = (index: number) => {
    setValores((prev) => prev.filter((_, idx) => idx !== index));
    setValorError(null);
  };

  const moverValorInicial = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= valores.length) return;
    setValores((prev) => {
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved!);
      return next;
    });
  };

  const reiniciarFormulario = () => {
    setNombre("");
    setTipo("TEXTO");
    setUnidad("");
    setValores([]);
    setNuevoValor("");
    setValorError(null);
    setNombreError(null);
    setUnidadError(null);
    cerrarResultado();
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nombreLimpio = nombre.trim();
    const unidadLimpia = unidad.trim();
    const nombreValido = nombreLimpio !== "";
    const unidadValida = tipo !== "NUMERO" || unidadLimpia !== "";
    const listaValida = tipo !== "LISTA" || valores.length > 0;

    setNombreError(
      nombreValido ? null : "Ingresa el nombre de la característica.",
    );
    setUnidadError(
      unidadValida ? null : "Ingresa la unidad (por ejemplo kg o cm).",
    );
    if (!listaValida) {
      setValorError("Agrega al menos un valor inicial para una característica de tipo Lista.");
    }

    if (!nombreValido || !unidadValida || !listaValida) return;

    crear({
      nombre: nombreLimpio,
      tipo,
      unidad: tipo === "NUMERO" ? unidadLimpia : undefined,
      ...(tipo === "LISTA" && valores.length > 0 ? { valores } : {}),
    });
  };

  const guardando = phase === "guardando";

  const contenidoCreada = creado ? (
    <Stack gap="xs">
      <Text size="sm">
        {`Se creó «${creado.nombre}» de tipo ${etiquetaTipoCaracteristica[creado.tipo]} en estado Activo.`}
      </Text>
      {creado.tipo === "LISTA" && creado.valores && creado.valores.length > 0 && (
        <Group gap="xs" aria-label="Valores iniciales confirmados">
          <Text size="xs" fw={600}>
            Valores confirmados:
          </Text>
          {creado.valores.map((item) => (
            <Badge key={item.valorId} variant="default" classNames={{ root: classes.valueBadge, label: classes.valueLabel }}>
              {item.nombre}
            </Badge>
          ))}
        </Group>
      )}
    </Stack>
  ) : null;

  const accionesCreada = creado ? (
    <Group gap="sm">
      <Button onClick={() => navigate("/caracteristicas")}>
        Volver al listado
      </Button>
      <Button variant="outline" onClick={reiniciarFormulario}>
        Crear otra característica
      </Button>
    </Group>
  ) : null;

  return (
    <>
      <PageHeader
        title="Crear característica"
        description="Registra un atributo tipado para los esquemas definidos por tipo de producto."
        breadcrumbs={[
          { label: "Características", to: "/caracteristicas" },
          { label: "Crear" },
        ]}
      />
      <Stack gap="lg">
        {creado && creada.visible ? (
          <FeedbackAlert
            semantic="success"
            title="Característica creada"
            onDismiss={creada.dismiss}
            actions={accionesCreada}
          >
            {contenidoCreada}
          </FeedbackAlert>
        ) : creado ? (
          <SectionCard
            title="Comprobante de creación"
          >
            <Stack gap="sm">
              {contenidoCreada}
              {accionesCreada}
            </Stack>
          </SectionCard>
        ) : (
          <>
            <SectionCard
              title="Datos de la característica"
              description="El tipo se define al crear la característica y no puede cambiarse después."
            >
              <form onSubmit={handleSubmit} noValidate>
                <Stack gap="md">
                  <TextInput
                    label="Nombre"
                    withAsterisk
                    value={nombre}
                    error={nombreError}
                    placeholder="Ej. Talla"
                    disabled={guardando}
                    onChange={(event) =>
                      setNombre(event.currentTarget.value)
                    }
                  />
                  <Select
                    label="Tipo"
                    withAsterisk
                    data={tipos}
                    value={tipo}
                    allowDeselect={false}
                    disabled={guardando}
                    onChange={(value) => {
                      const opcion = tipos.find((item) => item.value === value);
                      if (!opcion) return;
                      setTipo(opcion.value);
                      setUnidad("");
                      setUnidadError(null);
                      if (opcion.value !== "LISTA") {
                        setValores([]);
                        setNuevoValor("");
                        setValorError(null);
                      }
                    }}
                  />
                  {tipo === "NUMERO" && (
                    <TextInput
                      label="Unidad"
                      withAsterisk
                      value={unidad}
                      error={unidadError}
                      placeholder="Ej. kg, cm"
                      disabled={guardando}
                      onChange={(event) =>
                        setUnidad(event.currentTarget.value)
                      }
                    />
                  )}
                  {tipo === "LISTA" && (
                    <Stack gap="xs">
                      <Text component="label" htmlFor="initial-characteristic-value" size="sm" fw={500}>Valores permitidos iniciales *</Text>
                      <Text id="initial-value-help" size="xs" c="dimmed">{`Agrega al menos un valor y ordénalos antes de guardar (máximo ${characteristicConfigDefaults.maxValoresLista ?? 50}).`}</Text>
                      <div className={classes.valueRow}>
                        <TextInput
                          style={{ flex: 1 }}
                          id="initial-characteristic-value"
                          aria-describedby="initial-value-help initial-value-error"
                          value={nuevoValor}
                          error={Boolean(valorError)}
                          placeholder="Ej. Rojo, Verde, Azul"
                          disabled={guardando}
                          onChange={(event) => {
                            setNuevoValor(event.currentTarget.value);
                            setValorError(null);
                          }}
                          onKeyDown={(event) => {
                            if (event.key === "Enter") {
                              event.preventDefault();
                              agregarValorInicial();
                            }
                          }}
                        />
                        <Button
                          type="button"
                          variant="outline"
                          leftSection={<IconPlus size={16} />}
                          disabled={guardando}
                          onClick={agregarValorInicial}
                        >
                          Agregar valor
                        </Button>
                      </div>
                      {valorError && <Text id="initial-value-error" size="xs" c="red" role="alert">{valorError}</Text>}
                      {valores.length > 0 ? (
                        <Stack gap="xs">
                          {valores.map((val, idx) => (
                            <Group key={val} gap="xs" align="center">
                              <Badge variant="default" size="lg" classNames={{ root: classes.valueBadge, label: classes.valueLabel }}>
                                {`${idx + 1}. ${val}`}
                              </Badge>
                              <ActionIcon
                                size="xs"
                                variant="subtle"
                                aria-label={`Subir ${val}`}
                                disabled={guardando || idx === 0}
                                onClick={() => moverValorInicial(idx, -1)}
                              >
                                <IconArrowUp size={12} />
                              </ActionIcon>
                              <ActionIcon
                                size="xs"
                                variant="subtle"
                                aria-label={`Bajar ${val}`}
                                disabled={guardando || idx === valores.length - 1}
                                onClick={() => moverValorInicial(idx, 1)}
                              >
                                <IconArrowDown size={12} />
                              </ActionIcon>
                              <ActionIcon
                                size="xs"
                                variant="subtle"
                                color="red"
                                aria-label={`Quitar ${val}`}
                                disabled={guardando}
                                onClick={() => eliminarValorInicial(idx)}
                              >
                                <IconX size={12} />
                              </ActionIcon>
                            </Group>
                          ))}
                        </Stack>
                      ) : (
                        <Text size="xs" c="red" role="alert">
                          Las características de tipo Lista requieren al menos un valor inicial antes de guardar.
                        </Text>
                      )}
                    </Stack>
                  )}
                  <Text size="xs" c="dimmed">
                    Toda característica se crea en estado Activo y puede desactivarse posteriormente desde su detalle.
                  </Text>
                  <FeedbackAlert
                    semantic="info"
                    title="Regla del tipo seleccionado"
                  >
                    {describirReglaTipo(tipo, characteristicConfigDefaults)}
                  </FeedbackAlert>
                  {error && (
                    <FeedbackAlert
                      semantic="error"
                      title={phase === "incierto" ? "Resultado incierto" : "No se pudo crear la característica"}
                      actions={phase === "incierto" ? <Button variant="outline" onClick={() => void reconciliar()}>Consultar características</Button> : undefined}
                    >
                      {error}
                    </FeedbackAlert>
                  )}
                  <Group justify="flex-end" gap="sm">
                    <Button
                      variant="outline"
                      disabled={guardando}
                      onClick={() => navigate("/caracteristicas")}
                    >
                      Cancelar
                    </Button>
                    <Button
                      type="submit"
                      loading={guardando}
                      disabled={guardando || (tipo === "LISTA" && valores.length === 0)}
                    >
                      Crear característica
                    </Button>
                  </Group>
                </Stack>
              </form>
            </SectionCard>
          </>
        )}
      </Stack>
    </>
  );
}
