import { DismissibleAlert as Alert } from "../../../components/shared/DismissibleAlert";
import { useEffect, useMemo, useRef, useState } from "react";
import {  Button, Group, NumberInput, Pagination, Select, Table, Text, TextInput, Textarea  } from "@mantine/core";
import { IconInfoCircle, IconTrash } from "@tabler/icons-react";
import { Link, useBlocker, useNavigate, useSearchParams } from "react-router-dom";
import { ConfirmDialog, FeedbackAlert, SectionCard } from "../../../components/shared";
import { compareComboPrice, formatMoney, toComparisonComponents, validateComposition } from "../services/comboRules";
import { RequestIdentity } from "../services/requestIdentity";
import { diffComboDraft, draftFromCombo, isDraftDirty, keepDraftAfterVersionConflict } from "../services/drafts";
import { ComboError, type Combo, type ComboDraft, type ProductDetail, type ProductSummary, type ProductSummaryPage, type SkuPrice } from "../types/combos";
import type { PendingComboCreate } from "../types/combos";
import { useCombosRuntime } from "../hooks/useCombosRuntime";
import classes from "../combos.module.css";

const emptyPrices: SkuPrice[] = [];
const PRODUCT_PAGE_SIZE = 20;

type SearchState =
  | { key: string; status: "loading" }
  | { key: string; status: "error"; message: string }
  | { key: string; status: "success"; result: ProductSummaryPage };
type ProductDetailState =
  | { key: string; status: "loading" }
  | { key: string; status: "error"; message: string }
  | { key: string; status: "success"; product: ProductDetail | null };
type PriceState =
  | { key: string; status: "loading" }
  | { key: string; status: "error"; message: string }
  | { key: string; status: "success"; prices: SkuPrice[] };

