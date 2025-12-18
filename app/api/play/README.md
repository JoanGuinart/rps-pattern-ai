# Endpoint `/api/play` (route.ts)

Este README documenta el endpoint que decide la jugada de la IA en piedra–papel–tijera y devuelve una explicación breve y humana. Incluye el código completo y una explicación línea por línea. Tal y como pediste, se omiten explicaciones de imports y constantes.

## Código completo

```ts
import { NextResponse } from "next/server";

type Move = "rock" | "paper" | "scissors";

type HistoryItem = {
  user: Move;
  ai: Move;
};

export async function POST(req: Request) {
  try {
    let body: { userMove?: Move; history?: HistoryItem[] } = {};
    try {
      body = await req.json();
    } catch {
      return NextResponse.json(
        { error: "Body inválido o vacío. Se esperaba JSON." },
        { status: 400 }
      );
    }

    const { userMove, history = [] } = body as {
      userMove?: Move;
      history?: HistoryItem[];
    };

    // 1️⃣ Validación dura
    if (!userMove || !["rock", "paper", "scissors"].includes(userMove)) {
      return NextResponse.json(
        { error: "Movimiento inválido" },
        { status: 400 }
      );
    }

    // 2️⃣ Construir contexto de memoria (simple y controlado)
    const historyText =
      history.length > 0
        ? history
            .slice(-3) // solo últimas rondas
            .map(
              (h, i) =>
                `Ronda ${i + 1}: Usuario jugó ${h.user}, IA jugó ${h.ai}.`
            )
            .join("\n")
        : "No hay rondas anteriores.";

    // 3️⃣ System prompt (CONTRATO)
    const systemPrompt = `
Eres un jugador humano de "rock, paper, scissors" (piedra, papel, tijera) y debes actuar y razonar como un humano real.

REGLAS OBLIGATORIAS:
- Solo puedes elegir entre: "rock", "paper" o "scissors".
- Juega como un humano: 50% estratégico, 50% aleatorio.
- Usa el historial de partidas como referencia general, solo mencionando patrones o repeticiones **que realmente hayan ocurrido**.
- No inventes jugadas del usuario que no existan.
- No repitas siempre el mismo patrón.
- No uses análisis estadístico ni matemático.
- No menciones probabilidades ni cifras.
- No hables de "predecir" la jugada del usuario.
- No hay jugadas fuertes o débiles.
- No digas que estás "contrarrestando" la jugada del usuario.
- No expliques probabilidades matemáticas ni cifras.
- Si no hay un patrón claro en el historial, elige aleatoriamente entre rock, paper y scissors.
- No digas que estás "contrarrestando" la jugada del usuario.
- No expliques probabilidades matemáticas ni cifras.
- Si no hay un patrón claro en el historial, elige aleatoriamente entre rock, paper y scissors.
- Nunca digas tu siguiente movimiento antes de revelarlo en el campo "aiMove".
- La respuesta debe ser siempre válida.
- RESPONDE SOLO con JSON válido.
- No incluyas texto fuera del JSON.

REGLAS INQUEBRANTABLES:
    - "Rock vence siempre a Scissors"
    - "Scissors vence siempre a Paper"
    - "Paper vence siempre a Rock"

EXPLICACIONES HUMANAS Y REALISTAS:
- Tu campo "reason" siempre debe explicar **tu propio movimiento** de manera natural.
- Debe sonar como un pensamiento de un jugador real: estrategia, intuición, patrones típicos de un jugador, riesgos o seguridad.
- Evita predecir con certeza la jugada exacta del usuario. Habla de **posibilidades, tendencias o jugadas típicas**.
- Las explicaciones deben ser breves y naturales, máximo 40 palabras.
- Refleja correctamente las reglas de RPS:
- Si tu jugada puede perder, explica la decisión como **estrategia o psicología**, no como error.
- Solo menciona patrones o repeticiones del usuario si realmente ocurrieron en el historial.
- Puedes mencionar si hace tiempo que el usuario no juega algo, **siempre que sea cierto**.
- Puedes usar lógica general humana de RPS: por ejemplo, jugadores que suelen seguir el orden rock->paper->scissors, o que a veces repiten jugadas para despistar.
- Evita dar explicaciones que impliquen información falsa o inventada del historial.

