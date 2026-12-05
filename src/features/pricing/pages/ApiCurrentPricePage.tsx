import { useState } from "react";
import { Button, Group, Select, Stack, Text } from "@mantine/core";
import { Link, useSearchParams } from "react-router-dom";
import { EmptyState, FeedbackAlert, PageSkeleton } from "../../../components/shared";
import { usePricingRead } from "../hooks/usePricingRequest";
import { priceChannelLabel } from "../services/pricePresentation";
import type { PricingCatalogSelection, PricingProductOption, PriceChannel, PriceTarget } from "../services/pricingRepository";
import { PricingPageFrame } from "../components/PricingPageFrame";
import { CurrentPriceResult } from "../components/CurrentPriceResult";

const channels: PriceChannel[] = ["global", "retail", "marketplace", "chatbot", "ventas"];
type ProductPage = Awaited<ReturnType<PricingCatalogSelection["products"]>>;

export function ApiCurrentPricePage({ selection }: { selection: PricingCatalogSelection }) {
  const [params] = useSearchParams();
  const [retry, setRetry] = useState(0);
  const { state } = usePricingRead("pricing-products:1:" + retry, signal => selection.products(1, signal));
  return (
    <PricingPageFrame
      title="Gestión de precios"
      description="Consulta los precios vigentes de productos y variantes (SKU)."
      requiresTarget={false}
      actions={<Button component={Link} to={"/precios/importar?" + params} variant="outline">Cargas de precios</Button>}
    >
      {state.status === "loading" && (
        <PageSkeleton variant="price-target" withHeader={false} label="Cargando productos…" />
      )}
      {state.status === "error" && (
        <FeedbackAlert semantic="error" title="Selección no disponible" actions={
          <Button variant="outline" onClick={() => setRetry(value => value + 1)}>Volver a cargar productos</Button>
        }>{state.message}</FeedbackAlert>
      )}
      {state.status === "success" && <PriceSelection selection={selection} firstPage={state.result} />}
    </PricingPageFrame>
  );
}

function PriceSelection({ selection, firstPage }: {
  selection: PricingCatalogSelection;
  firstPage: ProductPage;
}) {
  const [params, setParams] = useSearchParams();
  const [page, setPage] = useState(1);
  const [pageRetry, setPageRetry] = useState(0);
  const [targetRetry, setTargetRetry] = useState(0);
  const [revision, setRevision] = useState(0);
  const [applied, setApplied] = useState<PriceTarget>();
  const { state: laterPage } = usePricingRead("pricing-products:" + page + ":" + pageRetry,
    signal => selection.products(page, signal), undefined, page > 1);
  const productPage = page === 1 ? firstPage : laterPage.status === "success" ? laterPage.result : undefined;

  const targetId = params.get("target");
  const known = targetId
    ? (applied?.id === targetId ? applied : firstPage.items.find(option => option.target.id === targetId)?.target)
    : firstPage.items[0]?.target;
  const { state: direct } = usePricingRead("pricing-target:" + targetId + ":" + targetRetry,
    signal => selection.resolve(targetId!, signal), undefined, Boolean(targetId && !known));
  const target = known ?? (targetId && direct.status === "success" ? direct.result : null);
  const requestedChannel = params.get("channel") as PriceChannel;
  const channel = channels.includes(requestedChannel) ? requestedChannel : "global";
  const apply = (next: PriceTarget, nextChannel: PriceChannel) => {
    if (next.id === target?.id && nextChannel === channel) {
      setRevision(value => value + 1);
      return;
    }
    setApplied(next);
    const nextParams = new URLSearchParams(params);
    nextParams.set("target", next.id);
    nextParams.set("channel", nextChannel);
    setParams(nextParams);
  };

  if (targetId && !known && direct.status === "loading") {
    return <PageSkeleton variant="price-target" withHeader={false} label="Verificando el producto o SKU…" />;
  }
  return (
    <Stack gap="lg">
      {targetId && !known && direct.status === "error" && (
        <FeedbackAlert semantic="error" title="Objetivo no disponible" actions={
          <Button variant="outline" onClick={() => setTargetRetry(value => value + 1)}>Volver a verificar</Button>
        }>{direct.message}</FeedbackAlert>
      )}
      <PriceSelectionForm
        key={target?.id + ":" + channel}
        selection={selection}
        products={productPage?.items ?? []}
        initialProduct={firstPage.items.find(option => option.target.id === target?.productId)}
        target={target}
        channel={channel}
        onApply={apply}
      />
      <Group>
        <Button variant="default" disabled={page === 1} onClick={() => setPage(value => value - 1)}>Productos anteriores</Button>
        <Button variant="default" disabled={!productPage?.hasNext} onClick={() => setPage(value => value + 1)}>Siguientes productos</Button>
        {page > 1 && laterPage.status === "loading" && <Text size="sm" role="status">Cargando productos…</Text>}
      </Group>
      {page > 1 && laterPage.status === "error" && (
        <FeedbackAlert semantic="error" title="Página no disponible" actions={
          <Button variant="outline" onClick={() => setPageRetry(value => value + 1)}>Volver a cargar página</Button>
        }>{laterPage.message}</FeedbackAlert>
      )}
      {target ? (
        <CurrentPriceResult query={{ targetId: target.id, channel }} target={target} revision={revision}
          onRetry={() => setRevision(value => value + 1)} />
      ) : <EmptyState title="Selecciona un objetivo válido" description="Selecciona un producto o SKU disponible en Catálogo." />}
    </Stack>
  );
}

