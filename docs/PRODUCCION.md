# Despliegue de Almacén SGA

La aplicación queda preparada para dos escenarios:

- **Entorno aislado**: Docker Compose, PostgreSQL local y `INTEGRATION_EXECUTION_MODE=SIMULATED`. No necesita Internet salvo para descargar las imágenes inicialmente. El soporte se guarda en la auditoría local si `SUPPORT_WEBHOOK_URL` está vacío.
- **Entorno publicado**: `docker-compose.production.yml`, Caddy como proxy HTTPS y un dominio público apuntando al servidor. Caddy obtiene y renueva automáticamente el certificado cuando los puertos 80 y 443 están accesibles.

## Publicación con Docker

1. Instala Docker Engine o Docker Desktop en el servidor y clona el repositorio.
2. Crea un `.env` a partir de `.env.example` y cambia como mínimo:

```text
POSTGRES_DB=almacensga
POSTGRES_USER=almacensga
POSTGRES_PASSWORD=una-contraseña-larga-y-unica
DATABASE_URL=postgresql://almacensga:contraseña-url-encoded@postgres:5432/almacensga?schema=public
PUBLIC_DOMAIN=sga.example.com
ACME_EMAIL=soporte@example.com
```

En `PUBLIC_DOMAIN` no debe haber espacios.
La contraseña de `DATABASE_URL` debe estar codificada para URL si contiene caracteres como `@`, `:` o `/`.

3. Aplica el esquema y prepara el usuario inicial solo si se trata de una instalación demo:

```powershell
docker compose -f docker-compose.production.yml run --rm api npx prisma db push
docker compose -f docker-compose.production.yml run --rm api npm run prisma:seed
```

4. Levanta la instalación:

```powershell
docker compose -f docker-compose.production.yml up -d --build
docker compose -f docker-compose.production.yml ps
```

5. Crea un registro DNS `A` o `AAAA` para `PUBLIC_DOMAIN` apuntando al servidor. Cuando la propagación termine, la aplicación estará en `https://PUBLIC_DOMAIN`.

## Antes de usar datos reales

- Sustituir el seed demo por una migración de datos controlada. El esquema actual todavía no tiene un historial Prisma de migraciones versionado.
- Mantener `INTEGRATION_EXECUTION_MODE=SIMULATED` hasta configurar y probar endpoints reales SOAP/REST.
- Configurar `SUPPORT_WEBHOOK_URL` solo con un endpoint interno HTTPS. Sin webhook, soporte puede localizar el incidente en `AuditEvent` usando la referencia mostrada al operario.
- Programar copias de PostgreSQL fuera del volumen Docker y comprobar periódicamente una restauración.
- No subir `.env`, contraseñas, tokens ni capturas de soporte al repositorio.

## CI de GitHub

El workflow `.github/workflows/ci.yml` ejecuta instalación limpia, chequeo de tipos, compilación, pruebas API y comprobaciones de arranque y rendimiento en cada push a una rama y en cada pull request. Las pruebas usan PostgreSQL temporal de CI.

El workflow `.github/workflows/pages.yml` publica el frontend en GitHub Pages tras una ejecución correcta de CI para un cambio en `master`. Habilita **GitHub Actions** como fuente en **Settings → Pages**. GitHub Pages sirve la interfaz React. El login y las operaciones usan las API de cada entorno.

## API gratuita y base de datos Neon

El Blueprint `render.yaml` define dos servicios Docker, uno para DEMO y otro para Desarrollo. Cada servicio usa su propia base PostgreSQL y recibe su cadena de conexión como secreto `DATABASE_URL`.

1. Aprovisiona dos bases PostgreSQL independientes en Neon y guarda sus cadenas de conexión como secretos.
2. Conecta el repositorio de GitHub a Render y sincroniza el Blueprint. Asigna las conexiones de DEMO y Desarrollo a `almacensga-api` y `almacensga-api-development`, respectivamente.
3. Crea las variables de GitHub Actions `VITE_API_URL` y `VITE_DEVELOPMENT_API_URL` con la URL base del servicio correspondiente. Escribe solo el origen HTTPS, sin la ruta `/api`.
4. Prepara el esquema de cada base. En una base de prueba nueva ejecuta `npm run prisma:seed --workspace=@almacensga/api` después de `npm run prisma:push --workspace=@almacensga/api`. En una DEMO existente, usa el modo `--sites-only` del seed tras aplicar el esquema.

El plan gratuito de Render no admite comandos de predespliegue. Los cambios de base se ejecutan desde un entorno autorizado que llegue a Neon, como un trabajo de GitHub Actions protegido con secretos por entorno. Aplica los cambios compatibles antes de publicar la API que los utiliza. [Despliegues de Render](https://render.com/docs/deploys#pre-deploy-command)

## Actualizar la web sin entrar al servidor

1. Abre y revisa un pull request en GitHub. CI comprueba tipos, compilación, pruebas de API y smoke.
2. Fusiona el cambio en `master`. GitHub Actions despliega la versión verificada en Pages. En Render, los servicios conectados a GitHub siguen el modo **After CI Checks Pass** declarado en el Blueprint. [Publicación con GitHub Actions](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages) · [Despliegue tras CI en Render](https://render.com/docs/deploys#integrating-with-ci)
3. Verifica el acceso a cada entorno después del despliegue. Para recuperar una versión previa, revierte el cambio en GitHub y ejecuta el mismo flujo.

Con el Compose de producción, activa el perfil `development` y proporciona `DATABASE_URL_DEVELOPMENT` si vas a habilitar Desarrollo. El proxy sirve ese entorno por `/dev-api` y DEMO por `/api`.
