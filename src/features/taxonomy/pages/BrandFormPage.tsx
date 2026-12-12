import { useContext, useEffect, useRef, useState, type FormEvent } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  Button,
  FileInput,
  Group,
  Select,
  Stack,
  Text,
  TextInput,
  Textarea,
} from "@mantine/core";
import {
  FeedbackAlert,
  FormErrorSummary,
  PageHeader,
  PageSkeleton,
  SectionCard,
  UnsavedChangesModal,
} from "../../../components/shared";
import { brandService } from "../services/brandService";
import { DataModeContext } from "../../../app/config/DataModeContext";
import { isUncertainTaxonomyMutation } from "../adapters/taxonomyHttp";
import { classifyUiError, type ClassifiedUiError } from "../../shared/errorFeedback";
import {
  focusFieldByKey,
  focusFirstFormError,
} from "../../shared/focusFirstFormError";
import { useSingleFlightAction } from "../../shared/useSingleFlightAction";
import { useUnsavedChangesGuard } from "../../shared/useUnsavedChangesGuard";

const PAISES = [
  { value: "US", label: "Estados Unidos (US)" },
  { value: "DE", label: "Alemania (DE)" },
  { value: "FR", label: "Francia (FR)" },
  { value: "IT", label: "Italia (IT)" },
  { value: "ES", label: "España (ES)" },
  { value: "AR", label: "Argentina (AR)" },
  { value: "CL", label: "Chile (CL)" },
  { value: "CO", label: "Colombia (CO)" },
  { value: "MX", label: "México (MX)" },
  { value: "BR", label: "Brasil (BR)" },
];

const BRAND_FIELD_ORDER = ["nombre", "logoFile"] as const;
const BRAND_FIELD_LABELS: Record<string, string> = {
  nombre: "Nombre de la marca",
  logoFile: "Logo (opcional)",
};

type FaseCarga =
  | { status: "listo" }
  | { status: "cargando" }
  | { status: "no-encontrada" }
  | { status: "error"; message: string };

