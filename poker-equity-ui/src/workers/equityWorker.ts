import { parseBoard, parseHand } from "../poker/cards";
import { runSimulationProper } from "../poker/simulator";

type WorkerIn = {
  hands: string[];
  board: string;
  sims: number;
};

self.onmessage = (e: MessageEvent<WorkerIn>) => {
  const { hands, board, sims } = e.data;

  try {
    const players = hands.map(parseHand);
    const parsedBoard = board.trim() ? parseBoard(board.trim()) : [];

    const result = runSimulationProper(players, parsedBoard, sims, (pct) => {
      (self as any).postMessage({ type: "progress", pct });
    });

    (self as any).postMessage({ type: "done", result });
  } catch (err: any) {
    (self as any).postMessage({ type: "error", message: err?.message ?? "Worker error" });
  }
};
