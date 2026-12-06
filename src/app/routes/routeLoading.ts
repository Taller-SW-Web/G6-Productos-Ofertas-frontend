import type { PageSkeletonVariant } from "../../components/shared/PageSkeleton";

type RouteLoadingFamily = Exclude<PageSkeletonVariant, "shell"> | "product-list";

export interface RouteLoadingHandle {
  loadingFamily: RouteLoadingFamily;
}

export function routeLoading(loadingFamily: RouteLoadingFamily): RouteLoadingHandle {
  return { loadingFamily };
}
