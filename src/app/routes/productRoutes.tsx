import { Suspense, type ReactNode } from "react";
import type { RouteObject } from "react-router-dom";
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
  { path: "/combos", element: <ComboListPage /> },
  { path: "/combos/nuevo", element: <ComboCreatePage /> },
  { path: "/combos/:comboId/editar", element: <ComboEditPage /> },
  { path: "/combos/:comboId/no-disponible", element: <ComboDetailPage unavailable /> },
  { path: "/combos/:comboId", element: <ComboDetailPage /> },
  { path: "/productos", element: <ProductsPage /> },
  { path: "/productos/nuevo", element: <ProductCreatePage /> },
  { path: "/productos/:productId", element: <ProductDetailPage /> },
  { path: "/productos/:productId/editar", element: <ProductEditPage /> },
  { path: "/productos/:productId/preparacion", element: <ProductPreparationPage /> },
  {
    path: "/productos/:productId/activar",
    element: <ProductDetailPage initialDialog="activar" />,
  },
  {
    path: "/productos/:productId/desactivar",
    element: <ProductDetailPage initialDialog="desactivar" />,
  },
  { path: "/productos/:productId/variantes", element: <VariantListPage /> },
  { path: "/productos/:productId/variantes/nueva", element: <VariantCreatePage /> },
  { path: "/productos/:productId/variantes/:variantId", element: <VariantDetailPage /> },
  { path: "/productos/:productId/variantes/:variantId/editar", element: <VariantEditPage /> },
  { path: "/productos/:productId/variantes/:variantId/preparacion", element: <VariantPreparationPage /> },
  {
    path: "/precios/auditoria",
    element: <AuditLayout />,
    children: [
      {
        element: <AuditHistoryPage />,
        children: [
          { index: true, element: <></> },
          { path: "asientos/:auditId", element: <AuditDetailPage /> },
        ],
      },
      { path: "exportar/csv", element: <AuditExportPage format="CSV" /> },
      { path: "exportar/pdf", element: <AuditExportPage format="PDF" /> },
    ],
  },
  { path: "/precios", element: <CurrentPricePage /> },
  { path: "/precios/editar", element: <EditPricePage /> },
  { path: "/precios/programaciones", element: <PriceSchedulesPage /> },
  { path: "/precios/importar", element: <ImportPricesPage /> },
  {
    path: "/precios/importaciones/:batchId",
    element: <PriceImportResultPage />,
  },
  { path: "/precios/historico", element: <HistoricalPricePage /> },
  // MK-008-S01: árbol/listado de categorías
  { path: "/categorias", element: <CategoryTreePage /> },
  // MK-008-S02: crear categoría
  { path: "/categorias/nueva", element: <CreateCategoryPage /> },
  // MK-008-S02-C: confirmar slug SEO (paso de creación)
  { path: "/categorias/confirmar-slug", element: <CreateCategoryPage /> },
  // MK-008-S03: editar categoría
  { path: "/categorias/:id/editar", element: <EditCategoryPage /> },
  // MK-008-S04 / S04-P / S04-B: solicitud y estado de desactivación
  { path: "/categorias/:id/desactivar", element: <DeactivateCategoryPage /> },
  // MK-008-S05-R: reactivación de categoría
  { path: "/categorias/:id/reactivar", element: <CategoryDetailPage /> },
  // MK-008-S05: detalle de categoría
  { path: "/categorias/:id", element: <CategoryDetailPage /> },
  // MK-009: características y valores
  { path: "/caracteristicas", element: <CharacteristicListPage /> },
  { path: "/caracteristicas/nueva", element: <CharacteristicCreatePage /> },
  { path: "/caracteristicas/:id/editar", element: <CharacteristicEditPage /> },
  { path: "/caracteristicas/:id/valores", element: <CharacteristicValuesPage /> },
  { path: "/caracteristicas/:id/estado", element: <CharacteristicStatePage /> },
  { path: "/caracteristicas/:id", element: <CharacteristicDetailPage /> },
  // MK-010: tipos de producto
  { path: "/tipos-producto", element: <ProductTypeListPage /> },
  { path: "/tipos-producto/nuevo", element: <ProductTypeCreatePage /> },
  { path: "/tipos-producto/:id/asociar", element: <ProductTypeAssociatePage /> },
  { path: "/tipos-producto/:id/esquema", element: <ProductTypeSchemaPage /> },
  { path: "/tipos-producto/:id", element: <ProductTypeDetailPage /> },
  // MK-011: marcas
  { path: "/marcas", element: <BrandListPage /> },
  { path: "/marcas/nueva", element: <BrandFormPage /> },
  { path: "/marcas/:id/editar", element: <BrandFormPage /> },
  { path: "/marcas/:id", element: <BrandDetailPage /> },
  // MK-012: SEO y metadatos
  { path: "/seo", element: <SeoListPage /> },
  { path: "/seo/:id", element: <SeoConfigPage /> },
  // Recomendaciones / venta cruzada y upselling
  { path: "/recomendaciones", element: <RecommendationsPage /> },
  {
    path: "/recomendaciones/nueva/venta-cruzada",
    element: <RecommendationEditorLayout kind="cross-sell" />,
    children: [
      { index: true, element: <RecommendationFormPage /> },
      { path: "productos", element: <RecommendationSelectorPage /> },
    ],
  },
  {
    path: "/recomendaciones/nueva/upselling",
    element: <RecommendationEditorLayout kind="upsell" />,
    children: [
      { index: true, element: <RecommendationFormPage /> },
      { path: "productos", element: <RecommendationSelectorPage /> },
    ],
  },
  {
    path: "/recomendaciones/:ruleId/editar",
    element: <RecommendationEditorLayout />,
    children: [
      { index: true, element: <RecommendationFormPage /> },
      { path: "productos", element: <RecommendationSelectorPage /> },
    ],
  },
  { path: "/recomendaciones/:ruleId", element: <RecommendationDetailPage /> },
  {
    path: "/recomendaciones/:ruleId/estado",
    element: <RecommendationDetailPage changeState />,
  },
  // Ofertas y promociones (campañas)
  { path: "/promociones", element: <CampaignsPage /> },
  {
    path: "/promociones/nueva",
    element: <CampaignEditorLayout />,
    children: [
      { index: true, element: <CampaignFormPage /> },
      { path: "alcance", element: <CampaignScopePage /> },
    ],
  },
  {
    path: "/promociones/:promotionId/editar",
    element: <CampaignEditorLayout />,
    children: [
      { index: true, element: <CampaignFormPage /> },
      { path: "alcance", element: <CampaignScopePage /> },
    ],
  },
  { path: "/promociones/:promotionId", element: <CampaignDetailPage /> },
  {
    path: "/promociones/:promotionId/estado",
    element: <CampaignDetailPage changeState />,
  },
  // Cupones de descuento
  { path: "/cupones", element: <CouponsPage /> },
  { path: "/cupones/nuevo", element: <CouponFormPage /> },
  { path: "/cupones/:couponId/editar", element: <CouponFormPage /> },
  {
    path: "/cupones/:couponId/estado",
    element: <CouponDetailPage changeState />,
  },
  { path: "/cupones/:couponId", element: <CouponDetailPage /> },
  {
    path: "/cupones/:couponId/limites",
    element: <CouponDetailPage limitsOnly />,
  },
  // MK-001: Carga y exportación masiva
  {
    path: "/carga-masiva",
    element: <BulkLayout />,
    children: [
      { index: true, element: <BulkUploadPage /> },
      { path: "revisar", element: <BulkReviewPage /> },
      { path: "importaciones/:batchId", element: <BulkProgressPage /> },
      { path: "importaciones/:batchId/resultado", element: <BulkResultPage /> },
      { path: "descargas", element: <BulkDownloadsPage /> },
    ],
  },
  // MK-015 y MK-016: Control de stock, umbrales, traslados y dashboard analítico
  { path: "/inventario", element: inventoryRoute("stock", <StockControlPage />) },
  { path: "/inventario/umbrales", element: inventoryRoute("thresholds", <ThresholdsPage />) },
  { path: "/inventario/traslados", element: inventoryRoute("transfers", <TransfersPage />) },
  { path: "/inventario/dashboard", element: inventoryRoute("dashboard", <InventoryDashboardPage />) },
];
