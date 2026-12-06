import { useContext, useEffect, useEffectEvent, useRef, useState } from "react";
import { useDebouncedValue } from "@mantine/hooks";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { ActionIcon, Avatar, Button, Group, Stack, Text } from "@mantine/core";
import { IconEye, IconFileSpreadsheet, IconPlus } from "@tabler/icons-react";
import {
  EntityTable,
  FeedbackAlert,
  PageHeader,
  StatusBadge,
  type TableColumn,
} from "../../../components/shared";
import { useProductList } from "../hooks/useProductList";
import { ProductFilters } from "../components/ProductFilters";
import { catalogPageSize, catalogProductRowHeight } from "../services/catalogListLayout";
import {
  productStatusLabel,
  readCatalogScenario,
  readPositiveInteger,
} from "../services/catalogPresentation";
import type { CatalogQuery, ProductView } from "../services/catalogRepository";
import { useTaxonomyFilters } from "../hooks/useTaxonomyFilters";
import { useMockStateRevision } from "../../shared/useMockStateRevision";
import { DataModeContext } from "../../../app/config/DataModeContext";

export function ProductsPage() {
  const mode = useContext(DataModeContext) ?? "mock";
  const [params, setParams] = useSearchParams();
  const urlSearch = params.get("q") ?? "";
  const [searchText, setSearchText] = useState(urlSearch);
  const [debouncedSearch] = useDebouncedValue(searchText, 250);
  const committedSearch = useRef(urlSearch);
  const externalSearch = useRef(false);
  useEffect(() => {
    if (urlSearch === committedSearch.current) return;
    committedSearch.current = urlSearch;
    externalSearch.current = true;
    setSearchText(urlSearch);
  }, [urlSearch]);
  const location = useLocation();
  const [revision, setRevision] = useState(0);
  const mockRevision = useMockStateRevision([
    "catalog",
    "taxonomy",
    "taxonomy-categories",
    "taxonomy-brands",
    "taxonomy-product-types",
  ]);
  const effectiveRevision = revision + mockRevision;
  const taxonomy = useTaxonomyFilters(effectiveRevision);
  const categoryNames = new Map(taxonomy.categories.map(({ id, nombre }) => [id, nombre]));
  const typeNames = new Map(taxonomy.productTypes.map(({ id, nombre }) => [id, nombre]));

  const query: CatalogQuery = {
    q: params.get("q") || undefined,
    categoryId: params.get("categoriaId") || "all",
    typeId: params.get("tipoId") || "all",
    saleModel: (params.get("modelo") as CatalogQuery["saleModel"]) || "all",
    status: (params.get("estado") as CatalogQuery["status"]) || "all",
    page: readPositiveInteger(params.get("pagina"), 1),
    pageSize: readPositiveInteger(params.get("tamanio"), catalogPageSize, 100),
  };

  const scenario = readCatalogScenario(params);
  const state = useProductList(query, scenario, effectiveRevision);

  const updateQuery = (patch: Partial<CatalogQuery>) => {
    setParams((current) => {
      const next = new URLSearchParams(current);
      if (patch.q !== undefined) {
        if (!patch.q) next.delete("q");
        else next.set("q", patch.q);
      }
      if (patch.categoryId !== undefined) {
        if (patch.categoryId === "all") next.delete("categoriaId");
        else next.set("categoriaId", patch.categoryId);
      }
      if (patch.typeId !== undefined) {
        if (patch.typeId === "all") next.delete("tipoId");
        else next.set("tipoId", patch.typeId);
      }
      if (patch.saleModel !== undefined) {
        if (patch.saleModel === "all") next.delete("modelo");
        else next.set("modelo", patch.saleModel);
      }
      if (patch.status !== undefined) {
        if (patch.status === "all") next.delete("estado");
        else next.set("estado", patch.status);
      }
      if (patch.page !== undefined) {
        if (patch.page === 1) next.delete("pagina");
        else next.set("pagina", String(patch.page));
      }
      return next;
    });
  };

  const clearFilters = () => {
    setSearchText("");
    setParams((current) => {
      const next = new URLSearchParams(current);
      next.delete("q");
      next.delete("categoriaId");
      next.delete("tipoId");
      next.delete("modelo");
      next.delete("estado");
      next.delete("pagina");
      return next;
    });
  };

  const commitSearch = useEffectEvent((value: string) => updateQuery({ q: value, page: 1 }));
  useEffect(() => {
    if (externalSearch.current) { externalSearch.current = false; return; }
    const normalized = debouncedSearch.trim();
    if (debouncedSearch !== searchText || normalized === committedSearch.current) return;
    committedSearch.current = normalized;
    commitSearch(normalized);
  }, [debouncedSearch, searchText]);

  const handleRetry = () => {
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        next.delete("escenario");
        return next;
      },
      { replace: true },
    );
    setRevision((v) => v + 1);
  };

  const hasSearchOrFilters = Boolean(
    query.q ||
      query.categoryId !== "all" ||
      query.typeId !== "all" ||
      query.saleModel !== "all" ||
      query.status !== "all",
  );

  const columns: TableColumn<ProductView>[] = [
    {
      key: "name",
      header: "PRODUCTO",
      width: 280,
      render: (row) => (
        <Group gap="sm" wrap="nowrap">
          <Avatar
            src={row.imageUrl}
            alt={row.name}
            radius="sm"
            size="md"
            color="gray"
          >
            {row.name.slice(0, 2).toUpperCase()}
          </Avatar>
          <div>
            <Text fw={600} size="sm" lineClamp={1}>
              {row.name}
            </Text>
            <Text size="xs" c="dimmed">
              {mode === "mock" ? row.categoryName : categoryNames.get(row.categoryId) ?? "Categoría sin nombre"} · {mode === "mock" ? row.typeName : typeNames.get(row.typeId) ?? "Tipo sin nombre"}
            </Text>
          </div>
        </Group>
      ),
    },
    {
      key: "skuBase",
      header: "SKU BASE",
      width: 160,
      render: (row) => (
        <Text size="sm" ff="monospace" fw={500} c="dimmed">
          {row.skuBase ?? "Sin SKU base"}
        </Text>
      ),
    },
    {
      key: "hasVariants",
      header: "MODELO DE VENTA",
      width: 160,
      render: (row) => (
        <StatusBadge semantic="neutral" size="sm">
          {row.hasVariants ? "Con variantes" : "Simple"}
        </StatusBadge>
      ),
    },
    {
      key: "preparationSummary",
      header: "PREPARACIÓN",
      width: 160,
      render: (row) => {
        switch (row.preparationSummary) {
          case "COMPLETED":
            return (
              <StatusBadge semantic="success" size="sm">
                Completada
              </StatusBadge>
            );
          case "PARTIAL":
            return (
              <StatusBadge semantic="warning" size="sm">
                Parcial
              </StatusBadge>
            );
          case "REJECTED":
            return (
              <StatusBadge semantic="error" size="sm">
                Rechazada
              </StatusBadge>
            );
          case null:
            return <Text size="sm" c="dimmed">Consultar en el detalle</Text>;
          default:
            return (
              <StatusBadge semantic="info" size="sm">
                En curso
              </StatusBadge>
            );
        }
      },
    },
    {
      key: "status",
      header: "ESTADO",
      width: 140,
      render: (row) => {
        return (
          <StatusBadge semantic="neutral" size="sm">
            {row.commerciallyActive ? "Publicado comercialmente · estado administrativo no publicado" : productStatusLabel(row.status)}
          </StatusBadge>
        );
      },
    },
    {
      key: "actions",
      header: "ACCIONES",
      width: 80,
      align: "right",
      render: (row) => (
        <ActionIcon
          component={Link}
          to={{ pathname: `/productos/${row.id}`, search: location.search }}
          aria-label={`Ver detalle de ${row.name}`}
          title="Ver detalle"
        >
          <IconEye size={16} />
        </ActionIcon>
      ),
    },
  ];

  if (state.status === "forbidden" || state.status === "session") {
    return (
      <Stack gap="xl">
        <PageHeader
          title="Gestión de productos"
          breadcrumbs={[
            { label: "Inicio", to: "/productos" },
            { label: "Catálogo", to: "/productos" },
            { label: "Productos" },
          ]}
        />
        <FeedbackAlert
          semantic="error"
          title={state.status === "forbidden" ? "Acceso denegado" : "Sesión expirada"}
          actions={state.status === "forbidden" && hasSearchOrFilters ? (
            <Button size="xs" variant="outline" onClick={clearFilters}>
              Limpiar filtros
            </Button>
          ) : undefined}
        >
          {state.error}
        </FeedbackAlert>
      </Stack>
    );
  }

  const filteredExportParams = new URLSearchParams({
    alcance: "RESULTADOS_FILTRADOS",
  });
  if (query.q) filteredExportParams.set("q", query.q);
  if (query.status && query.status !== "all")
    filteredExportParams.set("estado", query.status);
  if (query.categoryId && query.categoryId !== "all")
    filteredExportParams.set("categoriaId", query.categoryId);
  if (query.typeId && query.typeId !== "all")
    filteredExportParams.set("tipoId", query.typeId);
  if (query.saleModel === "variants" || query.saleModel === "simple")
    filteredExportParams.set(
      "tieneVariantes",
      query.saleModel === "variants" ? "true" : "false",
    );

  return (
    <Stack gap="xl" data-skeleton-variant={state.status === "loading" ? "product-list" : undefined}>
      <PageHeader
        title="Gestión de productos"
        description="Administra productos simples y productos con variantes. Consulta el estado de catálogo y las preparaciones antes de publicar."
        breadcrumbs={[
          { label: "Inicio", to: "/productos" },
          { label: "Catálogo", to: "/productos" },
          { label: "Productos" },
        ]}
        actions={
          <Group gap="xs" wrap="wrap">
            <Button
              component={Link}
              to={`/carga-masiva/descargas?${filteredExportParams.toString()}`}
              variant="outline"
              leftSection={<IconFileSpreadsheet size={16} />}
            >
              Exportar resultados filtrados
            </Button>
            <Button
              component={Link}
              to="/carga-masiva/descargas?alcance=CATALOGO_COMPLETO_AUTORIZADO"
              variant="subtle"
            >
              Exportar catálogo completo
            </Button>
            <Button
              component={Link}
              to="/productos/nuevo"
              leftSection={<IconPlus size={16} />}
            >
              Crear producto
            </Button>
          </Group>
        }
      />

      {taxonomy.loading && <Text size="sm">Cargando filtros de Taxonomía...</Text>}
      {taxonomy.error && <FeedbackAlert semantic="error" title={mode === "api" ? "Categorías no disponibles" : "Error al cargar filtros"}
        actions={<Button variant="outline" onClick={handleRetry}>Reintentar filtros</Button>}>
        {taxonomy.error}
      </FeedbackAlert>}
      {taxonomy.typesUnavailable && (
        <FeedbackAlert semantic="warning" title="Tipos de producto no disponibles"
          actions={<Button variant="outline" onClick={handleRetry}>Reintentar tipos</Button>}>
          El listado sigue disponible. No se pudieron consultar los tipos de Taxonomía.
        </FeedbackAlert>
      )}
      <ProductFilters
        loading={taxonomy.loading}
        categoriesUnavailable={Boolean(taxonomy.error)}
        typesUnavailable={taxonomy.typesUnavailable}
        mode={mode}
        query={{ ...query, q: searchText }}
        categories={taxonomy.categories}
        productTypes={taxonomy.productTypes}
        total={state.data?.total || 0}
        shownCount={state.data?.items.length || 0}
        onChange={patch => {
          if (patch.q !== undefined) setSearchText(patch.q);
          else updateQuery(patch);
        }}
        onClear={clearFilters}
      />

      {state.status === "error" ? (
        <FeedbackAlert
          semantic="error"
          title="Error al consultar productos"
          actions={
            <Button size="xs" variant="outline" onClick={handleRetry}>
              Reintentar consulta
            </Button>
          }
        >
          {state.error || "No se pudieron consultar los productos. Los filtros se conservan."}
        </FeedbackAlert>
      ) : (
        <EntityTable<ProductView>
          caption="Listado de productos"
          columns={columns}
          rows={state.data?.items || []}
          rowKey={(row) => row.id}
          state={state.status === "loading" ? {
            status: "loading",
            rows: Math.min(query.pageSize, catalogPageSize),
            rowHeight: catalogProductRowHeight,
            showPagination: true,
          } : { status: "success" }}
          empty={{
            title: hasSearchOrFilters
              ? "No hay productos con estos filtros"
              : "Aún no hay productos",
            description: hasSearchOrFilters
              ? "Intenta modificando los criterios de búsqueda o limpiando los filtros seleccionados."
              : "Crea tu primer producto para comenzar a gestionar el catálogo.",
            action: hasSearchOrFilters ? (
              <Button variant="outline" size="xs" onClick={clearFilters}>
                Limpiar filtros
              </Button>
            ) : (
              <Button
                component={Link}
                to="/productos/nuevo"
                size="xs"
                leftSection={<IconPlus size={14} />}
              >
                Crear producto
              </Button>
            ),
          }}
          pagination={
            state.data && state.data.total > query.pageSize
              ? {
                  page: query.page,
                  pageSize: query.pageSize,
                  total: state.data.total,
                  onChange: (page) => updateQuery({ page }),
                }
              : undefined
          }
        />
      )}
    </Stack>
  );
}
