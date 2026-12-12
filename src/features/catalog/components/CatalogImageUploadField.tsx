import { useContext, useId, useRef, useState } from "react";
import {
  Badge,
  Box,
  Button,
  Group,
  Image,
  Loader,
  Stack,
  Text,
} from "@mantine/core";
import { IconPhoto, IconTrash, IconUpload } from "@tabler/icons-react";
import { CatalogServicesContext } from "../services/CatalogServicesContext";
import type { CatalogUploadedImage } from "../services/catalogRepository";

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
]);

interface CatalogImageUploadFieldProps {
  label: string;
  description?: string;
  required?: boolean;
  imageId?: string;
  imageUrl?: string;
  verified?: boolean;
  error?: string;
  disabled?: boolean;
  onChange: (next: {
    imageId?: string;
    imageUrl: string;
    verified?: boolean;
  }) => void;
  uploadImage?: (
    file: File,
    idempotencyKey?: string,
    signal?: AbortSignal,
  ) => Promise<CatalogUploadedImage>;
}

export function CatalogImageUploadField({
  label,
  description,
  required,
  imageId,
  imageUrl,
  verified,
  error,
  disabled,
  onChange,
  uploadImage,
}: CatalogImageUploadFieldProps) {
  const services = useContext(CatalogServicesContext);
  const inputId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const lastFileKeyRef = useRef<string | null>(null);
  const idempotencyKeyRef = useRef<string | undefined>(undefined);

  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [previewBroken, setPreviewBroken] = useState(false);
  const [uploadedStatus, setUploadedStatus] = useState<"PENDIENTE" | "ASOCIADA" | null>(null);

  const uploader = uploadImage ?? services?.catalog.uploadProductImage;
  const trimmedUrl = (imageUrl ?? "").trim();
  const isVerified = Boolean(trimmedUrl) && verified === true;
  const isLegacyUnverified =
    Boolean(trimmedUrl) &&
    verified === false &&
    !imageId;

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setUploadError(null);
    setPreviewBroken(false);

    if (!ALLOWED_MIME.has(file.type.toLowerCase())) {
      setUploadError(
        "Formato no soportado. Selecciona una imagen PNG, JPEG o WebP.",
      );
      return;
    }
    if (file.size === 0) {
      setUploadError("El archivo está vacío o dañado.");
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setUploadError("La imagen supera el límite permitido de 5 MiB.");
      return;
    }
    if (!uploader) {
      setUploadError(
        "El servicio de carga de imágenes no está disponible en este momento.",
      );
      return;
    }

    const fingerprint = `${file.name}:${file.size}:${file.lastModified}:${file.type}`;
    if (lastFileKeyRef.current !== fingerprint) {
      lastFileKeyRef.current = fingerprint;
      idempotencyKeyRef.current = crypto.randomUUID();
    }

    setUploading(true);
    try {
      const uploaded = await uploader(file, idempotencyKeyRef.current);
      setUploadedStatus(uploaded.status === "ASOCIADA" ? "ASOCIADA" : "PENDIENTE");
      onChange({
        imageId: uploaded.imageId,
        imageUrl: uploaded.url,
        verified: uploaded.verified,
      });
    } catch (reason) {
      setUploadedStatus(null);
      // Limpia la clave tras un fallo para que un nuevo intento explícito del usuario
      // genere una intención durable nueva y no choque con 409 IDEMPOTENCY_CONFLICT.
      lastFileKeyRef.current = null;
      idempotencyKeyRef.current = undefined;
      setUploadError(
        reason instanceof Error
          ? reason.message
          : "No se pudo subir la imagen. Intenta nuevamente.",
      );
    } finally {
      setUploading(false);
    }
  };

  const displayError = uploadError ?? error;

  return (
    <Stack gap="xs" data-field="imageUrl">
      <Group justify="space-between" align="baseline">
        <Text component="label" htmlFor={inputId} size="sm" fw={500}>
          {label}
          {required ? " *" : ""}
        </Text>
        {trimmedUrl && (
          <Badge
            size="xs"
            variant="light"
            color={
              previewBroken || isLegacyUnverified
                ? "orange"
                : uploadedStatus === "PENDIENTE"
                  ? "blue"
                  : isVerified
                    ? "teal"
                    : "yellow"
            }
          >
            {previewBroken
              ? "Vista previa no disponible"
              : uploadedStatus === "PENDIENTE"
                ? "Archivo validado · pendiente de guardar/asociar"
                : isVerified
                  ? "Imagen asociada y verificada"
                  : isLegacyUnverified
                    ? "Imagen histórica sin verificar — reemplaza con una subida"
                    : "Verificación pendiente"}
          </Badge>
        )}
      </Group>

      <input
        ref={fileInputRef}
        id={inputId}
        aria-label={label}
        type="file"
        tabIndex={-1}
        accept="image/png,image/jpeg,image/webp"
        disabled={disabled || uploading}
        onChange={(e) => void handleFileChange(e)}
        style={{
          position: "absolute",
          width: 1,
          height: 1,
          opacity: 0,
          overflow: "hidden",
          pointerEvents: "none",
        }}
      />

      <Group gap="sm">
        <Button
          type="button"
          variant="outline"
          leftSection={
            uploading ? <Loader size={14} /> : <IconUpload size={16} />
          }
          disabled={disabled || uploading}
          onClick={() => fileInputRef.current?.click()}
        >
          {uploading
            ? "Subiendo imagen…"
            : trimmedUrl
              ? "Reemplazar imagen"
              : "Subir imagen"}
        </Button>

        {trimmedUrl && (
          <Button
            type="button"
            variant="subtle"
            color="red"
            leftSection={<IconTrash size={15} />}
            disabled={disabled || uploading}
            onClick={() => {
              lastFileKeyRef.current = null;
              idempotencyKeyRef.current = undefined;
              setUploadError(null);
              setPreviewBroken(false);
              setUploadedStatus(null);
              onChange({ imageId: undefined, imageUrl: "", verified: undefined });
            }}
          >
            Quitar imagen
          </Button>
        )}
      </Group>

      {description && (
        <Text size="xs" c="dimmed">
          {description}
        </Text>
      )}

      {displayError && (
        <Text size="xs" c="red" role="alert">
          {displayError}
        </Text>
      )}

      {trimmedUrl && (
        <Box
          p="xs"
          style={{
            border: "1px solid var(--po-border)",
            borderRadius: 8,
            width: "fit-content",
          }}
        >
          {previewBroken ? (
            <Group gap="xs" p="xs">
              <IconPhoto size={18} />
              <Text size="xs" c="orange">
                No se pudo cargar la vista previa; reemplaza con un archivo válido.
              </Text>
            </Group>
          ) : (
            <Image
              src={trimmedUrl}
              alt="Vista previa de imagen de catálogo"
              h={100}
              w={100}
              fit="contain"
              radius="sm"
              onError={() => setPreviewBroken(true)}
            />
          )}
        </Box>
      )}
    </Stack>
  );
}
