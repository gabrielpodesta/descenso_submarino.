# ROV SuBastian · Descenso a los cañones de Chubut

Interactivo con modelo 3D y relato controlado por scroll. Versión del 20 de diciembre de 2026.

## Vista local

Desde esta carpeta, ejecutar:

```sh
python3 -m http.server 8765
```

Abrir http://localhost:8765. Requiere conexión a Internet para cargar Three.js desde su CDN.

## Archivos

- `index.html`: presentación y estilos.
- `minimal.js`: escena, animaciones y secuencia de scroll.
- `assets/`: modelo optimizado, imágenes, SVG y datos del relieve utilizados por el interactivo.

El modelo editable de Blender se conserva por separado. Esta carpeta contiene la versión web.
