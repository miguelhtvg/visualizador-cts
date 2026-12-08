# Visualizador CTS

Web app para estudiar y preparar el briefing de un **Critical Terrain Scenario** (CTS): lee la página "CRITICAL TERRAIN SCENARIO" de un plan de vuelo y la muestra por tramos entre decision points, con el aeropuerto de desvío, CONT TO / RETURN TO / VIA, MSA, márgenes de terreno y combustible.

**No válida para la operación. No sustituye a los procedimientos oficiales.**

## Uso
- **PDF**: carga el PDF del plan de vuelo; la app busca la página CTS.
- **Foto** (beta): reconocimiento de texto en el propio dispositivo. Revisa siempre los números antes de procesar.
- **Pegar texto**.
- **Perfil de oxígeno** (opcional): escalones minuto/FL que se guardan solo en el dispositivo y se pueden exportar o importar como archivo.

Nada se envía a ningún servidor: los planes de vuelo y perfiles se guardan solo en el navegador del dispositivo. Tras la primera carga funciona sin conexión.

## Instalar en iPad
Abre la URL en Safari → Compartir → Añadir a pantalla de inicio.

## Librerías incluidas
pdf.js 3.11.174 y tesseract.js 5.1.1 (Apache-2.0), en `vendor/`.
