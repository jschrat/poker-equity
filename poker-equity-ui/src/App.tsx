import { useEffect, useMemo, useRef, useState } from "react";
import "./App.css";

type PlayerRow = {
  id: number;
  hand: string;
};

type Results = {
  equity: number[];
  wins: number[];
  ties: number[];
};

type WorkerMsg =
  | { type: "progress"; pct: number }
  | { type: "done"; result: Results }
  | { type: "error"; message: string };

export default function App() {
  const [players, setPlayers] = useState<PlayerRow[]>([
    { id: 1, hand: "AsKs" },
    { id: 2, hand: "QhQd" },
  ]);

  const [board, setBoard] = useState("");
  const [sims, setSims] = useState<number>(250000);

  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState(0);

  const [error, setError] = useState("");
  const [results, setResults] = useState<Results | null>(null);

  const canRemove = players.length > 2;

  // ✅ Worker stored here (created once)
  const workerRef = useRef<Worker | null>(null);

  useEffect(() => {
    workerRef.current = new Worker(
      new URL("./workers/equityWorker.ts", import.meta.url),
      { type: "module" }
    );

    return () => {
      workerRef.current?.terminate();
      workerRef.current = null;
    };
  }, []);

  const boardCardCount = useMemo(() => {
    return (board.match(/(10[cdhs]|[2-9TJQKA][cdhs])/gi) || []).length;
  }, [board]);

  function updatePlayerHand(id: number, value: string) {
    setPlayers((prev) =>
      prev.map((p) => (p.id === id ? { ...p, hand: value } : p))
    );
  }

  function addPlayer() {
    setPlayers((prev) => [...prev, { id: Date.now(), hand: "" }]);
  }

  function removePlayer(id: number) {
    setPlayers((prev) => prev.filter((p) => p.id !== id));
  }

  function run() {
    setError("");
    setResults(null);
    setProgress(0);

    try {
      const hands = players.map((p, idx) => {
        if (!p.hand.trim()) throw new Error(`Player ${idx + 1} hand is empty`);
        return p.hand.trim();
      });

      if (sims < 1000) throw new Error("Simulations must be at least 1000");

      const worker = workerRef.current;
      if (!worker) throw new Error("Worker not ready yet (refresh page)");

      setRunning(true);

      worker.onmessage = (event: MessageEvent<WorkerMsg>) => {
        const data = event.data;

        if (data.type === "progress") {
          setProgress(data.pct);
        } else if (data.type === "done") {
          setResults(data.result);
          setRunning(false);
        } else if (data.type === "error") {
          setError(data.message);
          setRunning(false);
        }
      };

      worker.postMessage({
        hands,
        board,
        sims,
      });
    } catch (e: any) {
      setError(e?.message ?? "Something went wrong");
      setRunning(false);
    }
  }

  return (
    <div className="page">
      <div className="card">
        <h1>Poker Equity Calculator</h1>

        <p className="sub">
          <h2>Texas Hold’em</h2>
        </p>

        {/* Legend */}
        <div className="legend">
          <h3>Card Input Legend</h3>

          <div className="legendGrid">
            <div className="legendBox">
              <div className="legendTitle">Ranks</div>
              <div className="legendText">
                2–9, <b>T</b> = 10, <b>J</b> = Jack, <b>Q</b> = Queen,{" "}
                <b>K</b> = King, <b>A</b> = Ace
              </div>
            </div>

            <div className="legendBox">
              <div className="legendTitle">Suits</div>
              <div className="legendText">
                <b>c</b> = Clubs, <b>d</b> = Diamonds, <b>h</b> = Hearts,{" "}
                <b>s</b> = Spades
              </div>
            </div>

            <div className="legendBox">
              <div className="legendTitle"><b>Examples:</b></div>
              <div className="legendText">
                Hand: <b>AsKs</b> <br />
                Board: <b>2c3d4h</b> <br />
              </div>
            </div>
          </div>
        </div>

        {/* Main layout */}
        <div className="grid">
          {/* Players */}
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

          {/* Board + Sims */}
          <div className="section">
            <h2>Board + # of Simulations</h2>

            <div className="formRow">
              <label className="formLabel">Board</label>
              <input
                className="input"
                placeholder="2c3d4h (optional)"
                value={board}
                onChange={(e) => setBoard(e.target.value)}
                disabled={running}
              />
            </div>

            <div className="formRow">
              <label className="formLabel"># of Simulations</label>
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
                  <div
                    className="progressFill"
                    style={{ width: `${progress}%` }}
                  />
                </div>
              </div>
            )}

            {error && <div className="error">⚠️ {error}</div>}
          </div>
        </div>

        {/* Results */}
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
            Tip: Increase the number of simulations for better accuracy (ex: 250k / 500k). 100k is a good
            quick estimate.
          </p>
        </div>

        <div className="tiny">
          Players: {players.length} • Board cards: {boardCardCount}
        </div>
      </div>
    </div>
  );
}
