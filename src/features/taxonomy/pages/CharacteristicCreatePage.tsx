import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { ActionIcon, Badge, Button, Group, Select, Stack, Text, TextInput } from "@mantine/core";
import { IconPlus, IconX } from "@tabler/icons-react";
import {
  FeedbackAlert,
  PageHeader,
  SectionCard,
} from "../../../components/shared";
import { useCreateCharacteristic } from "../hooks/useCreateCharacteristic";
import { characteristicConfigDefaults } from "../services/characteristicRepository";
import {
  describirReglaTipo,
  etiquetaTipoCaracteristica,
} from "../services/characteristicPresentation";
import type {
  CharacteristicStatus,
  CharacteristicType,
} from "../types";

const tipos: { value: CharacteristicType; label: string }[] = [
  { value: "TEXTO", label: "Texto" },
  { value: "NUMERO", label: "Número" },
  { value: "LISTA", label: "Lista" },
];

const estados: { value: CharacteristicStatus; label: string }[] = [
  { value: "Activo", label: "Activo" },
  { value: "Inactivo", label: "Inactivo" },
];

export function CharacteristicCreatePage() {
  const navigate = useNavigate();

  const { phase, error, creado, crear, reiniciar, reconciliar } = useCreateCharacteristic();

  const [nombre, setNombre] = useState("");
  const [tipo, setTipo] = useState<CharacteristicType>("TEXTO");
  const [unidad, setUnidad] = useState("");
  const [estado, setEstado] = useState<CharacteristicStatus>("Activo");
  const [valores, setValores] = useState<string[]>([]);
  const [nuevoValor, setNuevoValor] = useState("");
  const [valorError, setValorError] = useState<string | null>(null);
  const [nombreError, setNombreError] = useState<string | null>(null);
  const [unidadError, setUnidadError] = useState<string | null>(null);

  const normalizarValor = (texto: string) =>
    texto
      .trim()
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

  const reiniciarFormulario = () => {
    setNombre("");
    setTipo("TEXTO");
    setUnidad("");
    setEstado("Activo");
    setValores([]);
    setNuevoValor("");
    setValorError(null);
    setNombreError(null);
    setUnidadError(null);
    reiniciar();
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nombreLimpio = nombre.trim();
    const unidadLimpia = unidad.trim();
    const nombreValido = nombreLimpio !== "";
    const unidadValida = tipo !== "NUMERO" || unidadLimpia !== "";

    setNombreError(
      nombreValido ? null : "Ingresa el nombre de la característica.",
    );
    setUnidadError(
      unidadValida ? null : "Ingresa la unidad (por ejemplo kg o cm).",
    );

    if (!nombreValido || !unidadValida) return;

    crear({
      nombre: nombreLimpio,
      tipo,
      estado,
      unidad: tipo === "NUMERO" ? unidadLimpia : undefined,
      ...(tipo === "LISTA" && valores.length > 0 ? { valores } : {}),
    });
  };

  const guardando = phase === "guardando";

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
        {creado ? (
          <FeedbackAlert
            semantic="success"
            title="Característica creada"
            actions={
              <Group gap="sm">
                <Button onClick={() => navigate("/caracteristicas")}>
                  Volver al listado
                </Button>
                <Button variant="outline" onClick={reiniciarFormulario}>
                  Crear otra característica
                </Button>
              </Group>
            }
          >
            {`Se creó «${creado.nombre}» de tipo ${etiquetaTipoCaracteristica[creado.tipo]}.`}
          </FeedbackAlert>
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
                      <Group align="flex-end" gap="sm" wrap="nowrap">
                        <TextInput
                          style={{ flex: 1 }}
                          label="Valores permitidos iniciales (opcional)"
                          description={`Agrega valores en el mismo formulario (máximo ${characteristicConfigDefaults.maxValoresLista ?? 50}).`}
                          value={nuevoValor}
                          error={valorError}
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
                      </Group>
                      {valores.length > 0 ? (
                        <Group gap="xs">
                          {valores.map((val, idx) => (
                            <Badge
                              key={val}
                              variant="light"
                              size="lg"
                              rightSection={
                                <ActionIcon
                                  size="xs"
                                  variant="transparent"
                                  aria-label={`Quitar ${val}`}
                                  disabled={guardando}
                                  onClick={() => eliminarValorInicial(idx)}
                                >
                                  <IconX size={12} />
                                </ActionIcon>
                              }
                            >
                              {val}
                            </Badge>
                          ))}
                        </Group>
                      ) : (
                        <Text size="xs" c="dimmed">
                          Aún no agregas valores iniciales; también podrás añadirlos después desde la gestión de valores.
                        </Text>
                      )}
                    </Stack>
                  )}
                  <Select
                    label="Estado inicial"
                    data={estados}
                    value={estado}
                    allowDeselect={false}
                    disabled={guardando}
                    onChange={(value) => {
                      const opcion = estados.find(
                        (item) => item.value === value,
                      );
                      if (!opcion) return;
                      setEstado(opcion.value);
                    }}
                  />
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
                    <Button type="submit" loading={guardando}>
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
