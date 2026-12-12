import { useCallback, useState } from "react";
import { Link, useNavigate, useOutletContext } from "react-router-dom";
import { Button, Checkbox, Group, Select, Stack, Text } from "@mantine/core";
import {
  EmptyState,
  FeedbackAlert,
  PageHeader,
  SearchField,
  SectionCard,
} from "../../../components/shared";
import { CampaignScope } from "../components/CampaignScope";
import { PromotionDataNotice } from "../components/PromotionDataNotice";
import { useAdministrationRead } from "../hooks/useAdministrationRead";
import { usePromotionServices } from "../hooks/usePromotionServices";
import {
  activeProductIdsOf,
  applyAllActiveProducts,
  areAllActiveProductsSelected,
} from "../services/campaignScopeSelection";
import type { CampaignEditorContext } from "./CampaignEditorLayout";
export function CampaignScopePage() {
  const { form, products, catalogError, catalogLoading, root, suffix, retryCatalog } =
    useOutletContext<CampaignEditorContext>();
  const [selection, setSelection] = useState(() => ({
    productIds: [...form.draft.productIds],
    skus: [...form.draft.skus],
  }));
  const [search, setSearch] = useState("");
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [categoryRetry, setCategoryRetry] = useState(0);
  const [error, setError] = useState<string>();
  const navigate = useNavigate();
  const { services: { catalog }, revision } = usePromotionServices();
  const readCategories = useCallback((signal: AbortSignal) => catalog.categories(signal), [catalog]);
  const categories = useAdministrationRead(`categories:${revision}:${categoryRetry}`, readCategories);
  const activeCategoryIds = new Set(products.filter((item) => item.active).map((item) => item.categoryId));
  const categoryOptions = categories.status === "success"
    ? categories.result
        .filter((item) => item.active && activeCategoryIds.has(item.id))
        .map((item) => ({ value: item.id, label: item.name }))
    : [];
  const scopeProducts = categoryId ? products.filter((item) => item.categoryId === categoryId) : products;
  const activeProductIds = activeProductIdsOf(scopeProducts);
  const allActiveProductsSelected = areAllActiveProductsSelected(
    selection.productIds,
    scopeProducts,
  );
  const toggle = (
    type: "productIds" | "skus",
    value: string,
    checked: boolean,
  ) =>
    setSelection((current) => ({
      ...current,
      [type]: checked
        ? [...new Set([...current[type], value])]
        : current[type].filter((item) => item !== value),
    }));
  const filtered = scopeProducts.filter((item) =>
    item.active && `${item.name} ${item.skus.map((sku) => sku.sku).join(" ")}`
      .toLocaleLowerCase("es")
      .includes(search.toLocaleLowerCase("es")),
  );
  const historicalProducts = selection.productIds.filter(
    id => !products.find(item => item.id === id)?.active,
  );
  const historicalSkus = selection.skus.filter(
    sku => !products.some(item => item.active && item.skus.some(choice => choice.sku === sku && choice.active)),
  );
  return (
    <>
      <PageHeader
        title="Seleccionar alcance"
        description="Productos completos y SKU específicos conservan su identidad al volver al formulario."
      />
      <Stack gap="lg">
        <PromotionDataNotice kind="campaign-scope" />
        <Group grow align="start" gap="md">
          <SearchField label="Buscar productos" value={search} onChange={setSearch} />
          <Select
            label="Categoría"
            placeholder={categories.status === "loading" ? "Cargando categorías…" : "Todas las categorías"}
            data={categoryOptions}
            value={categoryId}
            onChange={setCategoryId}
            disabled={!categoryOptions.length && categoryId === null}
            searchable
            clearable
            clearButtonProps={{ "aria-label": "Quitar filtro de categoría" }}
            nothingFoundMessage="Sin categorías con ese nombre"
          />
        </Group>
        {categories.status === "error" && (
          <FeedbackAlert
            semantic="warning"
            title="Categorías no disponibles"
            actions={<Button variant="outline" onClick={() => setCategoryRetry((value) => value + 1)}>Volver a consultar categorías</Button>}
          >
            Puedes seguir seleccionando productos y SKU.
          </FeedbackAlert>
        )}
        <Group gap="sm" wrap="wrap">
          <Button
            type="button"
            variant="outline"
            disabled={
              catalogLoading ||
              !!catalogError ||
              activeProductIds.length === 0 ||
              allActiveProductsSelected
            }
            onClick={() => {
              setError(undefined);
              setSelection((current) =>
                applyAllActiveProducts(current, scopeProducts),
              );
            }}
          >
            {categoryId ? "Agregar todos los productos activos de esta categoría" : "Aplicar a todos los productos"}
          </Button>
          {!catalogLoading && !catalogError && allActiveProductsSelected && (
            <Text size="sm">
              {categoryId ? "Productos activos de la categoría seleccionados" : "Todos los productos activos seleccionados"} ({activeProductIds.length}).
            </Text>
          )}
        </Group>
        {catalogLoading && <Text role="status">Consultando catálogo…</Text>}
        {catalogError && (
          <FeedbackAlert semantic="error" title="Catálogo no disponible" actions={<Button variant="outline" onClick={retryCatalog}>Volver a consultar Catálogo</Button>}>
            {catalogError} La selección anterior se conserva.
          </FeedbackAlert>
        )}
        {!catalogError && !catalogLoading && !!(historicalProducts.length || historicalSkus.length) && (
          <SectionCard title="Asociaciones históricas">
            <Text size="sm">
              Estas asociaciones se conservan. Puedes quitarlas explícitamente;
              una referencia inactiva no se ofrece como una nueva selección.
            </Text>
            {historicalProducts.map(id => (
              <Checkbox
                key={`retained-product:${id}`}
                label={`Conservar producto: ${products.find(item => item.id === id)?.name ?? id}`}
                checked
                onChange={() => toggle("productIds", id, false)}
              />
            ))}
            {historicalSkus.map(sku => (
              <Checkbox
                key={`retained-sku:${sku}`}
                label={`Conservar SKU: ${sku}`}
                checked
                onChange={() => toggle("skus", sku, false)}
              />
            ))}
          </SectionCard>
        )}
        {!catalogLoading && !catalogError && !filtered.length && (
          <EmptyState
            title="Sin candidatos"
            description="No hay productos activos con esta consulta."
            action={
              <Button variant="outline" onClick={() => { setSearch(""); setCategoryId(null); }}>
                {categoryId ? "Limpiar filtros" : "Limpiar búsqueda"}
              </Button>
            }
          />
        )}
        {filtered.map((item) => (
          <SectionCard key={item.id} title={item.name}>
            <Checkbox
              label={`Producto completo: ${item.name}`}
              checked={selection.productIds.includes(item.id)}
              onChange={(event) =>
                toggle("productIds", item.id, event.currentTarget.checked)
              }
            />
            <Text size="sm">
              Incluye variantes elegibles presentes y futuras.
            </Text>
            {item.skus
              .filter((sku) => sku.active)
              .map((sku) => (
                <Checkbox
                  key={sku.sku}
                  label={`SKU específico: ${sku.sku} · ${sku.label}`}
                  checked={selection.skus.includes(sku.sku)}
                  onChange={(event) =>
                    toggle("skus", sku.sku, event.currentTarget.checked)
                  }
                />
              ))}
          </SectionCard>
        ))}
        <SectionCard title="Alcance seleccionado">
          {catalogError && <Text size="sm">No se ha podido verificar la vigencia de estas referencias; no se consideran inexistentes.</Text>}
          <CampaignScope configuration={selection} products={products} />
        </SectionCard>
        {error && (
          <FeedbackAlert semantic="error" title="Selección incompleta">
            {error}
          </FeedbackAlert>
        )}
        <Group justify="flex-end" gap="sm">
          <Button component={Link} to={`${root}${suffix}`} variant="outline">
            Cancelar selección
          </Button>
          <Button
            disabled={catalogLoading || !!catalogError}
            onClick={() => {
              if (!selection.productIds.length && !selection.skus.length) {
                setError("Selecciona al menos un producto completo o SKU.");
                return;
              }
              form.update({ ...form.draft, ...selection });
              navigate(`${root}${suffix}`);
            }}
          >
            Confirmar alcance
          </Button>
        </Group>
      </Stack>
    </>
  );
}
