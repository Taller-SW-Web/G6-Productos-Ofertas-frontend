import { useEffect, useState, useCallback, useContext, useRef } from "react";
import { classifyUiError, type ClassifiedUiError } from "../../shared/errorFeedback";
import type {
  ProductAttributeValue,
  ProductCreatePayload,
  ProductDetailView,
  ProductImageRef,
  ProductUpdatePayload,
} from "../services/catalogRepository";
import { CatalogError } from "../services/catalogRepository";
import type {
  AttributeSchema,
  TaxonomyBrand,
  TaxonomyCategory,
  TaxonomyProductType,
} from "../services/taxonomyRepository";
import { useCatalogServices } from "./useCatalogServices";
import { runCatalogCreateIntent, hasCatalogCreateIntent } from "../services/catalogCreateIntent";
import { DataModeContext } from "../../../app/config/DataModeContext";
import { PromotionSessionContext } from "../../../app/config/PromotionSessionContext";

export interface ProductFormData {
  nombre: string;
  descripcion: string;
  categoriaId: string;
  tipoProductoId: string;
  marcaId: string;
  skuBase: string;
  tieneVariantes: boolean;
  precioBaseInicial?: number;
  imageId?: string;
  imageUrl: string;
  imageVerified?: boolean;
  atributos: Record<string, string | number>;
  pesoKg?: number;
  largoCm?: number;
  anchoCm?: number;
  altoCm?: number;
}

export interface UseProductFormOptions {
  initialProduct?: ProductDetailView;
  scenario?: string;
  onSuccess?: (product: ProductDetailView) => void;
}

function hasPendingChanges(current: ProductFormData, saved: ProductFormData): boolean {
  const { atributos: currentAttributes, ...currentFields } = current;
  const { atributos: savedAttributes, ...savedFields } = saved;
  if ((Object.keys(currentFields) as (keyof typeof currentFields)[]).some(
    (key) => !Object.is(currentFields[key], savedFields[key]),
  )) return true;

  const attributeIds = new Set([...Object.keys(currentAttributes), ...Object.keys(savedAttributes)]);
  return [...attributeIds].some(
    (id) => !Object.is(currentAttributes[id] ?? "", savedAttributes[id] ?? ""),
  );
}

