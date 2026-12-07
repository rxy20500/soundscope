# SoundScope

![Portada SoundScope](https://raw.githubusercontent.com/rxy20500/soundscope/main/portada.png)

SoundScope es un explorador musical estático para buscar canciones en el catálogo público de iTunes, escuchar vistas previas y guardar una colección personal en el navegador.

## Estructura

```text
index.html
assets/
  css/
    tokens.css
    layout.css
    components.css
  js/
    api.js
    storage.js
    ui.js
    app.js
```

## Ejecución

Sirve la carpeta desde un servidor web local (por ejemplo, Apache de XAMPP) y abre `index.html` desde ese servidor. Los módulos ES y las solicitudes `fetch` se prueban mejor en `http://localhost`; abrir el archivo directamente mediante `file://` puede bloquear módulos o solicitudes por las políticas del navegador.

No se necesita instalar dependencias ni configurar una clave. La búsqueda usa `https://itunes.apple.com/search` con `media=music`, `entity=song` y un máximo de 18 resultados. La disponibilidad de resultados, previews y portadas depende de iTunes y de la región.

## Funcionalidades

- Búsqueda con espera de 400 ms, cancelación de solicitudes anteriores y estados de carga, error y resultados vacíos.
- Paginación incremental con “Cargar más”, concatenación sin duplicados y sin interrumpir la reproducción.
- Ordenación local por relevancia, fecha de lanzamiento, duración o título, combinable con el filtro de género.
- Filtro por género, colección personal, y vistas de cuadrícula o lista compacta.
- Reproducción de `previewUrl` con progreso, volumen, pausa y estado de la pista activa.
- Favoritos persistidos en `localStorage` (`soundscope.collection.v1`).
- Importación validada y fusión sin duplicados, además de exportación de la colección a `soundscope-collection.json`.
- Ficha técnica con álbum, fecha, duración, género, precio, país y enlace al catálogo.
- Búsqueda de artista o álbum desde la ficha y atajos de teclado para reproducción, búsqueda y cierre del diálogo.
- Interfaz adaptable a escritorio y móvil; sin framework de interfaz ni dependencias externas.

## Módulos

- `api.js`: consulta y valida la respuesta del catálogo iTunes, incluida la paginación por `offset`.
- `storage.js`: lee, actualiza, valida e importa la colección local con tolerancia a datos corruptos o almacenamiento no disponible.
- `ui.js`: crea tarjetas, estados, controles de importación/exportación y ficha usando nodos DOM.
- `app.js`: coordina búsqueda, paginación, orden, filtros, colección, atajos, ficha y reproducción.
