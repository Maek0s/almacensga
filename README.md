# Almacén SGA — prueba local

Prueba mínima del monorepo con React/Vite, Express, Prisma, PostgreSQL y Caddy.

## Contexto del proyecto

La documentación reutilizable para nuevas sesiones está en [docs/contexto](./docs/contexto/):

- [CONTEXTO.md](./docs/contexto/CONTEXTO.md): arquitectura, decisiones y estado actual.
- [PENDIENTES.md](./docs/contexto/PENDIENTES.md): backlog de trabajo.
- [PRODUCCION.md](./docs/PRODUCCION.md): despliegue aislado o publicado con Docker y HTTPS.

## Dominio local

Añade estas entradas al archivo de hosts de Windows (`C:\\Windows\\System32\\drivers\\etc\\hosts`). La forma recomendada es abrir PowerShell como Administrador y ejecutar:

```powershell
.\scripts\setup-hosts.ps1
```

También puedes añadirlas manualmente:

```text
127.0.0.1 almacensga.es
127.0.0.1 api.almacensga.es
```

La aplicación quedará disponible en:

- `http://almacensga.es`
- `http://api.almacensga.es/api/health`

## Arranque

```powershell
docker compose up --build
```

Servicios directos para diagnóstico:

- Frontend Vite: `http://localhost:5173`
- API Express: `http://localhost:3000/api/health`
- PostgreSQL: `localhost:5432`

Para detenerlo:

```powershell
docker compose down
```

En una instalación nueva, prepara ambos entornos. DEMO conserva el volumen original y Desarrollo usa su propio PostgreSQL y volumen.

```powershell
docker compose exec api npx prisma db push
docker compose exec api npm run prisma:seed
docker compose exec api-development npx prisma db push
docker compose exec api-development npm run prisma:seed
```

Si DEMO ya tiene datos, aplica el esquema y usa `npm run prisma:seed -- --sites-only` dentro del contenedor correspondiente. Este modo crea el segundo centro y las vistas nuevas, sin volver a cargar el stock del primero.

Credenciales demo:

```text
Gestor de almacén: jgarcia / demo123
Developer: adev / demo123
Implantador: powner / demo123
```

Selecciona el entorno y la instalación en el login. Zaragoza usa una paleta y un panel distintos. Developer e Implantador pueden configurar colores, gráficos y pantallas por rol desde **Configuración**. En cada pantalla, **Configurar vista** edita la configuración de columnas y admite importar y exportar JSON. **Registros** muestra la actividad filtrada de la instalación, incluida una categoría específica para eliminaciones.

En **Expediciones**, selecciona una fila y abre **Conteo por artículo**. Puedes asociar los SKU del catálogo con sus cantidades previstas y registrar las unidades contadas de cada uno.

Antes del primer commit en un clon, instala las dependencias con Node.js 22 y activa el hook:

```powershell
npm ci
npm run hooks:install
```

Al hacer commit, Git revisa el formato del diff preparado, los tipos y la compilación. GitHub Actions comprueba el código subido a cualquier rama y los pull requests en una base PostgreSQL temporal, con pruebas de API y comprobaciones de arranque y rendimiento.

Verificaciones reproducibles:

```powershell
npm run lint
npm run build
npm run test:e2e
npm run test:perf
docker compose exec api npm test
```

El inventario completo de pantallas y funcionalidades está en [docs/contexto/INVENTARIO-FUNCIONAL.md](docs/contexto/INVENTARIO-FUNCIONAL.md).