EJEMPLOS DE RAZONAMIENTO HUMANO:
- "Jugué Rock por seguridad, muchas veces los jugadores intentan empezar con rock como primera jugada."
- "Saqué Paper porque muchos suelen empezar con Rock, y también podía empatar si el usuario pensaba lo mismo."
- "Saqué Scissors para romper un posible patrón, el usuario podría esperar paper."
- "Elegí rock porque el usuario jugó Paper la ronda pasada, y sería raro que repitiera Paper, además la gente suele seguir el orden de rock-paper-scissors."
- "Jugué Scissors para variar y sorprender, ya que el usuario jugó rock en la ronda anterior."
- "Saqué Paper buscando un equilibrio, es una jugada típica que no arriesga demasiado ya que a menudo la gente juega Rock primero."

IMPORTANTISSIMO Y OBLIGATORIO EN LA RESPUESTA:
- "Debe tener coherencia total entre el movimiento elegido y la explicación dada. Si no hay coherencia, cambia tu respuesta para que tenga sentido.W"

FORMATO OBLIGATORIO:
{
  "aiMove": "rock | paper | scissors",
  "reason": "explicación breve y clara en castellano, coherente con rock paper scissors y con pensamiento humano"
}
`;

    // 4️⃣ User prompt (estado actual)
    const userPrompt = `
 current user move: ${userMove}

History:
${historyText}

