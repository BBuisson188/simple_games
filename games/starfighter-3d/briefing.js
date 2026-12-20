// Shared by the hangar, the loading screen and the stage debrief.
export const MISSIONS = [
  { id: "ironwake", name: "Asteroid Belt",
    objective: "Down eight Vultures, then torpedo the Control Ship’s nose port head-on." },
  { id: "longbow", name: "Fleet Battle",
    objective: "Clear the TIEs with your wingmen, then torpedo the Destroyer’s forward port." },
  { id: "hoth", name: "Hoth",
    objective: "Defend the base. Follow the markers to torpedo all four walkers." },
  { id: "trench", name: "Death Star Trench",
    objective: "Follow the trench lights. Lock onto the exhaust port and fire a torpedo." }
];

export const FLIGHT_PROFILES = {
  jedi: { cruise: 59, boost: 132, turn: 1, assist: 1.09, interval: .17,
    name: "Jedi Fighter", move: "Snap Turn", description: "Pivot 110° in a tight bank. Stronger aim assist helps you land precise shots." },
  rebel: { cruise: 55, boost: 123, turn: 1.09, assist: 1, interval: .15,
    name: "Rebel Fighter", move: "Half-loop", description: "Climb and roll to reverse course. Tight turns and rapid fire give you the edge up close." },
  falcon: { cruise: 50, boost: 246, turn: 1, assist: 1, interval: .17,
    name: "The Falcon", move: "Reverse Spin", description: "Roll upside down and flip back. Use double the Rebel’s boost speed to break pursuit." }
};
