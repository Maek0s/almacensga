import { ArrowDownUp, Boxes, ClipboardCheck, ClipboardList, FileClock, Forklift, Gauge, ListChecks, LayoutDashboard, MapPin, PackageCheck, PackageOpen, PackagePlus, RotateCw, Settings2, ShoppingBag, SlidersHorizontal, Truck, UserRound, UsersRound, type LucideIcon } from "lucide-react";
import type { WorkspaceResource } from "./workspace";

export type ConfigurableScreen = WorkspaceResource | "tasks";
export type Screen = ConfigurableScreen | "dashboard" | "settings" | "parameters" | "logs" | "performance";
type Link = { screen: Screen; label: string; icon: LucideIcon };
type Group = { label: string; links: Link[]; administration?: boolean };

export const navigationGroups: Group[] = [
  { label: "Operativa", links: [
    { screen: "dashboard", label: "Inicio", icon: LayoutDashboard },
    { screen: "receipts", label: "Recepciones", icon: PackagePlus },
    { screen: "shipments", label: "Expediciones", icon: PackageCheck },
  ] },
  { label: "Pedidos", links: [
    { screen: "picking", label: "Picking", icon: ClipboardList },
    { screen: "loading_orders", label: "Órdenes de carga", icon: Truck },
    { screen: "tasks", label: "Control de tareas", icon: ListChecks },
  ] },
  { label: "Almacén", links: [
    { screen: "stock", label: "Stock", icon: Boxes },
    { screen: "inventory", label: "Inventario físico", icon: ClipboardCheck },
    { screen: "replenishment", label: "Reposiciones", icon: RotateCw },
    { screen: "movements", label: "Movimientos", icon: ArrowDownUp },
    { screen: "locations", label: "Ubicaciones", icon: MapPin },
  ] },
  { label: "Maestros", links: [
    { screen: "products", label: "Artículos", icon: PackageOpen },
    { screen: "operators", label: "Operarios", icon: UsersRound },
    { screen: "equipment", label: "Recursos", icon: Forklift },
    { screen: "suppliers", label: "Proveedores", icon: ShoppingBag },
    { screen: "customers", label: "Clientes", icon: UserRound },
  ] },
  { label: "Administración", administration: true, links: [
    { screen: "settings", label: "Configuración", icon: Settings2 },
    { screen: "parameters", label: "Parámetros", icon: SlidersHorizontal },
    { screen: "logs", label: "Registros", icon: FileClock },
    { screen: "performance", label: "Rendimiento", icon: Gauge },
  ] },
];

export const configurableScreens = navigationGroups.filter((group) => !group.administration).flatMap(({ links }) => links)
  .filter((link): link is Link & { screen: ConfigurableScreen } =>
    link.screen !== "dashboard");

export function screenLabel(screen: string) {
  if (screen === "movements") return "Movimientos de stock";
  return navigationGroups.flatMap(({ links }) => links).find((link) => link.screen === screen)?.label ?? screen;
}