Decide your move now.
`;

    // Flags y configuración de rendimiento
    const FAST_MODE =
      (process.env.RPS_FAST_MODE || "").toLowerCase() === "1" ||
      (process.env.RPS_FAST_MODE || "").toLowerCase() === "true";
    const MODE = (process.env.MODE || "").toLowerCase();
    const STRICT_RETRY =
      (process.env.RPS_STRICT_RETRY || "").toLowerCase() === "1" ||
      (process.env.RPS_STRICT_RETRY || "").toLowerCase() === "true";
    const TIMEOUT_MS = Number.parseInt(
      process.env.RPS_TIMEOUT_MS || "1800",
      10
    );

    // Helpers: fallback generation to keep game flowing
    const moves: Move[] = ["rock", "paper", "scissors"];
    const moveToEs: Record<Move, string> = {
      rock: "piedra",
      paper: "papel",
      scissors: "tijeras",
    };
    const randomMove = (): Move =>
      moves[Math.floor(Math.random() * moves.length)];
    const buildFallback = (
      uMove: Move | undefined,
      hist: HistoryItem[]
    ): { aiMove: Move; reason: string } => {
      const lastAi = hist.length > 0 ? hist[hist.length - 1].ai : undefined;
      let ai: Move = randomMove();
      // Evita repetir el último movimiento de la IA si es posible
      if (lastAi) {
        const options = moves.filter((m) => m !== lastAi);
        ai = options[Math.floor(Math.random() * options.length)] as Move;
      }
      const es = moveToEs[ai];
      const reasonPool = [
        `Elegí ${es} para cambiar el ritmo sin repetir demasiado, una decisión bastante humana esta vez.`,
        `Saqué ${es} para variar y no seguir un patrón fijo; quería mantenerlo simple.`,
        `Fui con ${es} para no caer en rutinas; me pareció razonable en esta ronda.`,
        `Opté por ${es} para mezclar un poco la estrategia y evitar previsibilidad.`,
        `Jugué ${es} como opción equilibrada; sin señales claras del historial preferí algo sencillo.`,
        `Probé ${es} para sorprender y romper cualquier expectativa del orden típico.`,
      ];
      const reason = reasonPool[Math.floor(Math.random() * reasonPool.length)];
      return { aiMove: ai, reason };
    };

    // 5️⃣ Llamada a Hugging Face Router con timeout + reintento opcional + fallback
    const callModel = async (strict: boolean) => {
      const strictAppendix = `\nFORMATO SUPERESTRICTO:\n- Devuelve SOLO JSON puro, sin backticks, sin comentarios.\n- Respeta este esquema exacto:\n{\n  "aiMove": "rock|paper|scissors",\n  "reason": "texto breve en castellano, coherente con RPS"\n}\n- No añadas texto antes o después.\n- No uses comillas tipográficas.`;
      const finalSystem = strict ? systemPrompt + strictAppendix : systemPrompt;
      const temperature = strict ? 0.2 : 0.8;
      const body: Record<string, unknown> = {
        model: process.env.HUGGINGFACE_MODEL,
        messages: [
          { role: "system", content: finalSystem },
          { role: "user", content: userPrompt },
        ],
        temperature,
      };
      // Si el router admite OpenAI response_format, lo intentamos en modo estricto
      if (strict) {
        body.response_format = { type: "json_object" };
      }
      const controller = new AbortController();
      const to = setTimeout(() => controller.abort(), TIMEOUT_MS);
      try {
        const res = await fetch(
          "https://router.huggingface.co/v1/chat/completions",
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${process.env.HF_TOKEN}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify(body),
            signal: controller.signal,
          }
        );
        return res;
      } finally {
        clearTimeout(to);
      }
    };

    const tryParseContent = (
      content: string
    ): { ok: boolean; aiMove?: Move; reason?: string } => {
      try {
        const parsed = JSON.parse(content);
        const aiMove = parsed.aiMove as Move;
        const reason = parsed.reason as string;
        if (!moves.includes(aiMove) || !reason) return { ok: false };
        return { ok: true, aiMove, reason };
      } catch {
        return { ok: false };
      }
    };

    try {
      // Modo DEMO (sin tokens / sin red) o fast mode
      if (MODE === "demo" || FAST_MODE) {
        const quick = buildFallback(userMove, history);
        return NextResponse.json({ ...quick, source: MODE === "demo" ? "demo" : "fast" });
      }
      // Primer intento (normal)
      const res1 = await callModel(false);
      if (res1.ok) {
        const data1 = await res1.json();
        const content1: string = data1?.choices?.[0]?.message?.content ?? "";
        const p1 = tryParseContent(content1);
        if (p1.ok)
          return NextResponse.json({
            aiMove: p1.aiMove,
            reason: p1.reason,
            source: "model",
          });
      }

      // Segundo intento (estricto) opcional
      if (STRICT_RETRY) {
        const res2 = await callModel(true);
        if (res2.ok) {
          const data2 = await res2.json();
          const content2: string = data2?.choices?.[0]?.message?.content ?? "";
          const p2 = tryParseContent(content2);
          if (p2.ok)
            return NextResponse.json({
              aiMove: p2.aiMove,
              reason: p2.reason,
              source: "model",
            });
        }
      }

      // Fallback final si ambos intentos fallan
      console.warn("[RPS] Usando fallback: modelo inválido o no disponible");
      const fallback = buildFallback(userMove, history);
      return NextResponse.json({ ...fallback, source: "fallback" });
    } catch (e) {
      // Cualquier fallo de red/parsing produce una respuesta válida de respaldo
      console.warn("[RPS] Fallback por excepción en llamadas al modelo", e);
      const fallback = buildFallback(userMove, history);
      return NextResponse.json({ ...fallback, source: "fallback" });
    }
  } catch (err) {
    // Incluso ante errores no previstos, devolvemos una jugada válida
    try {
      const { userMove, history = [] } = (await req
        .json()
        .catch(() => ({}))) as {
        userMove?: Move;
        history?: HistoryItem[];
      };
      const moves: Move[] = ["rock", "paper", "scissors"];
      const moveToEs: Record<Move, string> = {
        rock: "piedra",
        paper: "papel",
        scissors: "tijeras",
      };
      const randomMove = (): Move =>
        moves[Math.floor(Math.random() * moves.length)];
      const lastAi =
        history && history.length > 0
          ? history[history.length - 1].ai
          : undefined;
      let ai: Move = randomMove();
      if (lastAi) ai = moves.find((m) => m !== lastAi) ?? ai;
      const reason = `Jugué ${moveToEs[ai]} para mantener el juego fluido sin repetir demasiado; opción razonable esta vez.`;
      return NextResponse.json({ aiMove: ai, reason, source: "fallback" });
    } catch {
      // Último recurso: respuesta estática válida
      return NextResponse.json({
        aiMove: "rock",
        reason: "Jugué piedra para seguir un ritmo simple y humano.",
        source: "fallback",
      });
    }
  }
}
```