export function BrandFormPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const mode = useContext(DataModeContext);
  const esEdicion = Boolean(id);
  const [nombre, setNombre] = useState("");
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [descripcion, setDescripcion] = useState<string>("");
  const [paisOrigenIso, setPaisOrigenIso] = useState<string | null>(null);
  const [isDirty, setIsDirty] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [validationAttempt, setValidationAttempt] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [classifiedError, setClassifiedError] = useState<ClassifiedUiError | null>(null);
  const [fase, setFase] = useState<FaseCarga>(
    esEdicion ? { status: "cargando" } : { status: "listo" },
  );
  const [reloadToken, setReloadToken] = useState(0);
  const [uncertainIntent, setUncertainIntent] = useState<string | null>(null);
  const [cancelModalOpened, setCancelModalOpened] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const mountedRef = useRef(true);
  const submissionAbortRef = useRef<AbortController | null>(null);

  const singleFlight = useSingleFlightAction();
  const guardando = singleFlight.busy;
  const guard = useUnsavedChangesGuard(isDirty, guardando);

  useEffect(() => {
    if (validationAttempt === 0) return;
    focusFirstFormError(formRef.current, fieldErrors, BRAND_FIELD_ORDER);
  }, [validationAttempt, fieldErrors]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      submissionAbortRef.current?.abort();
    };
  }, []);

  const intentFingerprint = async () => {
    const logoDigest = logoFile
      ? [...new Uint8Array(await crypto.subtle.digest("SHA-256", await logoFile.arrayBuffer()))]
          .map((value) => value.toString(16).padStart(2, "0"))
          .join("")
      : "existing-logo";
    return JSON.stringify({
      id: id ?? "create",
      nombre: nombre.trim(),
      descripcion: descripcion.trim() || null,
      paisOrigenIso,
      logoDigest,
    });
  };

  const reconciliarMarca = async () => {
    try {
      const list = await brandService.list();
      const matches = list.items.filter((item) => item.nombre === nombre.trim());
      if (matches.length === 1 && matches[0]) {
        guard.allowNavigation();
        navigate(`/marcas/${matches[0].marcaId}`);
      } else {
        setError(
          matches.length > 1
            ? "Hay varias marcas con ese nombre; revisa el listado manualmente. No se reenviará esta intención."
            : "El listado no confirma una marca con ese nombre. El resultado sigue incierto y no se reenviará.",
        );
      }
    } catch (err) {
      const classified = classifyUiError(err, "No se pudo reconciliar la marca.");
      setError(classified.message);
      setClassifiedError(classified);
    }
  };

  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    void brandService.obtener(id, controller.signal).then(
      (res) => {
        if (controller.signal.aborted) return;
        if (!res) {
          setFase({ status: "no-encontrada" });
          return;
        }
        setNombre(res.nombre);
        setDescripcion(res.descripcion ?? "");
        setPaisOrigenIso(res.paisOrigenIso ?? null);
        setIsDirty(false);
        setFase({ status: "listo" });
      },
      (err: unknown) => {
        if (controller.signal.aborted) return;
        setFase({
          status: "error",
          message:
            err instanceof Error ? err.message : "No se pudo cargar la marca.",
        });
      },
    );
    return () => controller.abort();
  }, [id, reloadToken]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (singleFlight.inFlightRef.current || guardando) return;

    const nextFieldErrors: Record<string, string> = {};
    const limpio = nombre.trim();
    if (!limpio) {
      nextFieldErrors.nombre = "Ingresa el nombre de la marca.";
    }
    if (mode === "api") {
      if (
        logoFile &&
        !["image/png", "image/jpeg", "image/webp"].includes(logoFile.type)
      ) {
        nextFieldErrors.logoFile = "El logo debe ser PNG, JPEG o WebP.";
      } else if (logoFile && logoFile.size > 5 * 1024 * 1024) {
        nextFieldErrors.logoFile = "El logo no puede superar 5 MB.";
      }
    }

    if (Object.keys(nextFieldErrors).length > 0) {
      setFieldErrors(nextFieldErrors);
      setError(null);
      setClassifiedError(null);
      setValidationAttempt((c) => c + 1);
      return;
    }
    setFieldErrors({});

    const submissionController = new AbortController();
    submissionAbortRef.current = submissionController;

    // El bloqueo se adquiere de forma síncrona antes del hash del logo para que
    // un segundo clic o una navegación durante esa espera no inicien otra mutación.
    await singleFlight.run(async () => {
      let submissionFingerprint: string | null = null;
      try {
        submissionFingerprint = await intentFingerprint();
        if (!mountedRef.current || submissionController.signal.aborted) return;

        if (uncertainIntent === submissionFingerprint) {
          const msg =
            "Esta misma intención ya se envió y requiere reconciliación. Modifica la solicitud o consulta el listado; no se reenviará.";
          setError(msg);
          setClassifiedError(
            classifyUiError({ kind: "write_unknown", message: msg }),
          );
          return;
        }

        setError(null);
        setClassifiedError(null);

        if (esEdicion && id) {
          const actualizado = await brandService.actualizar(
            {
              marcaId: id,
              nombre: limpio,
              logoFile,
              descripcion: descripcion.trim() || null,
              paisOrigenIso,
            },
            submissionController.signal,
          );
          if (!mountedRef.current || submissionController.signal.aborted) return;
          if (!actualizado) {
            const msg =
              "No se pudo guardar la marca: el recurso no existe o ya no está disponible (404). Los datos ingresados se conservan.";
            setError(msg);
            setClassifiedError(classifyUiError({ status: 404, message: msg }));
            return;
          }
          setIsDirty(false);
          guard.allowNavigation();
          navigate(`/marcas/${id}`);
        } else {
          const creado = await brandService.crear(
            {
              nombre: limpio,
              logoFile,
              descripcion: descripcion.trim() || null,
              paisOrigenIso,
            },
            submissionController.signal,
          );
          if (!mountedRef.current || submissionController.signal.aborted) return;
          if (!creado) {
            const msg =
              "No se pudo crear la marca. Los datos ingresados se conservan.";
            setError(msg);
            setClassifiedError(classifyUiError(msg));
            return;
          }
          setIsDirty(false);
          guard.allowNavigation();
          navigate(`/marcas/${creado.marcaId}`);
        }
      } catch (err) {
        if (!mountedRef.current || submissionController.signal.aborted) return;
        if (isUncertainTaxonomyMutation(err) && submissionFingerprint) {
          setUncertainIntent(submissionFingerprint);
        }
        const classified = classifyUiError(err, "No se pudo guardar la marca.");
        setError(classified.message);
        setClassifiedError(classified);
      } finally {
        if (submissionAbortRef.current === submissionController) {
          submissionAbortRef.current = null;
        }
      }
    });
  };

  const cargando = fase.status === "cargando";
  const puedeEditar = fase.status === "listo";

  const handleCancelClick = () => {
    if (isDirty) {
      setCancelModalOpened(true);
    } else {
      navigate("/marcas");
    }
  };

  return (
    <>
      <PageHeader
        title={esEdicion ? "Editar marca" : "Nueva marca"}
        description={
          esEdicion
            ? "Actualiza los datos de la marca."
            : "Registra una nueva marca."
        }
        breadcrumbs={[
          { label: "Taxonomía", to: "/marcas" },
          { label: "Marcas", to: "/marcas" },
          { label: esEdicion ? "Editar" : "Nueva" },
        ]}
      />
      <Stack gap="lg">
        {cargando && (
          <PageSkeleton variant="brand-form" withHeader={false} label="Cargando marca…" />
        )}

        {fase.status === "error" && (
          <FeedbackAlert
            semantic="error"
            title="No se pudo cargar la marca"
            actions={
              <Group gap="sm">
                <Button
                  variant="outline"
                  onClick={() => {
                    setFase({ status: "cargando" });
                    setReloadToken((token) => token + 1);
                  }}
                >
                  Reintentar
                </Button>
                <Button variant="outline" onClick={() => navigate("/marcas")}>
                  Volver al listado
                </Button>
              </Group>
            }
          >
            {fase.message}
          </FeedbackAlert>
        )}

        {fase.status === "no-encontrada" && (
          <FeedbackAlert
            semantic="warning"
            title="Marca no encontrada (404)"
            actions={
              <Button variant="outline" onClick={() => navigate("/marcas")}>
                Volver al listado
              </Button>
            }
          >
            La marca solicitada no existe o ya no está disponible para editar.
          </FeedbackAlert>
        )}

        {error && (
          <FeedbackAlert
            semantic="error"
            title={
              uncertainIntent
                ? "Resultado incierto"
                : (classifiedError?.title ?? "No se pudo guardar la marca")
            }
            actions={
              uncertainIntent ? (
                <Button variant="outline" onClick={() => void reconciliarMarca()}>
                  Consultar marcas
                </Button>
              ) : undefined
            }
          >
            <Stack gap="xs">
              <Text size="sm">{error}</Text>
              {classifiedError && (
                <Text size="xs" c="dimmed">
                  {classifiedError.recoveryHint}
                </Text>
              )}
            </Stack>
          </FeedbackAlert>
        )}

        <FormErrorSummary
          errors={fieldErrors}
          fieldLabels={BRAND_FIELD_LABELS}
          onSelectField={(key) => focusFieldByKey(formRef.current, key)}
        />

        {puedeEditar && (
          <SectionCard title="Datos de la marca">
            <form ref={formRef} onSubmit={handleSubmit} noValidate>
              <Stack gap="md">
                <TextInput
                  data-field="nombre"
                  name="nombre"
                  label="Nombre"
                  withAsterisk
                  value={nombre}
                  error={fieldErrors.nombre}
                  onChange={(e) => {
                    setNombre(e.currentTarget.value);
                    setIsDirty(true);
                    setFieldErrors((prev) => {
                      const next = { ...prev };
                      delete next.nombre;
                      return next;
                    });
                  }}
                  disabled={guardando}
                />
                <Textarea
                  label="Descripción (opcional)"
                  value={descripcion}
                  onChange={(e) => {
                    setDescripcion(e.currentTarget.value);
                    setIsDirty(true);
                  }}
                  autosize
                  minRows={3}
                  disabled={guardando}
                />
                <Select
                  label="País de origen (ISO 3166-1, opcional)"
                  placeholder="Selecciona un país"
                  data={PAISES}
                  value={paisOrigenIso}
                  clearable
                  onChange={(v) => {
                    setPaisOrigenIso(v);
                    setIsDirty(true);
                  }}
                  disabled={guardando}
                />
                <FileInput
                  data-field="logoFile"
                  name="logoFile"
                  label={esEdicion ? "Reemplazar logo (opcional)" : "Logo (opcional)"}
                  placeholder="Seleccionar imagen"
                  accept="image/png,image/jpeg,image/webp"
                  value={logoFile}
                  error={fieldErrors.logoFile}
                  description={
                    mode === "api"
                      ? "La carga de logos está temporalmente deshabilitada en modo API. Puedes crear o editar la marca sin imagen."
                      : "PNG, JPEG o WebP. Máximo 5 MB. Si no adjuntas imagen, la marca se guardará sin logo."
                  }
                  disabled={guardando || mode === "api"}
                  onChange={(file) => {
                    setIsDirty(true);
                    setLogoFile(file);
                    setFieldErrors((current) => {
                      const next = { ...current };
                      delete next.logoFile;
                      return next;
                    });
                  }}
                  clearable
                />
                {mode === "api" ? (
                  <Text size="sm" c="dimmed" role="status">
                    Subida de logo deshabilitada temporalmente en producción. La marca puede guardarse sin imagen.
                  </Text>
                ) : null}
                <Group justify="flex-end" gap="sm">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleCancelClick}
                    disabled={guardando}
                  >
                    Cancelar
                  </Button>
                  <Button type="submit" loading={guardando} disabled={guardando}>
                    {esEdicion ? "Guardar cambios" : "Crear marca"}
                  </Button>
                </Group>
              </Stack>
            </form>
          </SectionCard>
        )}
      </Stack>

      <UnsavedChangesModal
        opened={cancelModalOpened || guard.blocked}
        submitting={guardando}
        onStay={() => {
          setCancelModalOpened(false);
          guard.stay();
        }}
        onDiscard={() => {
          setCancelModalOpened(false);
          if (guard.blocked) {
            guard.discard();
          } else {
            guard.allowNavigation();
            navigate("/marcas");
          }
        }}
      />
    </>
  );
}
