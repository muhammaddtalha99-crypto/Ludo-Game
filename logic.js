
const RING_LENGTH = 52;

const START_ID = { blue: 1, red: 14, green: 27, yellow: 40 };
const HOME_ENTRY_FROM = { blue: 52, red: 13, green: 26, yellow: 39 };
const SAFE_CELLS = new Set([1, 9, 14, 22, 27, 35, 40, 48]);

const HOOKS = {
  blue: ["b-c-1", "b-c-2", "b-c-3", "b-c-4"],
  red: ["r-c-1", "r-c-2", "r-c-3", "r-c-4"],
  green: ["g-c-1", "g-c-2", "g-c-3", "g-c-4"],
  yellow: ["y-c-1", "y-c-2", "y-c-3", "y-c-4"],
};

const HOME_COL_PREFIX = { blue: "b", red: "r", green: "g", yellow: "y" };
const TURN_ORDER = ["blue", "red", "green", "yellow"];
const SELECTORS = { blue: ".b", red: ".r", green: ".g", yellow: ".y" };
const ROW_INDEX = { red: 0, green: 1, blue: 2, yellow: 3 };

// ---- State ----
let dice = 0;
let currentPlayer = "blue";
let awaitingMove = false;
let rolledSix = false;
let captureHappened = false;

// "home" | ring number (1-52) | "b-1".."b-5" style | "done"
const tokenState = {};
TURN_ORDER.forEach((color) => {
  HOOKS[color].forEach((id) => (tokenState[id] = "home"));
});

// ---- DOM helpers ----
function el(id) {
  return document.getElementById(id);
}
function getRow1(color) {
  return document.getElementsByClassName("row1")[ROW_INDEX[color]];
}
function getRow2(color) {
  return document.getElementsByClassName("row2")[ROW_INDEX[color]];
}
function placeInYard(color, span) {
  const row1 = getRow1(color);
  const row2 = getRow2(color);
  if (row1.children.length < 2) row1.appendChild(span);
  else row2.appendChild(span);
}

// Re-layout a square's contents into a tidy mini-grid so stacked tokens
// never distort the board's own grid sizing.
function relayoutSquare(square) {
  if (!square) return;
  const n = square.children.length;
  square.style.display = "flex";
  square.style.flexWrap = "wrap";
  square.style.alignContent = "center";
  square.style.justifyContent = "center";
  Array.from(square.children).forEach((child) => {
    child.style.margin = "0px";
    child.style.lineHeight = "1";
    if (n <= 1) child.style.fontSize = "16px";
    else if (n === 2) child.style.fontSize = "13px";
    else child.style.fontSize = "10px";
  });
}

function moveTokenTo(span, targetEl) {
  const prevParent = span.parentElement;
  targetEl.appendChild(span);
  relayoutSquare(prevParent);
  relayoutSquare(targetEl);
}

function colorOfToken(tokenId) {
  for (const color of TURN_ORDER) {
    if (HOOKS[color].includes(tokenId)) return color;
  }
  return null;
}

// ---- Ring math ----
function computeDestination(color, currentRing, diceVal) {
  const startId = START_ID[color];
  let distanceFromStart = currentRing - startId;
  if (distanceFromStart < 0) distanceFromStart += RING_LENGTH;

  const newDistance = distanceFromStart + diceVal;

  if (newDistance > 51) {
    const intoHome = newDistance - 51; // 1..6
    if (intoHome > 6) return null;
    if (intoHome === 6) return { type: "win", id: HOME_COL_PREFIX[color] + "-6" };
    return { type: "home", id: HOME_COL_PREFIX[color] + "-" + intoHome };
  }

  let newRing = startId + newDistance;
  if (newRing > RING_LENGTH) newRing -= RING_LENGTH;
  return { type: "ring", id: String(newRing) };
}

function computeHomeColumnDestination(color, colId, diceVal) {
  const sn = Number(colId.split("-")[1]);
  const newSn = sn + diceVal;
  if (newSn > 6) return null;
  if (newSn === 6) return { type: "win", id: HOME_COL_PREFIX[color] + "-6" };
  return { type: "home", id: HOME_COL_PREFIX[color] + "-" + newSn };
}

