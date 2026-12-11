export const ARIES_CAPACITY = 3;
export const INITIAL_ARIES_STATE = Object.freeze({
  revision: "early",
  occupied: 0,
  outcome: "ready",
  turn: 0,
});

export function runAriesIntake(state, command) {
  const turn = state.turn + 1;
  if (command === "early" || command === "revised") {
    return { ...state, revision: command, outcome: "ready", turn };
  }
  if (command === "empty") return { ...state, occupied: 0, outcome: "empty", turn };
  if (command !== "feed") return state;
  if (state.occupied >= ARIES_CAPACITY) return { ...state, outcome: "full", turn };
  if (state.revision === "early") return { ...state, outcome: "catch", turn };
  return { ...state, occupied: state.occupied + 1, outcome: "fed", turn };
}

export function ariesIntakeMessage({ revision, outcome }) {
  switch (outcome) {
    case "catch":
      return "The early intake catches in a hole in the ball and holds it at the rollers.";
    case "fed":
      return "The revised intake guides the ball up the ramp and into the carrier.";
    case "full":
      return "Carrier full. Empty it before feeding another.";
    case "empty":
      return "Carrier emptied. Try another ball.";
    default:
      return revision === "early"
        ? "Feed a ball to see where the early wheels catch."
        : "Feed a ball to try the wider wheels with flexible spokes.";
  }
}
