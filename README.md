# Mine-imator MCP

**Servidor MCP para que agentes de IA creen y animen escenas de [Mine-imator](https://www.mineimator.com/).**
Funciona con Claude (Desktop y Code), Cursor, VS Code, Windsurf, Cline, LM Studio y cualquier cliente compatible con el [Model Context Protocol](https://modelcontextprotocol.io).

> *English summary below.*

Pídele a tu agente algo como:

> Crea un proyecto "Duelo" con un suelo de pasto, cuatro aldeanos golpeando a un golem de hierro hasta que cae, una cámara que gire alrededor y el cielo al atardecer.

…y el agente construye el proyecto `.miproject`: coloca personajes, bloques, ítems, luces y cámaras, y anima cada parte del cuerpo con keyframes. Después lo abres en Mine-imator para verlo o renderizarlo.

---

## Cómo funciona

Mine-imator no tiene una API de scripting. Este servidor lee y escribe directamente los archivos de proyecto **`.miproject`** (JSON). El formato se tomó del código fuente original de Mine-imator 2.0 ([stuffbydavid/mine-imator](https://github.com/stuffbydavid/mine-imator)): nombres de valores, tipos de objetos, keyframes, transiciones y orientación de la cámara.

- No necesita que Mine-imator esté abierto.
- Lee los personajes, bloques e ítems de los assets de Minecraft que trae tu instalación.
- Las partes del cuerpo que no animes las regenera Mine-imator al abrir el proyecto.
- Guarda una copia de seguridad de cada proyecto antes de modificarlo.

Probado con **Mine-imator Vexel Build 1.3.8** (assets de Minecraft 26.3) en Windows. También debería funcionar con Mine-imator 2.0 original, porque usa el mismo formato de proyecto.

## Requisitos

- [Node.js](https://nodejs.org) 18 o superior
- Mine-imator instalado

## Instalación

```bash
git clone https://github.com/Wallecabj12/mineimator-mcp.git
cd mineimator-mcp
npm install
npm test
```

`npm test` crea un proyecto de prueba en una carpeta temporal y ejecuta todas las herramientas.

Para que el servidor encuentre Mine-imator, haz una de estas dos cosas:

- **Opción A:** clona el repositorio **dentro de la carpeta de instalación** de Mine-imator, junto al `.exe`. Se detecta solo.
- **Opción B:** define la variable de entorno `MINEIMATOR_DIR` con la carpeta de instalación.

| Variable | Uso |
|---|---|
| `MINEIMATOR_DIR` | Carpeta de instalación de Mine-imator (la que contiene `Data/Minecraft`) |
| `MINEIMATOR_PROJECTS_DIR` | Carpeta de proyectos (por defecto `<instalación>/Projects`) |
| `MINEIMATOR_EXE` | Ruta del ejecutable, si no se detecta solo |
| `MINEIMATOR_MAX_BACKUPS` | Copias de seguridad que se guardan por proyecto (por defecto 10) |

## Conectarlo a tu agente

El servidor usa **stdio**. En los ejemplos, cambia las rutas por las tuyas.

### Claude Code

```bash
claude mcp add mineimator --scope user -e MINEIMATOR_DIR="C:/Ruta/a/Mine-imator" -- node "C:/Ruta/a/mineimator-mcp/src/index.js"
```

### Claude Desktop

Abre *Configuración → Desarrollador → Editar configuración* (`claude_desktop_config.json`) y agrega:

```json
{
  "mcpServers": {
    "mineimator": {
      "command": "node",
      "args": ["C:\\Ruta\\a\\mineimator-mcp\\src\\index.js"],
      "env": { "MINEIMATOR_DIR": "C:\\Ruta\\a\\Mine-imator" }
    }
  }
}
```

Reinicia Claude Desktop.

### Cursor, Windsurf, Cline, LM Studio y otros

Usan el mismo bloque `mcpServers` de arriba. En Cursor el archivo es `~/.cursor/mcp.json`.

### VS Code (modo agente de Copilot)

`.vscode/mcp.json`:

```json
{
  "servers": {
    "mineimator": {
      "type": "stdio",
      "command": "node",
      "args": ["C:\\Ruta\\a\\mineimator-mcp\\src\\index.js"],
      "env": { "MINEIMATOR_DIR": "C:\\Ruta\\a\\Mine-imator" }
    }
  }
}
```

## Herramientas

| Herramienta | Qué hace |
|---|---|
| `mineimator_info` | Rutas, versión de assets de Minecraft y si Mine-imator está abierto |
| `list_projects`, `create_project`, `get_project` | Listar, crear y resumir proyectos (árbol de objetos y keyframes) |
| `open_in_mineimator` | Abrir el proyecto en Mine-imator |
| `list_assets` | Personajes, bloques especiales, bloques, ítems, presets de partículas, biomas, transiciones y nombres de valores |
| `get_model_parts` | Árbol de partes del cuerpo de un modelo (cabeza, brazos, piernas…) |
| `add_character`, `add_special_block` | Jugadores y mobs con su variante o profesión; cofres, camas, puertas… |
| `add_block`, `add_item`, `add_shape`, `add_text` | Bloques (con repetición para suelos y paredes), ítems, formas primitivas y texto |
| `add_camera`, `add_light`, `add_folder` | Cámaras con `look_at`, luces puntuales y de foco, carpetas para agrupar |
| `add_scenery`, `add_particles`, `add_audio`, `add_custom_model` | Construcciones `.schematic`/`.nbt`, partículas, sonido y modelos `.mimodel`/`.obj` |
| `set_keyframes` | Crear o editar keyframes en lote: posición, rotación, escala, `look_at`, transición o cualquier valor |
| `delete_keyframes`, `shift_keyframes` | Borrar keyframes o desplazarlos en el tiempo |
| `get_timeline`, `update_timeline`, `delete_timeline`, `duplicate_timeline` | Inspeccionar, editar, borrar y duplicar objetos (con sus hijos y su animación) |
| `set_background`, `set_project_settings`, `add_marker` | Cielo, hora, niebla y bioma; resolución, FPS, render y cámara activa; marcadores |
| `get_raw_json`, `set_raw_json` | Acceso directo al JSON para lo que no cubran las demás herramientas |

## Convenciones

- **Coordenadas** como en el editor de Mine-imator: `[x, y, z]` con **Y hacia arriba**. **16 unidades = 1 bloque**.
- **Bloques:** Mine-imator coloca cada bloque centrado en su `position` (el centro de la base de todo el bloque repetido). Para construir en cuadrícula, usa `corner: [x, y, z]` en `add_block`: es la esquina mínima, y los múltiplos de 16 encajan entre sí. Los estados que no indiques toman su valor por defecto (por ejemplo, los troncos quedan verticales).
- **Rotaciones** en grados `[x, y, z]`.
- **Frames** enteros. El `tempo` del proyecto son los frames por segundo (24 por defecto).
- **Partes del cuerpo:** se nombran `"<personaje>/<parte>"`, por ejemplo `"Steve/right_arm"` o `"Golem/head"`. Las posiciones de las partes son desplazamientos desde su pose de reposo.
- **Transiciones:** `linear`, `instant`, `bezier`, `easeinoutquad`, `easeoutbounce`… (`list_assets` → `transitions`).
- **Valores crudos** (`values`): cualquier nombre de `list_assets` → `values`, por ejemplo `ALPHA`, `RGB_MUL`, `MIX_COLOR`, `MIX_PERCENT`, `CAM_FOV`, `LIGHT_STRENGTH`, `BEND_ANGLE_X` o `VISIBLE`.

## Ejemplos

[`examples/villagers_vs_golem.js`](examples/villagers_vs_golem.js) se conecta al servidor como lo haría un agente y crea una animación de 7 segundos. Cuatro aldeanos (herrero, granjero, carnicero y albañil) golpean a un golem de hierro, que se pone rojo con cada golpe y al final cae de espaldas. Después los aldeanos celebran, mientras una cámara gira alrededor de la escena.

```bash
node examples/villagers_vs_golem.js
```

[`examples/en_esta_aldea.js`](examples/en_esta_aldea.js) crea un video corto vertical (1080×1920, unos 23 segundos), al estilo de los virales *"En este pueblo..."*. En esta aldea, si Steve estornuda, todos los aldeanos salen volando, el golem tiene que atraparlos y las gallinas le cobran una esmeralda. Tiene una aldea con casas, árboles y caminos, y seis planos con cortes de cámara. La narración se añade después, en el editor de video.

```bash
node examples/en_esta_aldea.js
```

## Limitaciones

- **Si Mine-imator tiene el proyecto abierto,** ciérralo y vuelve a abrirlo para ver los cambios del agente. No guardes desde Mine-imator antes de reabrir, o sobrescribirá esos cambios.
- **Las copias de seguridad** se guardan en `<carpeta del proyecto>/.mcp-backups/`.
- **El render final** se hace desde Mine-imator. El servidor no renderiza video ni imágenes.
- **El sentido de los giros:** el signo de algunas rotaciones (por ejemplo, hacia dónde gira un brazo) depende del modelo. Conviene revisarlo en el editor.
- **El ejecutable:** `open_in_mineimator` y la detección de si la app está abierta solo funcionan en Windows. El resto funciona en cualquier sistema.

---

## English summary

**Mine-imator MCP** is a Model Context Protocol server that lets AI agents (Claude, Cursor, VS Code Copilot, etc.) build and animate [Mine-imator](https://www.mineimator.com/) scenes. Mine-imator has no scripting API, so the server edits `.miproject` files (JSON) directly, following the format of the original Mine-imator 2.0 source. Agents can add characters, mobs, blocks, items, shapes, text, cameras, lights, particles, schematics and audio, and keyframe any value, including individual body parts (`"Steve/right_arm"`). Coordinates follow the editor convention (`[x, y, z]`, Y up, 16 units = 1 block).

```bash
git clone https://github.com/Wallecabj12/mineimator-mcp.git && cd mineimator-mcp && npm install
claude mcp add mineimator -e MINEIMATOR_DIR="/path/to/Mine-imator" -- node /path/to/mineimator-mcp/src/index.js
```

Tested with Mine-imator Vexel Build 1.3.8 on Windows.

## Créditos

- [Mine-imator](https://github.com/stuffbydavid/mine-imator) por David Andrei y colaboradores. Este proyecto no está afiliado a Mine-imator ni a Vexel Build.
- Minecraft es una marca de Mojang Studios. Este proyecto no está afiliado a Mojang ni a Microsoft.

## Licencia

[MIT](LICENSE)
