"use client";

import React, { useState, useEffect } from "react";

type Move = "rock" | "paper" | "scissors";

type HistoryItem = {
  user: Move;
  ai: Move;
  result: string;
  reason: string;
};

export default function Home() {
  const [userMove, setUserMove] = useState<Move | null>(null);
  const [aiMove, setAiMove] = useState<Move | null>(null);
  const [reason, setReason] = useState<string>("");
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [userStats, setUserStats] = useState({ rock: 0, paper: 0, scissors: 0, wins: 0 });
  const [aiStats, setAiStats] = useState({ rock: 0, paper: 0, scissors: 0, wins: 0 });
  const [draws, setDraws] = useState(0);
  const [leader, setLeader] = useState<"user" | "ai" | "none">("none");
  const MODE = process.env.NEXT_PUBLIC_MODE || "";

  // Determine current leader whenever wins change
  useEffect(() => {
    if (userStats.wins > aiStats.wins) {
      setLeader("user");
    } else if (aiStats.wins > userStats.wins) {
      setLeader("ai");
    } else {
      setLeader("none");
    }
  }, [userStats.wins, aiStats.wins]);

  const TIMEOUT_MS = 2200; // allow server model timeout (fewer local fallbacks)

  const localFastAI = (uMove: Move, hist: HistoryItem[]) => {
    const moves: Move[] = ["rock", "paper", "scissors"];
    const moveToEs: Record<Move, string> = { rock: "piedra", paper: "papel", scissors: "tijeras" };
    const lastAi = hist.length > 0 ? hist[0].ai : undefined; // most recent is at index 0
    let candidate: Move = moves[Math.floor(Math.random() * moves.length)];
    if (lastAi) {
      const options = moves.filter((m) => m !== lastAi);
      candidate = options[Math.floor(Math.random() * options.length)] as Move;
    }
    if (hist.length >= 2) {
      const u1 = hist[0].user;
      const u2 = hist[1].user;
      if (u1 === u2 && Math.random() < 0.5) {
        const alt = moves.filter((m) => m !== candidate)[Math.floor(Math.random() * 2)] as Move;
        candidate = alt;
      }
    }
    const es = moveToEs[candidate];
    const pool = [
      `Elegí ${es} para mantener un ritmo natural y variar un poco esta ronda.`,
      `Saqué ${es} sin seguir un patrón fijo; quería algo sencillo ahora.`,
      `Opté por ${es} para cambiar ligeramente la dinámica, sin sobrepensarlo.`,
      `Fui con ${es} buscando naturalidad y algo de sorpresa.`,
    ];
    const reason = pool[Math.floor(Math.random() * pool.length)];
    return { aiMove: candidate, reason };
  };

  const playMove = async (move: Move) => {
    setUserMove(move);
    setLoading(true);

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);

    try {
      const res = await fetch("/api/play", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userMove: move,
          history: history.map((h) => ({ user: h.user, ai: h.ai })),
        }),
        signal: controller.signal,
      });

      const data = await res.json().catch(() => ({}));

      let aiMoveResp: Move | null = null;
      let reasonResp: string = "";
      if (data && (data.aiMove === "rock" || data.aiMove === "paper" || data.aiMove === "scissors") && typeof data.reason === "string" && data.reason.length > 0) {
        aiMoveResp = data.aiMove as Move;
        reasonResp = data.reason as string;
      } else {
        const fast = localFastAI(move, history);
        aiMoveResp = fast.aiMove;
        reasonResp = fast.reason;
      }

      setAiMove(aiMoveResp);
      setReason(reasonResp);

      const result = getResult(move, aiMoveResp);

      const newHistory: HistoryItem = {
        user: move,
        ai: aiMoveResp,
        result,
        reason: reasonResp,
      };

      setHistory([newHistory, ...history]);

      // Update stats for user and AI
      setUserStats((prev) => ({
        ...prev,
        [move]: prev[move] + 1,
        wins: prev.wins + (result === "You win!" ? 1 : 0),
      }));
      setAiStats((prev) => ({
        ...prev,
        [aiMoveResp]: prev[aiMoveResp] + 1,
        wins: prev.wins + (result === "AI wins!" ? 1 : 0),
      }));

      // Update draws counter
      setDraws((d) => d + (result === "Draw" ? 1 : 0));
    } catch (err) {
      // Network/timeout: fall back locally without alerts
      const fast = localFastAI(move, history);
      const aiMoveResp: Move = fast.aiMove;
      const reasonResp: string = fast.reason;

      setAiMove(aiMoveResp);
      setReason(reasonResp);

      const result = getResult(move, aiMoveResp);
      const newHistory: HistoryItem = { user: move, ai: aiMoveResp, result, reason: reasonResp };
      setHistory([newHistory, ...history]);
      setUserStats((prev) => ({ ...prev, [move]: prev[move] + 1, wins: prev.wins + (result === "You win!" ? 1 : 0) }));
      setAiStats((prev) => ({ ...prev, [aiMoveResp]: prev[aiMoveResp] + 1, wins: prev.wins + (result === "AI wins!" ? 1 : 0) }));
      setDraws((d) => d + (result === "Draw" ? 1 : 0));
    } finally {
      clearTimeout(timeout);
      setLoading(false);
    }
  };

  const getResult = (user: Move, ai: Move) => {
    if (user === ai) return "Draw";
    if (
      (user === "rock" && ai === "scissors") ||
      (user === "paper" && ai === "rock") ||
      (user === "scissors" && ai === "paper")
    )
      return "You win!";
    return "AI wins!";
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-gray-900 text-white p-4">
      {MODE.toLowerCase() === "demo" && (
        <div className="w-full max-w-4xl mb-4 border border-red-500/40 bg-red-900/30 text-red-200 rounded p-3">
          <p className="text-sm">🔴 MODO DEMO: motor de IA simulado; sin tokens ni costes.</p>
          <p className="text-xs mt-1">Para usar MODO REAL: clona el repo de mi cuenta de github https://github.com/JoanGuinart/rps-pattern-ai, añade HF_TOKEN (con permiso Inference API) y pon MODE=real en .env.local.</p>
        </div>
      )}
      <h1 className="text-3xl font-bold mb-6">Rock Paper Scissors AI</h1>

      <div className="flex gap-4 mb-4">
        {(["rock", "paper", "scissors"] as Move[]).map((m) => (
          <button
            key={m}
            onClick={() => playMove(m)}
            disabled={loading}
            className="px-6 py-3 rounded bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50"
          >
            {m.toUpperCase()}
          </button>
        ))}
      </div>

      {userMove && aiMove && (
        <div className="mb-4 text-center">
          <p>
            You chose: <strong>{userMove.toUpperCase()}</strong>
          </p>
          <p>
            AI chose: <strong>{aiMove.toUpperCase()}</strong>
          </p>
          <p className="italic">AI reason: {reason}</p>
          <p className="font-semibold mt-2">
            Result: {getResult(userMove, aiMove)}
          </p>
        </div>
      )}

      {/* Stats Panel */}
      <div className="mt-6 w-full max-w-4xl grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className={`${leader === "user" ? "bg-emerald-700" : "bg-transparent"} border border-white/20 p-4 rounded transition-colors`}>
          <h2 className="text-xl font-bold mb-2 flex justify-between items-center">
            <span>Your Stats</span>
            {leader === "user" && <span className="text-sm bg-emerald-500 px-2 py-1 rounded">Winner</span>}
          </h2>
          <ul className="space-y-1">
            <li className="flex justify-between"><span>Rock</span><span>{userStats.rock}</span></li>
            <li className="flex justify-between"><span>Paper</span><span>{userStats.paper}</span></li>
            <li className="flex justify-between"><span>Scissors</span><span>{userStats.scissors}</span></li>
            <li className="flex justify-between font-semibold"><span>Wins</span><span>{userStats.wins}</span></li>
          </ul>
        </div>
        {/* Draws Center Panel */}
        <div className="border border-white/20 p-4 rounded flex flex-col items-center justify-center">
          <h2 className="text-xl font-bold mb-2">Draws</h2>
          <div className="text-3xl font-extrabold">{draws}</div>
        </div>
        <div className={`${leader === "ai" ? "bg-emerald-700" : "bg-transparent"} border border-white/20 p-4 rounded transition-colors`}>
          <h2 className="text-xl font-bold mb-2 flex justify-between items-center">
            <span>AI Stats</span>
            {leader === "ai" && <span className="text-sm bg-emerald-500 px-2 py-1 rounded">Winner</span>}
          </h2>
          <ul className="space-y-1">
            <li className="flex justify-between"><span>Rock</span><span>{aiStats.rock}</span></li>
            <li className="flex justify-between"><span>Paper</span><span>{aiStats.paper}</span></li>
            <li className="flex justify-between"><span>Scissors</span><span>{aiStats.scissors}</span></li>
            <li className="flex justify-between font-semibold"><span>Wins</span><span>{aiStats.wins}</span></li>
          </ul>
        </div>
      </div>
    </div>
  );
}
