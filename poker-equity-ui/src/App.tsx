import { useMemo, useState } from "react";
import {
  parseBoard,
  parseHand,
  runEquityMonteCarlo,
  assertNoDuplicates,
} from "./poker";
import "./App.css";

type PlayerRow = {
  id: number;
  hand: string;
};

export default function App() {
  const [players, setPlayers] = useState<PlayerRow[]>([
    { id: 1, hand: "AsKs" },
    { id: 2, hand: "QhQd" },
  ]);

  const [board, setBoard] = useState<string>(""); // like "2c3d4h"
  const [sims, setSims] = useState<number>(100000);

  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState(0);

  const [error, setError] = useState<string>("");
  const [results, setResults] = useState<
    { equity: number[]; wins: number[]; ties: number[] } | null
  >(null);

  const canRemove = players.length > 2;

  const totalPlayers = useMemo(() => players.length, [players.length]);

  function updatePlayerHand(id: number, val: string) {
    setPlayers((prev) => prev.map((p) => (p.id === id ? { ...p, hand: val } : p)));
  }

  function addPlayer() {
    setPlayers((prev) => [...prev, { id: Date.now(), hand: "" }]);
  }

  function removePlayer(id: number) {
    setPlayers((prev) => prev.filter((p) => p.id !== id));
  }

  async function run() {
    setError("");
    setResults(null);
    setProgress(0);

    try {
      const parsedPlayers = players.map((p, idx) => {
        if (!p.hand.trim()) throw new Error(`Player ${idx + 1} hand is empty`);
        return parseHand(p.hand.trim());
      });

      const parsedBoard = board.trim() ? parseBoard(board.trim()) : [];
      if (parsedBoard.length > 5) throw new Error("Board can't have more than 5 cards");

      // validate duplicates
      assertNoDuplicates([...parsedBoard, ...parsedPlayers.flat()]);

      setRunning(true);

      // let UI refresh before heavy loop
      await new Promise((r) => setTimeout(r, 50));

      const res = runEquityMonteCarlo(parsedPlayers, parsedBoard, sims, (pct) => {
        setProgress(pct);
      });

      setResults(res);
    } catch (e: any) {
      setError(e?.message ?? "Something went wrong");
    } finally {
      setRunning(false);
    }
  }

  return (
    <div className="page">
      <div className="card">
        <h1>Poker Equity Calculator</h1>
        <p className="sub">
          Texas Hold’em • Type hands like <b>AsKs</b> and board like{" "}
          <b>2c3d4h</b>
        </p>

        <div className="grid">
          <div className="section">
            <h2>Players</h2>

            {players.map((p, index) => (
              <div className="row" key={p.id}>
                <label className="label">P{index + 1}</label>
                <input
                  className="input"
                  placeholder="AsKs"
                  value={p.hand}
                  onChange={(e) => updatePlayerHand(p.id, e.target.value)}
                  disabled={running}
                />
                <button
                  className="btn small"
                  onClick={() => removePlayer(p.id)}
                  disabled={running || !canRemove}
                  title={canRemove ? "Remove player" : "Need at least 2 players"}
                >
                  ✕
                </button>
              </div>
            ))}

            <button className="btn" onClick={addPlayer} disabled={running}>
              + Add Player
            </button>
          </div>

          <div className="section">
            <h2>Board + Sims</h2>

            <div className="row">
              <label className="label">Board</label>
              <input
                className="input"
                placeholder="2c3d4h (optional)"
                value={board}
                onChange={(e) => setBoard(e.target.value)}
                disabled={running}
              />
            </div>

            <div className="row">
              <label className="label">Simulations</label>
              <input
                className="input"
                type="number"
                min={1000}
                step={1000}
                value={sims}
                onChange={(e) => setSims(Number(e.target.value))}
                disabled={running}
              />
            </div>

            <button className="btn primary" onClick={run} disabled={running}>
              {running ? "Running..." : "Run Equity"}
            </button>

            {running && (
              <div className="progressWrap">
                <div className="progressLabel">{progress}%</div>
                <div className="progressBar">
                  <div className="progressFill" style={{ width: `${progress}%` }} />
                </div>
              </div>
            )}

            {error && <div className="error">⚠️ {error}</div>}
          </div>
        </div>

        <div className="results">
          <h2>Results</h2>

          {!results && <p className="muted">Run it to see equity.</p>}

          {results && (
            <table>
              <thead>
                <tr>
                  <th>Player</th>
                  <th>Equity</th>
                  <th>Wins</th>
                  <th>Ties</th>
                </tr>
              </thead>
              <tbody>
                {results.equity.map((eq, i) => (
                  <tr key={i}>
                    <td>P{i + 1}</td>
                    <td>{(eq * 100).toFixed(2)}%</td>
                    <td>{results.wins[i].toLocaleString()}</td>
                    <td>{results.ties[i].toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          <p className="footerHint">
            Tip: increase sims for more accuracy (ex: 250k / 500k). 100k is a good
            quick estimate.
          </p>
        </div>

        <div className="tiny">
          Players: {totalPlayers} • Board cards:{" "}
          {(board.match(/(10[cdhs]|[2-9TJQKA][cdhs])/gi) || []).length}
        </div>
      </div>
    </div>
  );
}
