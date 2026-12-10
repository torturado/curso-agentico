# Dentro del bucle

Curso interactivo en español sobre agentes LLM: tokens y plantillas de chat, llamadas a herramientas, el harness, memoria y contexto, razonamiento y reflexión, MCP y Skills, varios agentes, evaluación y seguridad.

Todo se ejecuta en el navegador. Las simulaciones usan un modelo guionizado y determinista que emite mensajes con el formato real de las APIs; no hay llamadas a ningún proveedor.

## Desarrollo

```sh
pnpm install
pnpm dev        # servidor de desarrollo
pnpm check      # tipos, lint y formato
pnpm build      # build estático en dist/
```

## Estructura

- `src/content/NN-slug.mdx`: el texto de cada módulo. El orden y los metadatos están en `src/course/modules.ts`.
- `src/widgets/<slug>/`: los widgets interactivos de cada módulo.
- `src/agent/`: el formato canónico de mensajes, la validación de herramientas y el harness simulado que usan los widgets.
- `src/exercises/<id>/`: cada ejercicio de código, con `starter.js`, `solution.js` y `tests.ts`. Los tests se ejecutan en un Web Worker con límite de tiempo.
- `src/components/lesson/`: objetivos, predicciones, cuestionarios, notas y fuentes.

El progreso de cada lector se guarda solo en su navegador.