// ---- Capture ----
function handleCapture(ringId, movingColor) {
  captureHappened = false;
  const cellNum = Number(ringId);
  if (SAFE_CELLS.has(cellNum)) return;

  const square = el(ringId);
  if (!square) return;

  Array.from(square.children).forEach((child) => {
    const childColor = colorOfToken(child.id);
    if (childColor && childColor !== movingColor) {
      tokenState[child.id] = "home";
      placeInYard(childColor, child);
      captureHappened = true;
    }
  });
  relayoutSquare(square);
}

function checkWinCondition(color) {
  const winZone = el(HOME_COL_PREFIX[color] + "-6");
  if (winZone && winZone.children.length === 4) {
    setTimeout(() => alert(color[0].toUpperCase() + color.slice(1) + " Won!!"), 50);
  }
}

// ---- Turn management ----
function nextPlayer() {
  const idx = TURN_ORDER.indexOf(currentPlayer);
  currentPlayer = TURN_ORDER[(idx + 1) % TURN_ORDER.length];
}
function updateTurnDisplay() {
  el("player-turn").innerHTML = currentPlayer + " turn";
}
function endTurn(gotCapture) {
  awaitingMove = false;
  dice = 0;
  if (!(rolledSix || gotCapture)) nextPlayer();
  updateTurnDisplay();
}

// ---- Click handling ----
function attachHandlers(color) {
  const spans = document.querySelectorAll(SELECTORS[color]);
  spans.forEach((span) => {
    span.onclick = function (e) {
      if (currentPlayer !== color || !awaitingMove || dice === 0) return;

      const tokenId = e.target.id;
      const state = tokenState[tokenId];
      const prefix = HOME_COL_PREFIX[color];
      let moved = false;
      let gotCapture = false;

      if (state === "done") return;

      if (state === "home") {
        if (dice !== 6) return;
        const startCellId = String(START_ID[color]);
        moveTokenTo(e.target, el(startCellId));
        tokenState[tokenId] = START_ID[color];
        handleCapture(startCellId, color);
        gotCapture = captureHappened;
        moved = true;
      } else if (typeof state === "string" && state.startsWith(prefix + "-")) {
        const dest = computeHomeColumnDestination(color, state, dice);
        if (!dest) return;
        moveTokenTo(e.target, el(dest.id));
        tokenState[tokenId] = dest.type === "win" ? "done" : dest.id;
        moved = true;
      } else if (typeof state === "number") {
        const dest = computeDestination(color, state, dice);
        if (!dest) return;
        moveTokenTo(e.target, el(dest.id));
        if (dest.type === "ring") {
          tokenState[tokenId] = Number(dest.id);
          handleCapture(dest.id, color);
          gotCapture = captureHappened;
        } else if (dest.type === "home") {
          tokenState[tokenId] = dest.id;
        } else {
          tokenState[tokenId] = "done";
        }
        moved = true;
      }

      if (moved) {
        checkWinCondition(color);
        endTurn(gotCapture);
      }
    };
  });
}

// ---- Dice roll ----
function diceClicked() {
  if (awaitingMove) return;

  dice = Math.floor(Math.random() * 6) + 1;
  rolledSix = dice === 6;
  awaitingMove = true;

  el("dice-result").innerHTML = dice;
  updateTurnDisplay();

  if (!hasAnyLegalMove(currentPlayer)) {
    awaitingMove = false;
    const keepTurn = rolledSix;
    setTimeout(() => {
      dice = 0;
      if (!keepTurn) nextPlayer();
      updateTurnDisplay();
    }, 400);
  }
}

function hasAnyLegalMove(color) {
  const prefix = HOME_COL_PREFIX[color];
  return HOOKS[color].some((tokenId) => {
    const state = tokenState[tokenId];
    if (state === "home") return dice === 6;
    if (state === "done") return false;
    if (typeof state === "string" && state.startsWith(prefix + "-")) {
      return computeHomeColumnDestination(color, state, dice) !== null;
    }
    if (typeof state === "number") {
      return computeDestination(color, state, dice) !== null;
    }
    return false;
  });
}

// ---- Init ----
function init() {
  TURN_ORDER.forEach(attachHandlers);
  updateTurnDisplay();
}
init();
