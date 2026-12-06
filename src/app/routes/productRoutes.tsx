import { Suspense, type ReactNode } from "react";
import type { RouteObject } from "react-router-dom";
import { routeLoading } from "./routeLoading";
import { InventoryRouteLoading } from "../../features/inventory/components/InventoryRouteLoading";
import type { InventoryView } from "../../features/inventory/components/InventoryPageHeader";
import {
  AuditLayout,
  AuditHistoryPage,
  AuditDetailPage,
  AuditExportPage,
  BrandDetailPage,
  BrandFormPage,
  BrandListPage,
  CampaignDetailPage,
  CampaignEditorLayout,
  CampaignFormPage,
  CampaignsPage,
  CampaignScopePage,
  CategoryDetailPage,
  CategoryTreePage,
  CharacteristicCreatePage,
  CharacteristicDetailPage,
  CharacteristicEditPage,
  CharacteristicListPage,
  CharacteristicStatePage,
  CharacteristicValuesPage,
  CouponDetailPage,
  CouponFormPage,
  CouponsPage,
  CreateCategoryPage,
  CurrentPricePage,
  DeactivateCategoryPage,
  EditCategoryPage,
  EditPricePage,
  HistoricalPricePage,
  ImportPricesPage,
  PriceImportResultPage,
  PriceSchedulesPage,
  ProductTypeAssociatePage,
  ProductTypeCreatePage,
  ProductTypeDetailPage,
  ProductTypeSchemaPage,
  ProductTypeListPage,
  RecommendationDetailPage,
  RecommendationEditorLayout,
  RecommendationFormPage,
  RecommendationSelectorPage,
  ProductsPage,
  ProductCreatePage,
  ProductEditPage,
  ProductDetailPage,
  ProductPreparationPage,
  VariantListPage,
  VariantCreatePage,
  VariantEditPage,
  VariantDetailPage,
  VariantPreparationPage,
  RecommendationsPage,
  SeoConfigPage,
  SeoListPage,
  BulkLayout,
  BulkUploadPage,
  BulkReviewPage,
  BulkProgressPage,
  BulkResultPage,
  BulkDownloadsPage,
  StockControlPage,
  ThresholdsPage,
  TransfersPage,
  InventoryDashboardPage,
  ComboListPage,
  ComboCreatePage,
  ComboDetailPage,
  ComboEditPage,
} from "./productPages";

function inventoryRoute(view: InventoryView, page: ReactNode) {
  return <Suspense fallback={<InventoryRouteLoading view={view} />}>{page}</Suspense>;
}