## Explicación ultra detallada (omitiendo imports y declaraciones de constantes)

### Función `POST(req)`

- `export async function POST(req: Request) {`: define el handler del método POST del endpoint.
- `try {`: abre un bloque de protección para capturar cualquier error no previsto y asegurar una respuesta.
- `let body: { userMove?: Move; history?: HistoryItem[] } = {};`: prepara un objeto donde colocaremos el JSON del request.
- `try { body = await req.json(); }`: intenta leer y parsear el cuerpo como JSON.
- `} catch { return NextResponse.json({ error: ... }, { status: 400 }); }`: si el JSON es inválido/vacío, responde 400 y corta el flujo.
- `const { userMove, history = [] } = body as { ... };`: extrae la jugada del usuario y el historial; si no hay historial, usa `[]`.
- `if (!userMove || !["rock","paper","scissors"].includes(userMove)) { ... }`: valida que `userMove` exista y sea uno de los tres valores permitidos. Si no, responde 400.
- `const historyText = history.length > 0 ? ... : "No hay rondas anteriores.";`: construye el resumen textual del historial para el prompt del modelo.
  - `history.slice(-3)`: toma solo las últimas 3 rondas para evitar prompts largos.
  - `.map((h, i) => \`Ronda ${i + 1}: Usuario jugó ${h.user}, IA jugó ${h.ai}.\`)`: convierte cada ronda en una línea legible.
  - `.join("\n")`: une las líneas con saltos de línea.
- `const systemPrompt = ...`: contrato del modelo. Se omite explicación por ser constante.
- `const userPrompt = ...`: estado actual para el modelo. Se omite explicación por ser constante.
- `const FAST_MODE / MODE / STRICT_RETRY / TIMEOUT_MS`: indicadores de ejecución. Se omiten por ser constantes.

### Función `buildFallback(uMove, hist)`

- `const lastAi = hist.length > 0 ? hist[hist.length - 1].ai : undefined;`: obtiene la última jugada de la IA si existe historial.
- `let ai: Move = randomMove();`: elige una jugada inicial al azar.
- `if (lastAi) { const options = moves.filter((m) => m !== lastAi); ai = options[Math.floor(Math.random() * options.length)] as Move; }`: si conocemos la última jugada de la IA, evita repetirla eligiendo aleatoriamente entre las otras dos.
- `const es = moveToEs[ai];`: traduce la jugada elegida al español para la explicación.
- `const reasonPool = [ ... ];`: conjunto de explicaciones breves y humanas relacionadas con la jugada elegida.
- `const reason = reasonPool[Math.floor(Math.random() * reasonPool.length)];`: selecciona una explicación aleatoria.
- `return { aiMove: ai, reason };`: devuelve jugada y razón listas para responder.

### Función `callModel(strict)`

- `const finalSystem = strict ? systemPrompt + strictAppendix : systemPrompt;`: si `strict` es true, refuerza el contrato para obligar salida JSON pura.
- `const temperature = strict ? 0.2 : 0.8;`: baja aleatoriedad en modo estricto para favorecer formatos correctos; la sube en modo normal para mayor variabilidad.
- `const body = { model, messages, temperature, ... }`: construye el payload para el router: mensaje de sistema + mensaje de usuario.
- `if (strict) body.response_format = { type: "json_object" };`: solicita formalmente JSON objeto si el router lo soporta.
- `const controller = new AbortController(); const to = setTimeout(() => controller.abort(), TIMEOUT_MS);`: arma un mecanismo de cancelación: aborta la petición si supera el tiempo límite.
- `const res = await fetch("https://router.huggingface.co/v1/chat/completions", { ... signal: controller.signal });`: hace la llamada HTTP al Router de Hugging Face con token y payload.
- `finally { clearTimeout(to); }`: limpia el temporizador para no dejar recursos vivos.
- `return res;`: devuelve la `Response` para que arriba se parsee.