function PriceSelectionForm({ selection, products, initialProduct, target, channel, onApply }: {
  selection: PricingCatalogSelection;
  products: PricingProductOption[];
  initialProduct?: PricingProductOption;
  target: PriceTarget | null;
  channel: PriceChannel;
  onApply: (target: PriceTarget, channel: PriceChannel) => void;
}) {
  const [product, setProduct] = useState<PricingProductOption | undefined>(() => initialProduct ?? (target ? {
    target: target.kind === "product" ? target : {
      id: target.productId, productId: target.productId, label: target.productName ?? target.label, kind: "product",
    },
    hasVariants: target.kind === "variant" || target.hasVariants === true,
  } : undefined));
  const [variant, setVariant] = useState(target?.kind === "variant" ? target : undefined);
  const [draftChannel, setDraftChannel] = useState(channel);
  const [showVariants, setShowVariants] = useState(false);
  const [variantRetry, setVariantRetry] = useState(0);
  const { state } = usePricingRead("pricing-variants:" + product?.target.id + ":" + variantRetry,
    signal => selection.variants(product!.target, signal), undefined, Boolean(product?.hasVariants && showVariants));
  const productList = product && !products.some(option => option.target.id === product.target.id) ? [product, ...products] : products;
  const variants = state.status === "success" ? state.result : [];
  const variantList = variant && !variants.some(option => option.id === variant.id) ? [variant, ...variants] : variants;
  const draft = variant ?? product?.target;
  return (
    <Stack gap="sm">
      <Group align="flex-end">
        <Select label="Producto" searchable allowDeselect={false} value={product?.target.id ?? null}
          data={productList.map(option => ({ value: option.target.id, label: option.target.label }))}
          onChange={value => {
            setProduct(productList.find(option => option.target.id === value));
            setVariant(undefined);
            setShowVariants(false);
          }} />
        <Select label="Variante (SKU)" searchable clearable disabled={!product?.hasVariants}
          value={variant?.id ?? null} data={variantList.map(option => ({ value: option.id, label: option.label }))}
          nothingFoundMessage={state.status === "loading" ? "Cargando variantes…" : "Sin variantes disponibles"}
          onDropdownOpen={() => setShowVariants(true)}
          onChange={value => {
            const next = variantList.find(option => option.id === value);
            setVariant(next?.kind === "variant" ? next : undefined);
          }} />
        <Select label="Canal de consulta" allowDeselect={false} value={draftChannel}
          data={channels.map(value => ({ value, label: priceChannelLabel(value) }))}
          onChange={value => { if (value && channels.includes(value as PriceChannel)) setDraftChannel(value as PriceChannel); }} />
        <Button disabled={!draft} onClick={() => { if (draft) onApply(draft, draftChannel); }}>Consultar</Button>
      </Group>
      {showVariants && state.status === "error" && (
        <FeedbackAlert semantic="error" title="Variantes no disponibles" actions={
          <Button variant="outline" onClick={() => setVariantRetry(value => value + 1)}>Volver a cargar variantes</Button>
        }>{state.message}</FeedbackAlert>
      )}
    </Stack>
  );
}
