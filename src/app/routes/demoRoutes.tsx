import type { RouteObject } from "react-router-dom";
import { routeLoading } from "./routeLoading";
import {
  ListDemo,
  FormDemo,
  FeedbackDemo,
  PricingPatternsPage,
} from "./demoPages";
export const demoRoutes: RouteObject[] = [
  { path: "/foundation/listados", handle: routeLoading("list"), element: <ListDemo /> },
  { path: "/foundation/formularios", handle: routeLoading("form"), element: <FormDemo /> },
  { path: "/foundation/estados", handle: routeLoading("entity"), element: <FeedbackDemo /> },
  { path: "/foundation/pricing", handle: routeLoading("price"), element: <PricingPatternsPage /> },
];
