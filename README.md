# Sistema para gimnasios (Becker Design)

Nombre provisorio: **Atlas** (se cambia en `compartido/config.js` → `nombreSistema`).

## Qué hay

| Carpeta | Para qué |
|---|---|
| `admin/` | Tu panel: gimnasios, planes, interruptores de funciones, estado y pagos. |
| `app/` | La app de cada gimnasio. Al abrir o recargar (F5) lee sus funciones. |
| `404.html` | Hace funcionar las direcciones cortas: `dominio.com/gimnasio-focus` abre la app de ese gimnasio. |
| `compartido/` | Configuración, catálogo de funciones/planes y acceso a datos. Lo usan las dos. |
| `firestore.rules` | Reglas de seguridad de la base. |
| `ARQUITECTURA.md` | Diseño completo y etapas. |

## Probar ahora (modo demo, sin Firebase)

Mientras `apiKey` diga `COMPLETAR` en `compartido/config.js`, todo funciona en modo demo: los datos quedan en el navegador.

1. Abrí `admin/index.html` en el navegador. Entrás con `admin@demo.com` / `demo1234`.
2. Abrí un gimnasio, tocá **Abrir** para ver su app en otra pestaña.
3. En el panel, prendé o apagá una función. En la pestaña de la app apretá **F5**: el menú cambia.

Panel y app tienen que abrirse desde la misma carpeta y el mismo navegador (en demo comparten los datos del navegador).

## Pasar a modo real (Firebase de Becker Design)

Lo hacés vos una sola vez. No uses el Firebase de Fitness Salud: es del cliente.

1. Entrá a https://console.firebase.google.com con tu cuenta y creá un proyecto nuevo (por ejemplo `becker-gimnasios`). Analytics no hace falta.
2. **Build > Authentication > Comenzar > Correo electrónico/contraseña > Habilitar.**
3. **Authentication > Usuarios > Agregar usuario:** tu email y una contraseña fuerte. Copiá el **UID** que aparece.
4. **Build > Firestore Database > Crear base de datos**, modo producción, ubicación `southamerica-east1` (São Paulo, la más cercana).
5. En Firestore, **Iniciar colección** `admins`, ID del documento = tu **UID**, un campo cualquiera (por ejemplo `nombre: "Becker"`).
6. **Reglas:** pegá el contenido de `firestore.rules` y tocá **Publicar**.
7. **Configuración del proyecto (engranaje) > Tus apps > Web (`</>`)**, registrá la app y copiá el bloque `firebaseConfig` en `compartido/config.js` (reemplaza los `COMPLETAR`).
8. Si lo publicás en GitHub Pages: **Authentication > Configuración > Dominios autorizados** y agregá `beckerlastrelaureano.github.io`.

Desde ahí el panel pide tu email y contraseña reales, y cada gimnasio ve sus cambios al recargar.

Para forzar la demo con Firebase ya configurado: agregá `?demo` a la dirección.

## Un solo dominio para todos

Decisión del 2026-11-18: un solo sistema y un solo dominio. Los gimnasios se adaptan al sistema (logo, color, actividades y precios), sin código propio por cliente. Un pedido a medida se convierte en una función del catálogo con su interruptor.

- Gimnasio: `dominio.com/identificador` (ejemplo `dominio.com/gimnasio-focus`). Ese enlace va en el QR y en el Instagram del gimnasio.
- Panel de Becker Design: `dominio.com/admin`.
- Página de venta (planes y funciones): `dominio.com/`. Planes y precios salen de `compartido/catalogo.js`; el WhatsApp de ventas, de `compartido/config.js`.
- Los identificadores `admin`, `app`, `compartido` y `sitio` están reservados.
- Se resuelve con `404.html`, así que funciona en GitHub Pages y en cualquier hosting que sirva ese archivo cuando una página no existe.

## Quién entra a la app de un gimnasio

Todos entran por `dominio.com/identificador`, con su DNI:

- **Dueño:** su DNI se carga al crear el gimnasio en el panel. La primera vez crea su contraseña. Ve todo lo que el plan permite.
- **Profe / carga de alumnos:** los da de alta el dueño en *Profes*. Solo si el gimnasio tiene activa la función "Profes y roles".
- **Alumno:** lo da de alta el dueño (o carga de alumnos) con un **PIN de 4 números**. Entra con DNI + PIN. El PIN se muestra una sola vez; si se lo olvida, el dueño le da uno nuevo desde Editar alumno. Ve su cuota, su rutina y sus clases, según las funciones activas.
- **Profes:** la primera vez entran con su DNI y crean su contraseña. Conviene que entren apenas se los da de alta (hasta entonces tienen una contraseña provisoria).

**Exportar datos:** en el panel, ficha del gimnasio > *Exportar a Excel*. Una hoja por tema: alumnos, pagos, asistencia, turnos, rutinas, equipo y pagos a profes.

Cada gimnasio tiene sus datos aparte (`gimnasios/{gid}/...`). En demo, cada uno tiene su propia base en el navegador y arranca con datos de ejemplo.

Demo: dueño `20111222` y profe `27333444` (la primera vez crean su contraseña) · carga `26111000` · alumno `28999111` con PIN `1234`.

## Sumar una función nueva

En `compartido/catalogo.js`: agregala a `FUNCIONES` (con `lista: false` mientras no esté programada) y marcá en `PLANES` en qué planes viene. Aparece sola en el panel y en la app.
