import type { PageAction, WorkspaceResource } from "./workspace";

const operationRoles = ["WAREHOUSE_MANAGER", "DEVELOPER", "PRODUCT_OWNER"];
const adminRoles = ["DEVELOPER", "PRODUCT_OWNER"];

export const DEFAULT_PAGE_ACTIONS: Record<WorkspaceResource, PageAction[]> = {
  stock: [
    { id: "new-stock-movement", label: "Nuevo movimiento", kind: "defined", actionType: "operation", enabled: true, variant: "primary", roleKeys: operationRoles },
    { id: "adjust-stock", label: "Ajustar stock", kind: "defined", actionType: "operation", enabled: true, variant: "secondary", roleKeys: operationRoles },
    { id: "view-stock-movements", label: "Ver movimientos", kind: "defined", actionType: "navigation", enabled: true, variant: "secondary", targetResource: "movements" },
  ],
  receipts: [
    { id: "new-receipt", label: "Nueva recepción", kind: "defined", actionType: "operation", enabled: true, variant: "primary", roleKeys: operationRoles },
    { id: "validate-receipt", label: "Validar recepción", kind: "defined", actionType: "operation", enabled: true, variant: "secondary", roleKeys: operationRoles },
  ],
  picking: [
    { id: "new-picking-wave", label: "Preparar pedido", kind: "defined", actionType: "operation", enabled: true, variant: "primary", roleKeys: operationRoles },
    { id: "assign-picker", label: "Asignar operario", kind: "defined", actionType: "operation", enabled: true, variant: "secondary", roleKeys: operationRoles },
    { id: "start-picking", label: "Iniciar preparación", kind: "defined", actionType: "operation", enabled: true, variant: "secondary", roleKeys: operationRoles },
    { id: "complete-picking", label: "Completar preparación", kind: "defined", actionType: "operation", enabled: true, variant: "secondary", roleKeys: operationRoles },
  ],
  shipments: [
    { id: "new-shipment", label: "Nueva expedición", kind: "defined", actionType: "operation", enabled: true, variant: "primary", roleKeys: operationRoles },
    { id: "count-shipment", label: "Conteo por artículo", kind: "defined", actionType: "operation", enabled: true, variant: "secondary", roleKeys: operationRoles },
  ],
  loading_orders: [
    { id: "new-loading-order", label: "Nueva orden de carga", kind: "defined", actionType: "operation", enabled: true, variant: "primary", roleKeys: operationRoles },
    { id: "start-load", label: "Iniciar carga", kind: "defined", actionType: "operation", enabled: true, variant: "secondary", roleKeys: operationRoles },
    { id: "confirm-load", label: "Confirmar carga", kind: "defined", actionType: "operation", enabled: true, variant: "secondary", roleKeys: operationRoles },
  ],
  operators: [
    { id: "new-operator", label: "Nuevo operario", kind: "defined", actionType: "operation", enabled: true, variant: "primary", roleKeys: operationRoles },
    { id: "edit-record", label: "Editar operario", kind: "defined", actionType: "operation", enabled: true, variant: "secondary", roleKeys: operationRoles },
  ],
  equipment: [],
  installations: [
    { id: "new-installation", label: "Nueva instalación", kind: "defined", actionType: "operation", enabled: true, variant: "primary", roleKeys: adminRoles },
    { id: "sync-installations", label: "Sincronizar", kind: "defined", actionType: "operation", enabled: true, variant: "secondary", roleKeys: adminRoles },
  ],
  locations: [
    { id: "new-location", label: "Nueva ubicación", kind: "defined", actionType: "operation", enabled: true, variant: "primary", roleKeys: operationRoles },
    { id: "edit-record", label: "Editar ubicación", kind: "defined", actionType: "operation", enabled: true, variant: "secondary", roleKeys: operationRoles },
    { id: "import-layout", label: "Importar mapa", kind: "defined", actionType: "operation", enabled: true, variant: "secondary", roleKeys: adminRoles },
    { id: "print-location-labels", label: "Imprimir etiquetas", kind: "defined", actionType: "operation", enabled: true, variant: "secondary", roleKeys: operationRoles },
    { id: "delete-location", label: "Eliminar ubicación", kind: "defined", actionType: "operation", enabled: true, variant: "danger", roleKeys: operationRoles },
  ],
  movements: [
    { id: "new-movement", label: "Nuevo movimiento", kind: "defined", actionType: "operation", enabled: true, variant: "primary", roleKeys: operationRoles },
    { id: "confirm-movement", label: "Confirmar seleccionados", kind: "defined", actionType: "operation", enabled: true, variant: "secondary", roleKeys: operationRoles },
  ],
  inventory: [
    { id: "new-inventory-count", label: "Nuevo conteo", kind: "defined", actionType: "operation", enabled: true, variant: "primary", roleKeys: operationRoles },
    { id: "approve-differences", label: "Aprobar diferencias", kind: "defined", actionType: "operation", enabled: true, variant: "secondary", roleKeys: operationRoles },
  ],
  queries: [
    { id: "new-query", label: "Nueva consulta", kind: "defined", actionType: "operation", enabled: true, variant: "primary", roleKeys: adminRoles },
    { id: "test-query", label: "Probar consulta", kind: "defined", actionType: "operation", enabled: true, variant: "secondary", roleKeys: adminRoles },
  ],
  users: [
    { id: "new-user", label: "Nuevo usuario", kind: "defined", actionType: "operation", enabled: true, variant: "primary", roleKeys: adminRoles },
    { id: "expire-sessions", label: "Cerrar sesiones", kind: "defined", actionType: "operation", enabled: true, variant: "secondary", roleKeys: adminRoles },
  ],
  products: [
    { id: "new-product", label: "Nuevo artículo", kind: "defined", actionType: "operation", enabled: true, variant: "primary", roleKeys: operationRoles },
    { id: "edit-record", label: "Editar artículo", kind: "defined", actionType: "operation", enabled: true, variant: "secondary", roleKeys: operationRoles },
    { id: "import-products", label: "Importar artículos", kind: "defined", actionType: "operation", enabled: true, variant: "secondary", roleKeys: adminRoles },
  ],
  replenishment: [
    { id: "generate-replenishment", label: "Generar reposición", kind: "defined", actionType: "operation", enabled: true, variant: "primary", roleKeys: operationRoles },
    { id: "assign-replenishment", label: "Asignar tarea", kind: "defined", actionType: "operation", enabled: true, variant: "secondary", roleKeys: operationRoles },
  ],
  suppliers: [
    { id: "new-supplier", label: "Nuevo proveedor", kind: "defined", actionType: "operation", enabled: true, variant: "primary", roleKeys: adminRoles },
  ],
  customers: [
    { id: "new-customer", label: "Nuevo cliente", kind: "defined", actionType: "operation", enabled: true, variant: "primary", roleKeys: adminRoles },
  ],
  integrations: [
    { id: "run-integration", label: "Ejecutar sincronización", kind: "defined", actionType: "operation", enabled: true, variant: "primary", roleKeys: adminRoles },
    { id: "retry-integration", label: "Reintentar fallidos", kind: "defined", actionType: "operation", enabled: true, variant: "secondary", roleKeys: adminRoles },
  ],
  audit: [
  ],
  roles: [
    { id: "new-role", label: "Nuevo rol", kind: "defined", actionType: "operation", enabled: true, variant: "primary", roleKeys: adminRoles },
  ],
};

export const getDefaultPageActions = (resource: WorkspaceResource) => DEFAULT_PAGE_ACTIONS[resource].map((action) => ({ ...action, roleKeys: action.roleKeys ? [...action.roleKeys] : undefined }));