export function ComboEditor({ existing }: { existing?: Combo }) {
  const { combos, catalog, pricing, now } = useCombosRuntime();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const scenario = params.get("scenario") ?? undefined;
  const initialDraft = useMemo(() => draftFromCombo(existing), [existing]);
  const [draft, setDraft] = useState<ComboDraft>(initialDraft);
  const [baseline, setBaseline] = useState<ComboDraft>(initialDraft);
  const [expectedVersion, setExpectedVersion] = useState(existing?.version);
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState("");
  const [searchPage, setSearchPage] = useState(1);
  const [searchRetry, setSearchRetry] = useState(0);
  const [searchState, setSearchState] = useState<SearchState>({ key: "", status: "loading" });
  const [selectedProduct, setSelectedProduct] = useState<ProductSummary | null>(null);
  const [detailRetry, setDetailRetry] = useState(0);
  const [detailState, setDetailState] = useState<ProductDetailState>({ key: "", status: "loading" });
  const [selectedVariantSku, setSelectedVariantSku] = useState<string | null>(null);
  const [priceState, setPriceState] = useState<PriceState>({ key: "", status: "success", prices: emptyPrices });
  const [priceRetry, setPriceRetry] = useState(0);
  const [error, setError] = useState<{ title: string; message: string } | null>(null);
  const [componentError, setComponentError] = useState<string | null>(null);
  const [serverVersion, setServerVersion] = useState<Combo | null>(null);
  const [versionConflict, setVersionConflict] = useState(false);
  const [versionReadError, setVersionReadError] = useState<string | null>(null);
  const [confirmReplaceDraft, setConfirmReplaceDraft] = useState(false);
  const [confirmKeepDraft, setConfirmKeepDraft] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [pendingCreate, setPendingCreate] = useState<PendingComboCreate | null>(null);
  const [pendingReadError, setPendingReadError] = useState<string | null>(null);
  const [pendingReadComplete, setPendingReadComplete] = useState(Boolean(existing));
  const [recovering, setRecovering] = useState(false);
  const inFlight = useRef(false);
  const savingRef = useRef(false);
  const searchIdentity = useRef(new RequestIdentity());
  const detailIdentity = useRef(new RequestIdentity());
  const priceIdentity = useRef(new RequestIdentity());
  const versionIdentity = useRef(new RequestIdentity());
  const versionController = useRef<AbortController | null>(null);
  const nameInput = useRef<HTMLInputElement>(null);
  const keepDraftButton = useRef<HTMLButtonElement>(null);
  const replaceDraftButton = useRef<HTMLButtonElement>(null);
  const focusTarget = useRef<HTMLElement | null>(null);
  const skuKey = draft.components.map((item) => item.sku).join("|");
  const searchTerm = debouncedSearchQuery.trim();
  const searchKey = JSON.stringify([searchQuery, debouncedSearchQuery, searchPage, searchRetry]);
  const searchRequestKey = JSON.stringify([searchTerm, searchPage, searchRetry]);
  const selectedProductId = selectedProduct?.productId ?? "";
  const detailKey = JSON.stringify([selectedProductId, detailRetry]);
  const priceKey = JSON.stringify([skuKey, priceRetry]);

  const isDirty = isDraftDirty(draft, baseline);
  const isDirtyRef = useRef(isDirty);
  isDirtyRef.current = isDirty;

  // COM-04: guard in-app navigation (menu, breadcrumbs, Cancel, internal links)
  // while the draft is dirty and no save is in progress.
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      isDirtyRef.current &&
      !savingRef.current &&
      currentLocation.pathname !== nextLocation.pathname,
  );

  useEffect(() => {
    if (confirmKeepDraft || confirmReplaceDraft || blocker.state === "blocked") return;
    const target = focusTarget.current;
    focusTarget.current = null;
    const frame = requestAnimationFrame(() => {
      if (target?.isConnected) target.focus();
      else nameInput.current?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [blocker.state, confirmKeepDraft, confirmReplaceDraft]);

  useEffect(() => {
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      if (isDirtyRef.current && !savingRef.current) event.preventDefault();
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, []);

  useEffect(() => {
    if (existing) return;
    let active = true;
    void combos.getPendingCreate().then((pending) => {
      if (!active) return;
      setPendingCreate(pending);
      setPendingReadError(null);
      setPendingReadComplete(true);
    }).catch((reason: unknown) => {
      if (!active) return;
      setPendingReadError(reason instanceof Error ? reason.message : "No se pudo verificar la creación anterior.");
      setPendingReadComplete(false);
    });
    return () => { active = false; };
  }, [combos, existing]);

  useEffect(() => {
    const requests = versionIdentity.current;
    return () => {
      versionController.current?.abort();
      requests.invalidate();
    };
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearchQuery(searchQuery), 250);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  useEffect(() => {
    const controller = new AbortController();
    const requests = searchIdentity.current;
    const requestId = requests.begin();
    if (searchQuery !== debouncedSearchQuery) {
      return () => {
        controller.abort();
        requests.invalidate();
      };
    }
    void catalog.listProducts(searchTerm, searchPage, PRODUCT_PAGE_SIZE, controller.signal).then((result) => {
      if (requests.isCurrent(requestId, controller.signal)) setSearchState({ key: searchRequestKey, status: "success", result });
    }).catch((reason: unknown) => {
      if (requests.isCurrent(requestId, controller.signal)) {
        setSearchState({ key: searchRequestKey, status: "error", message: reason instanceof Error ? reason.message : "No se pudieron consultar los productos." });
      }
    });
    return () => {
      controller.abort();
      requests.invalidate();
    };
  }, [catalog, searchQuery, debouncedSearchQuery, searchTerm, searchRequestKey, searchPage]);

  useEffect(() => {
    if (!selectedProduct?.hasVariants) return;
    const controller = new AbortController();
    const requests = detailIdentity.current;
    const requestId = requests.begin();
    const productId = selectedProduct.productId;
    void catalog.getProduct(productId, controller.signal).then((product) => {
      if (requests.isCurrent(requestId, controller.signal)) setDetailState({ key: detailKey, status: "success", product });
    }).catch((reason: unknown) => {
      if (requests.isCurrent(requestId, controller.signal)) {
        setDetailState({ key: detailKey, status: "error", message: reason instanceof Error ? reason.message : "No se pudieron consultar las variantes." });
      }
    });
    return () => {
      controller.abort();
      requests.invalidate();
    };
  }, [catalog, detailKey, selectedProduct]);

  useEffect(() => {
    if (!skuKey) return;
    const controller = new AbortController();
    const requests = priceIdentity.current;
    const requestId = requests.begin();
    const skus = skuKey.split("|");
    void pricing.readCurrent(skus, controller.signal).then((prices) => {
      if (requests.isCurrent(requestId, controller.signal)) {
        setPriceState(prices.length === skus.length
          ? { key: priceKey, status: "success", prices }
          : { key: priceKey, status: "error", message: "No se confirmó el precio vigente de todos los SKU." });
      }
    }).catch((reason: unknown) => {
      if (requests.isCurrent(requestId, controller.signal)) {
        setPriceState({ key: priceKey, status: "error", message: reason instanceof Error ? reason.message : "Pricing no está disponible." });
      }
    });
    return () => {
      controller.abort();
      requests.invalidate();
    };
  }, [priceKey, pricing, skuKey]);

  const currentSearch = searchQuery === debouncedSearchQuery && searchState.key === searchRequestKey ? searchState : { key: searchKey, status: "loading" as const };
  const currentDetail: ProductDetailState = !selectedProduct?.hasVariants
    ? { key: detailKey, status: "success", product: null }
    : detailState.key === detailKey ? detailState : { key: detailKey, status: "loading" };
  const currentPrice: PriceState = !skuKey
    ? { key: priceKey, status: "success", prices: emptyPrices }
    : priceState.key === priceKey ? priceState : { key: priceKey, status: "loading" };
  const prices = currentPrice.status === "success" ? currentPrice.prices : emptyPrices;
  const pricingError = currentPrice.status === "error" ? currentPrice.message : null;
  const comparisonComponents = useMemo(() => toComparisonComponents(draft.components, prices, now()), [draft.components, prices, now]);
  const comparison = useMemo(() => compareComboPrice(comparisonComponents, draft.price, scenario === "pricing-unavailable" ? [] : prices, now()), [comparisonComponents, draft.price, prices, scenario, now]);
  const compositionErrors = validateComposition(draft);
  const nameError = draft.name.trim() ? null : "Ingresa el nombre del combo.";
  const canSave = !submitting && !recovering && pendingReadComplete && !pendingCreate && !pendingReadError && !versionConflict && !nameError && compositionErrors.length === 0 && currentPrice.status === "success" && comparison.status === "ready" && comparison.valid;
  const pageProducts = currentSearch.status === "success" ? currentSearch.result.items : [];
  const productOptions = [...pageProducts, ...(selectedProduct && !pageProducts.some((item) => item.productId === selectedProduct.productId) ? [selectedProduct] : [])]
    .filter((product) => product.active)
    .map((product) => ({ value: product.productId, label: product.name, disabled: product.isCombo }));
  const variantOptions = currentDetail.status === "success" ? currentDetail.product?.variants.filter((variant) => variant.active).map((variant) => ({ value: variant.sku, label: variant.label })) ?? [] : [];
  const diffRows = versionConflict && serverVersion ? diffComboDraft(draft, serverVersion) : [];

  function selectProduct(productId: string | null) {
    const product = (currentSearch.status === "success"
      ? currentSearch.result.items.find((item) => item.productId === productId)
      : undefined) ?? (selectedProduct?.productId === productId ? selectedProduct : null);
    if (product?.isCombo) return;
    setSelectedProduct(product);
    setSelectedVariantSku(null);
  }

  function addSelectedSku() {
    if (!selectedProduct || selectedProduct.isCombo) return;
    const productDetail = currentDetail.status === "success" ? currentDetail.product : null;
    const sku = selectedProduct.hasVariants
      ? productDetail?.variants.find((variant) => variant.sku === selectedVariantSku && variant.active)?.sku ?? null
      : selectedProduct.baseSku;
    if (!sku) return;
    if (draft.components.some((item) => item.sku === sku)) {
      setComponentError("Este SKU ya está incluido. Cada SKU debe aparecer una sola vez en el combo.");
      return;
    }
    setComponentError(null);
    setDraft((current) => ({ ...current, components: [...current.components, { sku, productName: selectedProduct.name, quantity: 1 }] }));
    setSelectedProduct(null);
    setSelectedVariantSku(null);
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSave || inFlight.current || comparison.status !== "ready" || comparison.comboMinor === null) return;
    inFlight.current = true;
    savingRef.current = true;
    setSubmitting(true);
    setError(null);
    try {
      const payload = {
        name: draft.name.trim(),
        description: draft.description.trim() || null,
        components: draft.components.map(({ sku, quantity }) => ({ sku, quantity })),
        priceMinor: comparison.comboMinor,
        ...(existing ? { version: expectedVersion } : {}),
      };
      const saved = existing
        ? await combos.update(existing.id, payload, scenario)
        : await combos.create(payload, scenario);
      // Saved: allow navigation to the detail page without the dirty guard.
      setBaseline(draft);
      navigate(`/combos/${saved.id}`, { replace: true });
    } catch (reason) {
      savingRef.current = false;
      if (reason instanceof ComboError && reason.kind === "version_conflict") {
        const conflict = keepDraftAfterVersionConflict(draft, reason.currentVersion);
        setDraft(conflict.draft);
        setVersionConflict(true);
        setServerVersion(conflict.currentVersion ?? null);
        setVersionReadError(null);
        setError({ title: "Hay cambios en el servidor", message: "Tu borrador local se conserva. Compara la versión vigente y elige cómo reconciliar antes de volver a guardar." });
        void consultCurrentVersion();
      } else if (reason instanceof ComboError && reason.kind === "price_invalid") {
        setError({ title: "No se pudo guardar el precio", message: `${reason.message} Se conservaron los datos ingresados.` });
      } else {
        setError({ title: "No se pudo guardar el combo", message: reason instanceof Error ? reason.message : "Revisa los datos e intenta nuevamente." });
      }
    } finally {
      inFlight.current = false;
      setSubmitting(false);
    }
  }

  async function recoverPreviousCreate() {
    if (recovering || !pendingCreate || pendingReadError) return;
    setRecovering(true);
    setError(null);
    try {
      const recovered = await combos.recoverPendingCreate();
      savingRef.current = true;
      navigate(`/combos/${recovered.id}`, { replace: true });
    } catch (reason) {
      setError({ title: "No se pudo recuperar la creación anterior", message: reason instanceof Error ? reason.message : "El resultado sigue sin poder confirmarse. La intención se conserva; puedes volver a conciliarla." });
      const latest = await combos.getPendingCreate().catch(() => pendingCreate);
      setPendingCreate(latest);
    } finally { setRecovering(false); }
  }

  async function consultCurrentVersion() {
    if (!existing) return;
    versionController.current?.abort();
    const controller = new AbortController();
    versionController.current = controller;
    const requests = versionIdentity.current;
    const requestId = requests.begin();
    setVersionReadError(null);
    try {
      const current = await combos.getById(existing.id, controller.signal);
      if (!requests.isCurrent(requestId, controller.signal)) return;
      if (current) setServerVersion(current);
      else setVersionReadError("El combo ya no está disponible para consultar.");
    } catch (reason) {
      if (requests.isCurrent(requestId, controller.signal)) {
        setVersionReadError(reason instanceof Error ? reason.message : "No se pudo consultar la versión actual.");
      }
    }
  }

  // COM-05 Action A: load the current server version and discard the draft.
  function loadServerVersion() {
    if (!serverVersion) return;
    const next = draftFromCombo(serverVersion);
    setDraft(next);
    setBaseline(next);
    setExpectedVersion(serverVersion.version);
    setVersionConflict(false);
    setServerVersion(null);
    setVersionReadError(null);
    setError(null);
    setConfirmReplaceDraft(false);
    savingRef.current = false;
  }

  // COM-05 Action B: keep the local draft, adopt the server version only after
  // the explicit confirmation, then let the user save again with optimistic
  // version control.
  function keepDraftAndReconcile() {
    if (!serverVersion) return;
    setExpectedVersion(serverVersion.version);
    setVersionConflict(false);
    setServerVersion(null);
    setVersionReadError(null);
    setError(null);
    setConfirmKeepDraft(false);
    savingRef.current = false;
  }

  return <form onSubmit={submit} className={classes.editor}>
    {pendingReadError && <FeedbackAlert semantic="error" title="Creación bloqueada por una intención previa">{pendingReadError}</FeedbackAlert>}
    {!pendingReadComplete && !pendingReadError && <Text role="status">Verificando creaciones pendientes…</Text>}
    {pendingCreate && <Alert color="yellow" title="Hay una creación anterior sin conciliar" role="alert">
      <Text size="sm">Intención: <strong>{pendingCreate.name}</strong>. Componentes: {pendingCreate.componentSkus.join(", ")}. Clave de idempotencia: {pendingCreate.idempotencyKey}.{pendingCreate.comboId ? ` Combo confirmado: ${pendingCreate.comboId}. Se consultará su detalle sin enviar otro POST.` : " El resultado de la solicitud es incierto; se conservarán exactamente el cuerpo y la clave originales."}</Text>
      <Button type="button" mt="sm" loading={recovering} disabled={recovering} onClick={() => void recoverPreviousCreate()}>Recuperar creación anterior</Button>
    </Alert>}
    {error && <FeedbackAlert semantic="error" title={error.title} actions={error.title === "Hay cambios en el servidor" ? <Button type="button" variant="outline" onClick={() => void consultCurrentVersion()}>Consultar versión actual</Button> : undefined}>{error.message}</FeedbackAlert>}
    {versionReadError && <FeedbackAlert semantic="warning" title="No se pudo consultar la versión actual" actions={<Button type="button" variant="outline" onClick={() => void consultCurrentVersion()}>Reintentar</Button>}>{versionReadError}</FeedbackAlert>}

    {versionConflict && <SectionCard title="Conflicto de versión" description="El servidor tiene una versión más reciente. El guardado permanece deshabilitado hasta que elijas una reconciliación.">
      {serverVersion ? <>
        <Table.ScrollContainer minWidth={560}><Table><Table.Thead><Table.Tr><Table.Th>Campo</Table.Th><Table.Th>Versión en servidor (v{serverVersion.version})</Table.Th><Table.Th>Tu borrador</Table.Th></Table.Tr></Table.Thead><Table.Tbody>{diffRows.map((row) => <Table.Tr key={row.field}><Table.Td><Text fw={row.changed ? 600 : 400}>{row.field}</Text></Table.Td><Table.Td><Text size="sm">{row.server}</Text></Table.Td><Table.Td><Text size="sm" c={row.changed ? "orange" : undefined}>{row.draft}</Text></Table.Td></Table.Tr>)}</Table.Tbody></Table></Table.ScrollContainer>
        <Group justify="flex-end" mt="md" gap="sm">
          <Button ref={keepDraftButton} type="button" variant="outline" onClick={() => { focusTarget.current = keepDraftButton.current; setConfirmKeepDraft(true); }}>Conservar borrador y reconciliar</Button>
          <Button ref={replaceDraftButton} type="button" color="danger" onClick={() => { focusTarget.current = replaceDraftButton.current; setConfirmReplaceDraft(true); }}>Cargar versión del servidor</Button>
        </Group>
      </> : <Group justify="flex-end"><Button type="button" variant="outline" onClick={() => void consultCurrentVersion()}>Consultar versión vigente</Button></Group>}
    </SectionCard>}

    <SectionCard title="Datos generales" description="Define la identidad comercial de esta composición.">
      <TextInput ref={nameInput} label="Nombre" value={draft.name} onChange={(event) => { const name = event.currentTarget.value; setDraft((current) => ({ ...current, name })); }} error={nameError} maxLength={120} required />
      <Textarea label="Descripción" value={draft.description} onChange={(event) => { const description = event.currentTarget.value; setDraft((current) => ({ ...current, description })); }} minRows={3} maxLength={500} />
    </SectionCard>

    <SectionCard title="Componentes" description="Busca productos activos y resuelve cada componente al SKU vendible publicado.">
      {currentSearch.status === "error" && <FeedbackAlert semantic="error" title="No se pudo consultar el catálogo" actions={<Button type="button" variant="outline" onClick={() => setSearchRetry((value) => value + 1)}>Reintentar búsqueda</Button>}>{currentSearch.message} Los componentes ya seleccionados se conservan.</FeedbackAlert>}
      {currentSearch.status === "success" && currentSearch.result.total === 0 && <Alert dismissBehavior="dismiss" icon={<IconInfoCircle size={18} />} color="gray" title="No hay productos activos">Prueba con otro nombre o revisa el catálogo.</Alert>}
      <Group align="flex-end" wrap="wrap">
        <Select className={classes.productSelect} label="Producto" placeholder="Busca producto activo" searchable data={productOptions} value={selectedProduct?.productId ?? null} searchValue={searchQuery} onSearchChange={(value) => { setSearchPage(1); setSearchQuery(value); }} onChange={selectProduct} nothingFoundMessage={currentSearch.status === "loading" ? "Buscando productos…" : "No hay productos con ese término en esta página."} />
        {selectedProduct?.hasVariants && <Select className={classes.productSelect} label="Variante / SKU" placeholder={currentDetail.status === "loading" ? "Consultando variantes…" : "Elige una variante"} data={variantOptions} value={selectedVariantSku} onChange={setSelectedVariantSku} disabled={currentDetail.status !== "success"} />}
        <Button type="button" variant="outline" disabled={!selectedProduct || (selectedProduct.hasVariants && (currentDetail.status !== "success" || !selectedVariantSku))} onClick={addSelectedSku}>Agregar componente</Button>
        {componentError && <FeedbackAlert semantic="error" title="SKU ya agregado">{componentError}</FeedbackAlert>}
      </Group>
      {currentSearch.status === "success" && currentSearch.result.total > PRODUCT_PAGE_SIZE && <Group justify="space-between" mt="sm"><Text size="sm" c="dimmed">{currentSearch.result.total} productos activos · página {searchPage} de {Math.ceil(currentSearch.result.total / PRODUCT_PAGE_SIZE)}</Text><Pagination value={searchPage} total={Math.ceil(currentSearch.result.total / PRODUCT_PAGE_SIZE)} onChange={setSearchPage} size="sm" /></Group>}
      {currentDetail.status === "error" && <FeedbackAlert semantic="error" title="No se pudieron consultar las variantes" actions={<Button type="button" variant="outline" onClick={() => setDetailRetry((value) => value + 1)}>Reintentar variantes</Button>}>{currentDetail.message} Los componentes que ya agregaste siguen en el borrador.</FeedbackAlert>}
      {selectedProduct?.hasVariants && currentDetail.status === "success" && variantOptions.length === 0 && <Alert dismissBehavior="dismiss" icon={<IconInfoCircle size={18} />} color="gray" title="No hay variantes activas">Este producto no tiene SKU que se puedan seleccionar actualmente.</Alert>}
      {compositionErrors.length > 0 && <Text size="sm" c="dimmed">{compositionErrors[0]}</Text>}
      {draft.components.length === 0 ? <Alert dismissBehavior="dismiss" icon={<IconInfoCircle size={18} />} color="blue" title="Aún no hay componentes">El combo requiere al menos dos SKU directos y distintos.</Alert> : <Table.ScrollContainer minWidth={760}><Table highlightOnHover><Table.Thead><Table.Tr><Table.Th>Producto / SKU</Table.Th><Table.Th>Cantidad</Table.Th><Table.Th>Precio regular</Table.Th><Table.Th>Precio público vigente</Table.Th><Table.Th>Subtotal regular</Table.Th><Table.Th aria-label="Acciones" /></Table.Tr></Table.Thead><Table.Tbody>{comparisonComponents.map((component, index) => <Table.Tr key={component.sku}><Table.Td><Text fw={500}>{component.productName}</Text><Text size="sm" c="dimmed">{component.sku}</Text></Table.Td><Table.Td><NumberInput aria-label={`Cantidad de ${component.productName}`} min={1} step={1} decimalScale={0} value={component.quantity} onChange={(value) => setDraft((current) => ({ ...current, components: current.components.map((item, itemIndex) => itemIndex === index ? { ...item, quantity: typeof value === "number" ? value : 0 } : item) }))} w={110} /></Table.Td><Table.Td>{formatMoney(component.regularUnitMinor)}</Table.Td><Table.Td>{formatMoney(component.publicUnitMinor)}</Table.Td><Table.Td>{component.regularUnitMinor === null ? "No disponible" : formatMoney(component.regularUnitMinor * component.quantity)}</Table.Td><Table.Td><Button type="button" aria-label={`Quitar ${component.productName}`} variant="subtle" color="danger" onClick={() => setDraft((current) => ({ ...current, components: current.components.filter((_, itemIndex) => itemIndex !== index) }))}><IconTrash size={18} /></Button></Table.Td></Table.Tr>)}</Table.Tbody></Table></Table.ScrollContainer>}
    </SectionCard>

    <SectionCard title="Precio del combo" description="La comparación es preventiva; Combos conserva la validación final.">
      <TextInput label="Precio del combo (PEN)" inputMode="decimal" value={draft.price} onChange={(event) => { const price = event.currentTarget.value; setDraft((current) => ({ ...current, price })); }} placeholder="0.00" error={comparison.status === "ready" ? comparison.reason : undefined} />
      <div className={classes.comparison} role="region" aria-label="Comparación económica">
        <div><Text size="sm" c="dimmed">Suma regular</Text><Text fw={600}>{comparison.status === "ready" ? formatMoney(comparison.regularMinor) : "No disponible"}</Text></div>
        <div><Text size="sm" c="dimmed">Suma pública vigente</Text><Text fw={600}>{comparison.status === "ready" ? formatMoney(comparison.publicMinor) : "No disponible"}</Text></div>
        <div><Text size="sm" c="dimmed">Precio del combo</Text><Text fw={600}>{comparison.status === "ready" ? formatMoney(comparison.comboMinor) : "Ingresa un precio"}</Text></div>
      </div>
      {currentPrice.status === "loading" && <Text size="sm" role="status">Consultando precios vigentes…</Text>}
      {pricingError && <FeedbackAlert semantic="warning" title="No se pudo validar la comparación" actions={<Button type="button" variant="outline" onClick={() => setPriceRetry((value) => value + 1)}>Reintentar precios</Button>}>{pricingError} No se puede confirmar que el precio sea válido hasta que Pricing responda.</FeedbackAlert>}
      {comparison.status === "unavailable" && !pricingError && <FeedbackAlert semantic="warning" title="Comparación no disponible">{comparison.reason} No se puede confirmar que el precio sea válido hasta que Pricing responda.</FeedbackAlert>}
      {comparison.status === "ready" && comparison.valid && <FeedbackAlert semantic="success" title="Precio con beneficio económico">El precio es menor que las sumas regular y pública vigente para los componentes seleccionados.</FeedbackAlert>}
      <Text size="xs" c="dimmed">Referencia pública global vigente, sin canal. Una oferta efectiva vigente prevalece sobre el precio regular; si no existe, se usa el precio regular.</Text>
    </SectionCard>

    <Group justify="flex-end">
      <Button component={Link} to={existing ? `/combos/${existing.id}` : "/combos"} variant="outline">Cancelar</Button>
      <Button type="submit" loading={submitting} disabled={!canSave}>{existing ? "Guardar cambios" : "Crear combo"}</Button>
    </Group>

    <ConfirmDialog opened={confirmReplaceDraft} title="Cargar versión del servidor" confirmLabel="Descartar borrador y cargar" destructive returnFocus={false} onCancel={() => { focusTarget.current = replaceDraftButton.current; setConfirmReplaceDraft(false); }} onConfirm={() => { focusTarget.current = nameInput.current; loadServerVersion(); }}>
      <Text>Se descartará tu borrador local y se reemplazarán el nombre, descripción, componentes, cantidades y precio por la versión {serverVersion?.version} del servidor. Esta acción no guarda cambios hasta que pulses Guardar.</Text>
    </ConfirmDialog>
    <ConfirmDialog opened={confirmKeepDraft} title="Conservar borrador y reconciliar" confirmLabel="Conservar borrador" returnFocus={false} onCancel={() => { focusTarget.current = keepDraftButton.current; setConfirmKeepDraft(false); }} onConfirm={() => { focusTarget.current = nameInput.current; keepDraftAndReconcile(); }}>
      <Text>Se conservarán tus valores locales y se adoptará la versión {serverVersion?.version} como versión esperada. Al guardar se revalidarán la elegibilidad, los precios y las reglas económicas; si el servidor vuelve a cambiar, verás el conflicto otra vez.</Text>
    </ConfirmDialog>
    <ConfirmDialog opened={blocker.state === "blocked"} title="Descartar cambios sin guardar" confirmLabel="Descartar y salir" destructive returnFocus={false} onCancel={() => { focusTarget.current = nameInput.current; blocker.reset?.(); }} onConfirm={() => { isDirtyRef.current = false; savingRef.current = true; blocker.proceed?.(); }}>
      <Text>Tienes cambios sin guardar en este combo. Si sales ahora se perderán.</Text>
    </ConfirmDialog>
  </form>;
}