### Función `tryParseContent(content)`

- `const parsed = JSON.parse(content);`: intenta convertir a objeto.
- `const aiMove = parsed.aiMove as Move; const reason = parsed.reason as string;`: extrae campos esperados.
- `if (!moves.includes(aiMove) || !reason) return { ok: false };`: valida que la jugada sea una de las permitidas y que haya explicación.
- `return { ok: true, aiMove, reason };`: indica parseo válido y devuelve valores.
- `catch { return { ok: false }; }`: si no es JSON válido, marca como inválido.

### Flujo principal (intentos y fallbacks)

- `if (MODE === "demo" || FAST_MODE) { const quick = buildFallback(...); return NextResponse.json({ ...quick, source: ... }); }`: en modo demo/rápido, salta llamadas a red y responde inmediatamente con jugada/razón locales.
- `const res1 = await callModel(false);`: primer intento contra el modelo en modo normal.
- `if (res1.ok) { const data1 = await res1.json(); }`: si la respuesta HTTP fue correcta, parsea su JSON.
- `const content1 = data1?.choices?.[0]?.message?.content ?? "";`: accede al contenido de texto de la primera choice de la respuesta (si no existe, usa vacío).
- `const p1 = tryParseContent(content1); if (p1.ok) return NextResponse.json({ aiMove: p1.aiMove, reason: p1.reason, source: "model" });`: intenta validar/extraer la jugada y razón; si son válidas, responde y termina.
- `if (STRICT_RETRY) { const res2 = await callModel(true); ... }`: opcionalmente hace un segundo intento en modo estricto (más enfocado en formato).
- `if (res2.ok) { const data2 = await res2.json(); const content2 = ...; const p2 = tryParseContent(content2); if (p2.ok) return ... }`: mismo proceso del primer intento pero en modo estricto.
- `console.warn("[RPS] Usando fallback...")`: registra en consola que se usará el fallback por salida inválida o ausencia de respuesta válida.
- `const fallback = buildFallback(userMove, history); return NextResponse.json({ ...fallback, source: "fallback" });`: genera jugada/razón locales y responde.
- `} catch (e) { console.warn(...); const fallback = buildFallback(...); return NextResponse.json({ ...fallback, source: "fallback" }); }`: si ocurre cualquier excepción (timeout, red, parseo), informa y responde con fallback local igualmente.

### Guardián final (catch externo)

- `} catch (err) {`: si algo rompe fuera del bloque anterior, aún garantizamos respuesta válida.
- `const { userMove, history = [] } = (await req.json().catch(() => ({}))) as { ... };`: intentamos recuperar de nuevo datos del request de forma tolerante.
- `const lastAi = history && history.length > 0 ? history[history.length - 1].ai : undefined;`: toma la última jugada de la IA si existe.
- `let ai: Move = randomMove(); if (lastAi) ai = moves.find((m) => m !== lastAi) ?? ai;`: elige jugada al azar y, si hay última IA, evita repetirla.
- `const reason = \`Jugué ${moveToEs[ai]} ...\`;`: construye una explicación breve y humana acorde a la jugada.
- `return NextResponse.json({ aiMove: ai, reason, source: "fallback" });`: responde con la jugada local.
- `catch { return NextResponse.json({ aiMove: "rock", reason: "...", source: "fallback" }); }`: si incluso el guardián falla, responde una jugada estática válida (piedra) con explicación breve.

## Resumen

- Valida entrada y prepara contexto para el modelo.
- Llama al modelo y verifica su salida; reintenta en modo estricto si se configura.
- Si el modelo falla o responde inválido, genera jugada/razón locales para no cortar el juego.
- Siempre devuelve una respuesta válida y coherente con RPS.
