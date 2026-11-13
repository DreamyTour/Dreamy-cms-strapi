## Biblioteca de imágenes del editor

El CMS conserva por defecto la biblioteca de medios anterior de Strapi mediante
`config/features.ts`. Así, al insertar una imagen en el blog se puede abrir o
crear una carpeta, subir imágenes dentro de ella y seleccionarlas desde el mismo
selector. El usuario del panel necesita permisos para subir archivos y crear
carpetas.

La opción oficial `useLegacyMediaLibrary` está disponible en Strapi 5.62.0 y no
requiere modificar dependencias. `USE_LEGACY_MEDIA_LIBRARY=true` permite activarla
explícitamente en el entorno; si la variable no existe, también queda activada.
El valor `false` vuelve a la interfaz nueva.

Después de desplegar este archivo, reinicia Strapi y recarga el panel. En Docker,
reconstruye la imagen para incluir la configuración:

```sh
docker compose up -d --build cms
```

Comprobación manual: abre una entrada de blog, inserta una imagen, entra en una
carpeta y usa la opción para añadir archivos. Comprueba que el archivo se guarda
en esa carpeta y que se puede insertar en el contenido.

### Subidas en desarrollo local

Si no están completas las variables `CF_ACCESS_KEY_ID`, `CF_ACCESS_SECRET`,
`CF_ENDPOINT` y `CF_BUCKET`, el entorno de desarrollo guarda las nuevas subidas
en `public/uploads`. Las carpetas de la biblioteca se organizan en Strapi. Estas
subidas locales no se transfieren automáticamente a R2 al desplegar.

En producción se usa Cloudflare R2 por defecto y se requieren esas cuatro
variables. Configura también `CF_PUBLIC_ACCESS_URL` con la URL pública de los
archivos. Si falta la configuración requerida de R2, el servidor muestra un error
al iniciar en lugar de fallar durante una subida.
La validación se ejecuta al arrancar el servidor, no al compilar el panel: la
imagen Docker se puede construir sin incluir las credenciales de R2. Compose
las entrega al contenedor mediante `env_file` al ejecutarlo.

Puedes elegir explícitamente `UPLOAD_PROVIDER=local` o
`UPLOAD_PROVIDER=strapi-provider-cloudflare-r2` en el entorno. Con la configuración
completa de R2, desarrollo también usa R2 por defecto.

## Editor del mapa de tours en producción

En el `.env` del CMS, configura la URL de la web que sirve `/cms/map-editor`:

```dotenv
STRAPI_ADMIN_TOUR_MAP_FRONTEND_URL=https://dreamy.tours
```

Docker Compose pasa esta variable tanto al build del panel como al servidor en
ejecución. Si cambia, reconstruye y recrea el contenedor del CMS:

```sh
docker compose up -d --build cms
```

Reiniciar el contenedor o configurar la variable solamente en el Worker de la
web no actualiza el panel ya compilado. Si construyes la imagen sin Compose,
pasa `--build-arg STRAPI_ADMIN_TOUR_MAP_FRONTEND_URL=https://dreamy.tours` a
`docker build` y configura también la variable en el entorno de ejecución del CMS
para que su política de seguridad permita cargar el iframe.

# 🚀 Getting started with Strapi

Strapi comes with a full featured [Command Line Interface](https://docs.strapi.io/dev-docs/cli) (CLI) which lets you scaffold and manage your project in seconds.

### `develop`

Start your Strapi application with autoReload enabled. [Learn more](https://docs.strapi.io/dev-docs/cli#strapi-develop)

```
npm run develop
# or
yarn develop
```

### `start`

Start your Strapi application with autoReload disabled. [Learn more](https://docs.strapi.io/dev-docs/cli#strapi-start)

```
npm run start
# or
yarn start
```

### `build`

Build your admin panel. [Learn more](https://docs.strapi.io/dev-docs/cli#strapi-build)

```
npm run build
# or
yarn build
```

## ⚙️ Deployment

Strapi gives you many possible deployment options for your project including [Strapi Cloud](https://cloud.strapi.io). Browse the [deployment section of the documentation](https://docs.strapi.io/dev-docs/deployment) to find the best solution for your use case.

```
yarn strapi deploy
```

## 📚 Learn more

- [Resource center](https://strapi.io/resource-center) - Strapi resource center.
- [Strapi documentation](https://docs.strapi.io) - Official Strapi documentation.
- [Strapi tutorials](https://strapi.io/tutorials) - List of tutorials made by the core team and the community.
- [Strapi blog](https://strapi.io/blog) - Official Strapi blog containing articles made by the Strapi team and the community.
- [Changelog](https://strapi.io/changelog) - Find out about the Strapi product updates, new features and general improvements.

Feel free to check out the [Strapi GitHub repository](https://github.com/strapi/strapi). Your feedback and contributions are welcome!

## ✨ Community

- [Discord](https://discord.strapi.io) - Come chat with the Strapi community including the core team.
- [Forum](https://forum.strapi.io/) - Place to discuss, ask questions and find answers, show your Strapi project and get feedback or just talk with other Community members.
- [Awesome Strapi](https://github.com/strapi/awesome-strapi) - A curated list of awesome things related to Strapi.

---

<sub>🤫 Psst! [Strapi is hiring](https://strapi.io/careers).</sub>
