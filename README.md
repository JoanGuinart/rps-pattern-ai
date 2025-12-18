## Piedra · Papel · Tijera · IA

Juego de Rock–Paper–Scissors con IA en Next.js. La IA explica su jugada de forma breve y “humana”. El juego mantiene contadores de movimientos (rock/paper/scissors), victorias de cada jugador, y empates; resalta en verde al jugador que va ganando.

### Características
- IA con explicación corta en español por jugada.
- Contadores por jugador: rock, paper, scissors y wins.
- Contador central de empates (draws).
- Destacado visual del líder (winner) con fondo verde.
- Flujo robusto: si el modelo falla o tarda, el juego responde igual con un fallback rápido.

## Requisitos
- Node.js 18+ (recomendado 20+)
- npm

## Inicio rápido
1) Instalar dependencias:

```bash
npm install
```

2) Configurar variables de entorno: copia el ejemplo y complétalo:

```bash
cp .env.example .env.local
```

Edita `.env.local` y añade tu `HF_TOKEN` y `HUGGINGFACE_MODEL` (ver sección Variables de entorno).

3) Ejecutar en desarrollo:

```bash
npm run dev
```

Abre http://localhost:3000 en el navegador.

## Variables de entorno
Estas variables se leen en el backend del endpoint `app/api/play/route.ts`.

- HF_TOKEN: token de Hugging Face con acceso al Inference Router.
- HUGGINGFACE_MODEL: identificador del modelo de chat soportado por el router.
- RPS_TIMEOUT_MS (opcional, por defecto 1800): timeout del request al modelo en milisegundos.
- RPS_STRICT_RETRY (opcional, por defecto false): si true, hace un segundo intento “estricto” para forzar JSON válido.
- RPS_FAST_MODE (opcional, por defecto false): si true, evita la red y usa siempre respuesta local instantánea.
- MODE (demo|real): si `demo`, el backend no usa tokens ni red; simula la IA. Si `real`, llama al modelo configurado.
- NEXT_PUBLIC_MODE (demo|real): expone el modo al cliente para mostrar avisos en la UI.

Crea `.env.local` en la raíz (no se commitea) con tus valores. Puedes usar `.env.example` como base.

## Cómo funciona
- El cliente envía tu jugada y un historial corto a `/api/play`.
- El servidor llama al Inference Router de Hugging Face con un prompt controlado para obtener `{ aiMove, reason }`.
- Si la respuesta es inválida o el request vence por timeout, se reintenta (opcional) y si aún falla, se genera una respuesta local válida para no interrumpir el juego.
- La respuesta incluye `source: "model" | "fallback"` para depuración.

## Rendimiento y latencia
- Ajusta `RPS_TIMEOUT_MS` para equilibrar rapidez y probabilidad de respuesta del modelo.
- Activa `RPS_STRICT_RETRY=true` si prefieres insistir por una salida válida (puede añadir latencia).
- Usa `RPS_FAST_MODE=true` para demos ultra rápidas sin depender de red (las explicaciones serán locales).
- Usa `MODE=demo` para publicar en portafolio sin costes: el servidor simula la IA y el cliente muestra un aviso de demo.

## Solución de problemas
- “Respuestas repetitivas”: suele indicar que estás en fallback. Verifica `HF_TOKEN` y `HUGGINGFACE_MODEL`, y aumenta `RPS_TIMEOUT_MS` si el modelo es lento.
- “Error calling API” en el pasado: ahora el cliente cae a un fallback local sin alertas, manteniendo el flujo.
- Ver consola del servidor para ver cuándo se activa el fallback (`console.warn`).
 - “Quiero evitar costes”: usa `MODE=demo` y `NEXT_PUBLIC_MODE=demo` (no necesitas `HF_TOKEN`).

## Scripts
- `npm run dev`: servidor de desarrollo
- `npm run build`: build de producción
- `npm run start`: servidor de producción
- `npm run lint`: lint