export function useProductForm({
  initialProduct,
  scenario,
  onSuccess,
}: UseProductFormOptions) {
  const isEdit = Boolean(initialProduct);
  const { catalog: catalogService, taxonomy: taxonomyService } = useCatalogServices();
  const mode = useContext(DataModeContext);
  const canCorrectType = initialProduct?.typeCorrectionEligible === true &&
    initialProduct.catalogVersion !== null;
  const promotionSession = useContext(PromotionSessionContext);

  const [categories, setCategories] = useState<TaxonomyCategory[]>([]);
  const [brands, setBrands] = useState<TaxonomyBrand[]>([]);
  const [productTypes, setProductTypes] = useState<TaxonomyProductType[]>([]);
  const [schemaResult, setSchemaResult] = useState<{
    typeId: string;
    service: typeof taxonomyService;
    attributes?: AttributeSchema[];
    error?: string;
  } | null>(null);
  const [schemaAttempt, setSchemaAttempt] = useState(0);
  const [loadingMasters, setLoadingMasters] = useState(true);

  // Form fields state
  const [formData, setFormData] = useState<ProductFormData>(() => {
    if (initialProduct) {
      const attrs: Record<string, string | number> = {};
      initialProduct.attributes.forEach((a) => {
        attrs[a.caracteristicaId] = a.valorDisponible === false || a.valor === null
          ? ""
          : a.tipo === "LISTA" ? a.valorId ?? "" : typeof a.valor === "boolean" ? String(a.valor) : a.valor;
      });
      return {
        nombre: initialProduct.name,
        descripcion: initialProduct.description ?? "",
        categoriaId: initialProduct.categoryId,
        tipoProductoId: initialProduct.typeId,
        marcaId: initialProduct.brandId,
        skuBase: initialProduct.skuBase ?? "",
        tieneVariantes: initialProduct.hasVariants,
        precioBaseInicial: initialProduct.priceInitial,
        imageId: initialProduct.images[0]?.imageId,
        imageUrl: initialProduct.imageUrl || "",
        imageVerified: initialProduct.images[0]?.verified,
        atributos: attrs,
        pesoKg: initialProduct.physicalProfile?.pesoKg,
        largoCm: initialProduct.physicalProfile?.largoCm,
        anchoCm: initialProduct.physicalProfile?.anchoCm,
        altoCm: initialProduct.physicalProfile?.altoCm,
      };
    }
    return {
      nombre: "",
      descripcion: "",
      categoriaId: "",
      tipoProductoId: "",
      marcaId: "",
      skuBase: "",
      tieneVariantes: false,
      precioBaseInicial: undefined,
      imageId: undefined,
      imageUrl: "",
      imageVerified: undefined,
      atributos: {},
      pesoKg: undefined,
      largoCm: undefined,
      anchoCm: undefined,
      altoCm: undefined,
    };
  });

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [validationAttempt, setValidationAttempt] = useState(0);
  const [generalError, setGeneralError] = useState<string | null>(null);
  const [classifiedError, setClassifiedError] = useState<ClassifiedUiError | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const [savedForm, setSavedForm] = useState(formData);
  const isDirty = hasPendingChanges(formData, savedForm);
  const [writeOutcomeUnknown, setWriteOutcomeUnknown] = useState(false);
  const [reconciledProductId, setReconciledProductId] = useState<string | null>(null);
  const reconcileCreateBySku = async () => {
    if (isEdit || mode !== "api" || !formData.skuBase.trim()) return null;
    try {
      let page = 1; let pages = 1; const matches: string[] = [];
      do {
        const result = await catalogService.list({ page, pageSize: 100, status: "all" });
        if (result.page !== page || result.pageSize !== 100) throw new Error("La paginación de Catálogo no permitió reconciliar el SKU.");
        pages = Math.ceil(result.total / 100);
        matches.push(...result.items.filter(item => item.skuBase === formData.skuBase.trim()).map(item => item.id));
        page++;
      } while (page <= pages && page <= 10_000);
      if (matches.length === 1) { setReconciledProductId(matches[0]!); return matches[0]!; }
      setGeneralError(matches.length > 1 ? "La consulta encontró más de un producto con este SKU; la creación sigue bloqueada." : "Catálogo no muestra todavía este SKU. El resultado anterior sigue incierto y la creación no se reenviará.");
    } catch (error) {
      setGeneralError(error instanceof Error ? error.message : "No se pudo reconciliar el SKU en Catálogo.");
    }
    return null;
  };

  useEffect(() => {
    let active = true;
    if (isEdit || mode !== "api" || !formData.skuBase.trim()) { setWriteOutcomeUnknown(false); return; }
    void hasCatalogCreateIntent(promotionSession?.snapshot().user?.id, `product:${formData.skuBase.trim()}`).then(pending => { if (active) setWriteOutcomeUnknown(pending); });
    return () => { active = false; };
  }, [isEdit, mode, promotionSession, formData.skuBase]);

  // Load masters on mount
  useEffect(() => {
    let active = true;
    Promise.all([
      taxonomyService.getCategories(),
      taxonomyService.getBrands(),
      taxonomyService.getProductTypes(),
    ])
      .then(([cats, brds, types]) => {
        if (!active) return;
        setCategories(cats);
        setBrands(brds);
        setProductTypes(types);
        if (!initialProduct && cats.length > 0 && brds.length > 0 && types.length > 0) {
          const firstCat = cats[0]?.id || "";
          const firstBrd = brds[0]?.id || "";
          const firstType = types[0]?.id || "";
          const withDefaults = (prev: ProductFormData): ProductFormData => ({
            ...prev,
            categoriaId: prev.categoriaId || firstCat,
            marcaId: prev.marcaId || firstBrd,
            tipoProductoId: prev.tipoProductoId || firstType,
          });
          setFormData(withDefaults);
          setSavedForm(withDefaults);
        }
        setLoadingMasters(false);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setGeneralError(error instanceof Error ? error.message : "Error al cargar los datos maestros de Taxonomía.");
        setLoadingMasters(false);
      });

    return () => {
      active = false;
    };
  }, [initialProduct, taxonomyService]);

  // Load attribute schema when type changes
  useEffect(() => {
    if (!formData.tipoProductoId) return;
    let active = true;
    taxonomyService
      .getAttributeSchema(formData.tipoProductoId)
      .then((schemas) => {
        if (!active) return;
        setSchemaResult({ typeId: formData.tipoProductoId, service: taxonomyService, attributes: schemas });
        // Historical mocks sometimes stored an option ID in valor. Accept it only
        // when the confirmed provider lists that exact ID; never infer from labels.
        if (initialProduct) {
          const withConfirmedOptions = (previous: ProductFormData): ProductFormData => {
            const atributos = { ...previous.atributos };
            initialProduct.attributes.forEach((attribute) => {
              if (attribute.tipo !== "LISTA" || attribute.valorId !== undefined || atributos[attribute.caracteristicaId] !== "") return;
              const option = schemas.find((schema) => schema.caracteristicaId === attribute.caracteristicaId)
                ?.opciones?.find((item) => item.id === attribute.valor);
              if (option) atributos[attribute.caracteristicaId] = option.id;
            });
            return { ...previous, atributos };
          };
          setFormData(withConfirmedOptions);
          if (initialProduct.typeId === formData.tipoProductoId) setSavedForm(withConfirmedOptions);
        }
      })
      .catch((error: unknown) => {
        if (active) setSchemaResult({ typeId: formData.tipoProductoId, service: taxonomyService, error: error instanceof Error ? error.message : "No se pudo confirmar el esquema de Taxonomía. Tus atributos se conservan; reintenta antes de guardar." });
      });
    return () => {
      active = false;
    };
  }, [formData.tipoProductoId, taxonomyService, schemaAttempt, initialProduct]);

  const currentSchema = schemaResult?.typeId === formData.tipoProductoId && schemaResult.service === taxonomyService
    ? schemaResult : null;
  const attributeSchema = currentSchema?.attributes ?? [];
  const schemaError = currentSchema?.error ?? null;
  const schemaLoading = !currentSchema;
  const schemaConfirmed = currentSchema?.attributes !== undefined;
  const retrySchema = () => { setSchemaResult(null); setSchemaAttempt((attempt) => attempt + 1); };

  const updateField = useCallback(
    <K extends keyof ProductFormData>(field: K, value: ProductFormData[K]) => {
      if (isEdit && field === "tipoProductoId" && !canCorrectType) return;
      setFormData((prev) => ({ ...prev, [field]: value }));
      setErrors((prev) => {
        const next = { ...prev };
        delete next[field as string];
        return next;
      });
    },
    [isEdit, canCorrectType],
  );

  const updateAttribute = useCallback(
    (caracteristicaId: string, value: string | number) => {
      setFormData((prev) => ({
        ...prev,
        atributos: { ...prev.atributos, [caracteristicaId]: value },
      }));
      setErrors((prev) => {
        const next = { ...prev };
        delete next[`attr_${caracteristicaId}`];
        return next;
      });
    },
    [],
  );

  const validate = (): boolean => {
    const newErrors: Record<string, string> = {};
    if (isEdit && initialProduct?.attributes.some(attribute => attribute.valorDisponible === false || attribute.valor === null)) {
      setGeneralError("El producto contiene valores comerciales no disponibles. No se enviará una edición que pueda sobrescribirlos.");
      return false;
    }

    if (!formData.nombre.trim()) {
      newErrors.nombre = "El nombre es obligatorio.";
    }
    if (!formData.descripcion.trim()) {
      newErrors.descripcion = "La descripción es obligatoria.";
    }
    if (!isEdit && !formData.skuBase.trim()) {
      newErrors.skuBase = "El SKU base es obligatorio.";
    }
    if (
      !isEdit &&
      (formData.precioBaseInicial === undefined ||
        !Number.isFinite(formData.precioBaseInicial) ||
        formData.precioBaseInicial <= 0)
    ) {
      newErrors.precioBaseInicial = "El precio base inicial debe ser mayor que cero.";
    }
    if (!formData.categoriaId) {
      newErrors.categoriaId = "Selecciona una categoría.";
    }
    if (!formData.marcaId) {
      newErrors.marcaId = "Selecciona una marca.";
    }
    if (!formData.tipoProductoId) {
      newErrors.tipoProductoId = "Selecciona un tipo de producto.";
    }
    if (initialProduct && formData.tipoProductoId !== initialProduct.typeId) {
      if (!canCorrectType || !productTypes.some(type => type.id === formData.tipoProductoId && type.activo)) {
        newErrors.tipoProductoId = "Selecciona un tipo de producto activo autorizado.";
      } else if (initialProduct.attributes.some(attribute =>
        !attributeSchema.some(schema => schema.caracteristicaId === attribute.caracteristicaId && schema.tipo === attribute.tipo),
      )) {
        newErrors.tipoProductoId = "El nuevo tipo es incompatible con los atributos guardados.";
      }
    }

    // Physical profile: if simple, any supplied dimension must be > 0
    if (!formData.tieneVariantes) {
      if (formData.pesoKg !== undefined && formData.pesoKg <= 0) {
        newErrors.pesoKg = "El peso debe ser mayor que cero.";
      }
      if (formData.largoCm !== undefined && formData.largoCm <= 0) {
        newErrors.largoCm = "El largo debe ser mayor que cero.";
      }
      if (formData.anchoCm !== undefined && formData.anchoCm <= 0) {
        newErrors.anchoCm = "El ancho debe ser mayor que cero.";
      }
      if (formData.altoCm !== undefined && formData.altoCm <= 0) {
        newErrors.altoCm = "El alto debe ser mayor que cero.";
      }
    }

    attributeSchema.filter((schema) => schema.tipo === "LISTA").forEach((schema) => {
      const valueId = formData.atributos[schema.caracteristicaId];
      const previous = initialProduct?.attributes.find((attribute) => attribute.caracteristicaId === schema.caracteristicaId);
      const needsConfirmation = previous?.tipo === "LISTA" && previous.valorId === undefined;
      if ((valueId !== undefined && valueId !== "") || needsConfirmation) {
        if (!schema.opciones?.some((option) => option.id === valueId)) {
          newErrors[`attr_${schema.caracteristicaId}`] = "Selecciona una opción vigente de Taxonomía para confirmar su identificador.";
        }
      }
    });

    setErrors(newErrors);
    const valid = Object.keys(newErrors).length === 0;
    if (!valid) setValidationAttempt((c) => c + 1);
    return valid;
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (submittingRef.current || submitting || writeOutcomeUnknown) return;
    if (!schemaConfirmed || loadingMasters) {
      const msg = schemaError ?? "Espera a que se confirme el esquema de Taxonomía antes de guardar.";
      setGeneralError(msg);
      setClassifiedError(classifyUiError(msg));
      return;
    }

    if (!validate()) return;

    submittingRef.current = true;
    setSubmitting(true);
    setGeneralError(null);
    setClassifiedError(null);

    // Format attributes
    const formattedAttributes: ProductAttributeValue[] = [];
    attributeSchema.forEach((schema) => {
      const val = formData.atributos[schema.caracteristicaId];
      if (val !== undefined && val !== "") {
        const option = schema.tipo === "LISTA" ? schema.opciones?.find((item) => item.id === val) : undefined;
        formattedAttributes.push({
          caracteristicaId: schema.caracteristicaId,
          nombre: schema.nombre,
          tipo: schema.tipo,
          valor: option ? option.valor : schema.tipo === "NUMERO" ? Number(val) : val,
          ...(option ? { valorId: option.id } : {}),
          unidad: schema.unidad,
        });
      }
    });
    // Preserve historical attributes not represented by the confirmed schema.
    // An empty valid schema does not authorize deleting existing product data.
    initialProduct?.attributes.forEach((attribute) => {
      if (!attributeSchema.some((schema) => schema.caracteristicaId === attribute.caracteristicaId)) {
        formattedAttributes.push({ ...attribute });
      }
    });

    const images: ProductImageRef[] =
      formData.imageId || formData.imageUrl.trim()
        ? [
            {
              ...(formData.imageId ? { imageId: formData.imageId } : {}),
              url: formData.imageUrl.trim(),
              principal: true,
              ...(formData.imageVerified !== undefined
                ? { verified: formData.imageVerified }
                : {}),
            },
          ]
        : [];

    const hasAnyPhysical =
      formData.pesoKg !== undefined ||
      formData.largoCm !== undefined ||
      formData.anchoCm !== undefined ||
      formData.altoCm !== undefined;

    const physicalProfile =
      !formData.tieneVariantes && hasAnyPhysical
        ? {
            pesoKg: formData.pesoKg,
            largoCm: formData.largoCm,
            anchoCm: formData.anchoCm,
            altoCm: formData.altoCm,
          }
        : null;

    try {
      if (isEdit && initialProduct) {
        if (initialProduct.catalogVersion === null) {
          throw new Error("Catálogo no publica una versión administrativa para este producto; la edición queda deshabilitada hasta disponer de esa versión.");
        }
        const payload: ProductUpdatePayload = {
          nombre: formData.nombre,
          descripcion: formData.descripcion,
          categoriaId: formData.categoriaId,
          marcaId: formData.marcaId,
          atributos: formattedAttributes,
          imagenes: images,
          perfilFisico: physicalProfile,
          catalogVersion: initialProduct.catalogVersion,
          ...(formData.tipoProductoId !== initialProduct.typeId
            ? { tipoProductoId: formData.tipoProductoId }
            : {}),
        };
        const updated = await catalogService.update(
          initialProduct.id,
          payload,
          scenario,
        );
        setSavedForm(formData);
        onSuccess?.(updated);
      } else {
        const payload: ProductCreatePayload = {
          nombre: formData.nombre,
          descripcion: formData.descripcion,
          categoriaId: formData.categoriaId,
          tipoProductoId: formData.tipoProductoId,
          marcaId: formData.marcaId,
          skuBase: formData.skuBase,
          tieneVariantes: formData.tieneVariantes,
          precioBaseInicial: formData.precioBaseInicial ?? 0,
          atributos: formattedAttributes,
          imagenes: images,
          perfilFisico: physicalProfile,
        };
        const created = mode === "api"
          ? await runCatalogCreateIntent(promotionSession?.snapshot().user?.id, `product:${payload.skuBase.trim()}`, () => catalogService.create(payload, scenario))
          : await catalogService.create(payload, scenario);
        setSavedForm(formData);
        onSuccess?.(created);
      }
    } catch (err) {
      if (err instanceof CatalogError) {
        if (err.kind === "write_unknown") setWriteOutcomeUnknown(true);
        if (err.kind === "duplicate_sku") {
          setErrors((prev) => ({
            ...prev,
            skuBase: err.message,
          }));
          setValidationAttempt((c) => c + 1);
        } else if (err.kind === "invalid_physical") {
          setGeneralError(err.message);
          setClassifiedError(classifyUiError(err));
        } else if (err.kind === "version_conflict") {
          const msg = "Conflicto de versión (409): Otro usuario modificó este producto. Conservamos tus cambios para que puedas revisarlos.";
          setGeneralError(msg);
          setClassifiedError(classifyUiError({ kind: "version_conflict", status: 409, message: msg }));
        } else if (err.kind === "active_rejected") {
          const msg = "La edición fue rechazada: el producto ACTIVO no puede perder sus requisitos de publicación.";
          setGeneralError(msg);
          setClassifiedError(classifyUiError({ kind: "active_rejected", status: 422, message: msg }));
        } else {
          setGeneralError(err.message);
          setClassifiedError(classifyUiError(err));
        }
      } else {
        const classified = classifyUiError(err, "Error inesperado al procesar la solicitud.");
        setGeneralError(classified.message);
        setClassifiedError(classified);
      }
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  return {
    formData,
    updateField,
    updateAttribute,
    errors,
    validationAttempt,
    generalError,
    classifiedError,
    submitting,
    isDirty,
    writeOutcomeUnknown,
    reconciledProductId,
    reconcileCreateBySku,
    categories,
    brands,
    productTypes,
    attributeSchema,
    schemaLoading,
    schemaError,
    schemaConfirmed,
    canCorrectType,
    retrySchema,
    loadingMasters,
    handleSubmit,
    isEdit,
  };
}