export const productRoutes: RouteObject[] = [
  { path: "/combos", handle: routeLoading("list"), element: <ComboListPage /> },
  { path: "/combos/nuevo", handle: routeLoading("combo-form"), element: <ComboCreatePage /> },
  { path: "/combos/:comboId/editar", handle: routeLoading("combo-form"), element: <ComboEditPage /> },
  { path: "/combos/:comboId/no-disponible", handle: routeLoading("combo"), element: <ComboDetailPage unavailable /> },
  { path: "/combos/:comboId", handle: routeLoading("combo"), element: <ComboDetailPage /> },
  { path: "/productos", handle: routeLoading("product-list"), element: <ProductsPage /> },
  { path: "/productos/nuevo", handle: routeLoading("product-edit"), element: <ProductCreatePage /> },
  { path: "/productos/:productId", handle: routeLoading("product"), element: <ProductDetailPage /> },
  { path: "/productos/:productId/editar", handle: routeLoading("product-edit"), element: <ProductEditPage /> },
  { path: "/productos/:productId/preparacion", handle: routeLoading("preparation"), element: <ProductPreparationPage /> },
  {
    path: "/productos/:productId/activar",
    handle: routeLoading("product"),
    element: <ProductDetailPage initialDialog="activar" />,
  },
  {
    path: "/productos/:productId/desactivar",
    handle: routeLoading("product"),
    element: <ProductDetailPage initialDialog="desactivar" />,
  },
  { path: "/productos/:productId/variantes", handle: routeLoading("variant-list"), element: <VariantListPage /> },
  { path: "/productos/:productId/variantes/nueva", handle: routeLoading("variant-form"), element: <VariantCreatePage /> },
  { path: "/productos/:productId/variantes/:variantId", handle: routeLoading("variant"), element: <VariantDetailPage /> },
  { path: "/productos/:productId/variantes/:variantId/editar", handle: routeLoading("variant-form"), element: <VariantEditPage /> },
  { path: "/productos/:productId/variantes/:variantId/preparacion", handle: routeLoading("preparation"), element: <VariantPreparationPage /> },
  {
    path: "/precios/auditoria",
    handle: routeLoading("list"),
    element: <AuditLayout />,
    children: [
      {
        handle: routeLoading("list"),
        element: <AuditHistoryPage />,
        children: [
          { index: true, element: <></> },
          { path: "asientos/:auditId", handle: routeLoading("audit"), element: <AuditDetailPage /> },
        ],
      },
      { path: "exportar/csv", handle: routeLoading("download-form"), element: <AuditExportPage format="CSV" /> },
      { path: "exportar/pdf", handle: routeLoading("download-form"), element: <AuditExportPage format="PDF" /> },
    ],
  },
  { path: "/precios", handle: routeLoading("price"), element: <CurrentPricePage /> },
  { path: "/precios/editar", handle: routeLoading("price-edit"), element: <EditPricePage /> },
  { path: "/precios/programaciones", handle: routeLoading("list"), element: <PriceSchedulesPage /> },
  { path: "/precios/importar", handle: routeLoading("import-form"), element: <ImportPricesPage /> },
  {
    path: "/precios/importaciones/:batchId",
    handle: routeLoading("price-batch"),
    element: <PriceImportResultPage />,
  },
  { path: "/precios/historico", handle: routeLoading("list"), element: <HistoricalPricePage /> },
  // MK-008-S01: árbol/listado de categorías
  { path: "/categorias", handle: routeLoading("list"), element: <CategoryTreePage /> },
  // MK-008-S02: crear categoría
  { path: "/categorias/nueva", handle: routeLoading("category-form"), element: <CreateCategoryPage /> },
  // MK-008-S02-C: confirmar slug SEO (paso de creación)
  { path: "/categorias/confirmar-slug", handle: routeLoading("category-form"), element: <CreateCategoryPage /> },
  // MK-008-S03: editar categoría
  { path: "/categorias/:id/editar", handle: routeLoading("category-form"), element: <EditCategoryPage /> },
  // MK-008-S04 / S04-P / S04-B: solicitud y estado de desactivación
  { path: "/categorias/:id/desactivar", handle: routeLoading("entity"), element: <DeactivateCategoryPage /> },
  // MK-008-S05-R: reactivación de categoría
  { path: "/categorias/:id/reactivar", handle: routeLoading("category"), element: <CategoryDetailPage /> },
  // MK-008-S05: detalle de categoría
  { path: "/categorias/:id", handle: routeLoading("category"), element: <CategoryDetailPage /> },
  // MK-009: características y valores
  { path: "/caracteristicas", handle: routeLoading("list"), element: <CharacteristicListPage /> },
  { path: "/caracteristicas/nueva", handle: routeLoading("characteristic-form"), element: <CharacteristicCreatePage /> },
  { path: "/caracteristicas/:id/editar", handle: routeLoading("characteristic-form"), element: <CharacteristicEditPage /> },
  { path: "/caracteristicas/:id/valores", handle: routeLoading("characteristic-values"), element: <CharacteristicValuesPage /> },
  { path: "/caracteristicas/:id/estado", handle: routeLoading("entity"), element: <CharacteristicStatePage /> },
  { path: "/caracteristicas/:id", handle: routeLoading("entity"), element: <CharacteristicDetailPage /> },
  // MK-010: tipos de producto
  { path: "/tipos-producto", handle: routeLoading("list"), element: <ProductTypeListPage /> },
  { path: "/tipos-producto/nuevo", handle: routeLoading("category-form"), element: <ProductTypeCreatePage /> },
  { path: "/tipos-producto/:id/asociar", handle: routeLoading("characteristic-association"), element: <ProductTypeAssociatePage /> },
  { path: "/tipos-producto/:id/esquema", handle: routeLoading("schema"), element: <ProductTypeSchemaPage /> },
  { path: "/tipos-producto/:id", handle: routeLoading("category"), element: <ProductTypeDetailPage /> },
  // MK-011: marcas
  { path: "/marcas", handle: routeLoading("list"), element: <BrandListPage /> },
  { path: "/marcas/nueva", handle: routeLoading("brand-form"), element: <BrandFormPage /> },
  { path: "/marcas/:id/editar", handle: routeLoading("brand-form"), element: <BrandFormPage /> },
  { path: "/marcas/:id", handle: routeLoading("brand"), element: <BrandDetailPage /> },
  // MK-012: SEO y metadatos
  { path: "/seo", handle: routeLoading("list"), element: <SeoListPage /> },
  { path: "/seo/:id", handle: routeLoading("seo-form"), element: <SeoConfigPage /> },
  // Recomendaciones / venta cruzada y upselling
  { path: "/recomendaciones", handle: routeLoading("list"), element: <RecommendationsPage /> },
  {
    path: "/recomendaciones/nueva/venta-cruzada",
    handle: routeLoading("recommendation-form"),
    element: <RecommendationEditorLayout kind="cross-sell" />,
    children: [
      { index: true, handle: routeLoading("recommendation-form"), element: <RecommendationFormPage /> },
      { path: "productos", handle: routeLoading("list"), element: <RecommendationSelectorPage /> },
    ],
  },
  {
    path: "/recomendaciones/nueva/upselling",
    handle: routeLoading("recommendation-form"),
    element: <RecommendationEditorLayout kind="upsell" />,
    children: [
      { index: true, handle: routeLoading("recommendation-form"), element: <RecommendationFormPage /> },
      { path: "productos", handle: routeLoading("list"), element: <RecommendationSelectorPage /> },
    ],
  },
  {
    path: "/recomendaciones/:ruleId/editar",
    handle: routeLoading("recommendation-form"),
    element: <RecommendationEditorLayout />,
    children: [
      { index: true, handle: routeLoading("recommendation-form"), element: <RecommendationFormPage /> },
      { path: "productos", handle: routeLoading("list"), element: <RecommendationSelectorPage /> },
    ],
  },
  { path: "/recomendaciones/:ruleId", handle: routeLoading("recommendation"), element: <RecommendationDetailPage /> },
  {
    path: "/recomendaciones/:ruleId/estado",
    handle: routeLoading("recommendation"),
    element: <RecommendationDetailPage changeState />,
  },
  // Ofertas y promociones (campañas)
  { path: "/promociones", handle: routeLoading("list"), element: <CampaignsPage /> },
  {
    path: "/promociones/nueva",
    handle: routeLoading("campaign-form"),
    element: <CampaignEditorLayout />,
    children: [
      { index: true, handle: routeLoading("campaign-form"), element: <CampaignFormPage /> },
      { path: "alcance", handle: routeLoading("list"), element: <CampaignScopePage /> },
    ],
  },
  {
    path: "/promociones/:promotionId/editar",
    handle: routeLoading("campaign-form"),
    element: <CampaignEditorLayout />,
    children: [
      { index: true, handle: routeLoading("campaign-form"), element: <CampaignFormPage /> },
      { path: "alcance", handle: routeLoading("list"), element: <CampaignScopePage /> },
    ],
  },
  { path: "/promociones/:promotionId", handle: routeLoading("campaign"), element: <CampaignDetailPage /> },
  {
    path: "/promociones/:promotionId/estado",
    handle: routeLoading("campaign"),
    element: <CampaignDetailPage changeState />,
  },
  // Cupones de descuento
  { path: "/cupones", handle: routeLoading("list"), element: <CouponsPage /> },
  { path: "/cupones/nuevo", handle: routeLoading("coupon-form"), element: <CouponFormPage /> },
  { path: "/cupones/:couponId/editar", handle: routeLoading("coupon-form"), element: <CouponFormPage /> },
  {
    path: "/cupones/:couponId/estado",
    handle: routeLoading("coupon"),
    element: <CouponDetailPage changeState />,
  },
  { path: "/cupones/:couponId", handle: routeLoading("coupon"), element: <CouponDetailPage /> },
  {
    path: "/cupones/:couponId/limites",
    handle: routeLoading("coupon"),
    element: <CouponDetailPage limitsOnly />,
  },
  // MK-001: Carga y exportación masiva
  {
    path: "/carga-masiva",
    handle: routeLoading("import-form"),
    element: <BulkLayout />,
    children: [
      { index: true, handle: routeLoading("import-form"), element: <BulkUploadPage /> },
      { path: "revisar", handle: routeLoading("bulk-progress"), element: <BulkReviewPage /> },
      { path: "importaciones/:batchId", handle: routeLoading("bulk-progress"), element: <BulkProgressPage /> },
      { path: "importaciones/:batchId/resultado", handle: routeLoading("bulk-result"), element: <BulkResultPage /> },
      { path: "descargas", handle: routeLoading("download-form"), element: <BulkDownloadsPage /> },
    ],
  },
  // MK-015 y MK-016: Control de stock, umbrales, traslados y dashboard analítico
  { path: "/inventario", element: inventoryRoute("stock", <StockControlPage />) },
  { path: "/inventario/umbrales", element: inventoryRoute("thresholds", <ThresholdsPage />) },
  { path: "/inventario/traslados", element: inventoryRoute("transfers", <TransfersPage />) },
  { path: "/inventario/dashboard", element: inventoryRoute("dashboard", <InventoryDashboardPage />) },
];
