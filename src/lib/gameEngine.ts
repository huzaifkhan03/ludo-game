// Ludo Game Engine - Core game logic

export type PlayerColor = 'red' | 'green' | 'yellow' | 'blue';

export interface Token {
  id: number;
  color: PlayerColor;
  position: number; // -1 = home, 0-51 = main path, 52-56 = final path, 57 = finished
  isHome: boolean;
  isFinished: boolean;
  finalPathPosition: number; // 0-5 in final lane, -1 if not on final path
}

export interface Player {
  id: string;
  name: string;
  color: PlayerColor;
  tokens: Token[];
  hasFinished: boolean;
  finishOrder: number;
}

export interface GameState {
  roomId: string;
  players: Player[];
  currentPlayerIndex: number;
  diceValue: number;
  diceRolled: boolean;
  gameStarted: boolean;
  gameOver: boolean;
  winner: string | null;
  turnMessage: string;
  consecutiveSixes: number;
  finishCount: number;
}

export interface ChatMessage {
  id: string;
  playerId: string;
  playerName: string;
  playerColor: PlayerColor;
  message: string;
  timestamp: number;
}

// Starting positions for each color on the main board
export const START_POSITIONS: Record<PlayerColor, number> = {
  red: 0,
  green: 13,
  yellow: 26,
  blue: 39,
};

// Safe positions on the board (stars)
export const SAFE_POSITIONS = [0, 8, 13, 21, 26, 34, 39, 47];

// Path length before entering final lane
const MAIN_PATH_LENGTH = 52;
const FINAL_PATH_LENGTH = 6;

export function createInitialTokens(color: PlayerColor): Token[] {
  return [0, 1, 2, 3].map((id) => ({
    id,
    color,
    position: -1,
    isHome: true,
    isFinished: false,
    finalPathPosition: -1,
  }));
}

export function createPlayer(id: string, name: string, color: PlayerColor): Player {
  return {
    id,
    name,
    color,
    tokens: createInitialTokens(color),
    hasFinished: false,
    finishOrder: 0,
  };
}

export function createGameState(roomId: string): GameState {
  return {
    roomId,
    players: [],
    currentPlayerIndex: 0,
    diceValue: 0,
    diceRolled: false,
    gameStarted: false,
    gameOver: false,
    winner: null,
    turnMessage: 'Waiting for players...',
    consecutiveSixes: 0,
    finishCount: 0,
  };
}

export function rollDice(): number {
  return Math.floor(Math.random() * 6) + 1;
}

// Convert a token's logical position to an absolute board position (0-51)
export function getAbsolutePosition(token: Token): number {
  if (token.isHome || token.isFinished || token.finalPathPosition >= 0) return -1;
  return token.position;
}

// Check if a token can move with the given dice value
export function canTokenMove(token: Token, diceValue: number, player: Player): boolean {
  // If token is finished, it can't move
  if (token.isFinished) return false;

  // If token is home, it needs a 6 to come out
  if (token.isHome) return diceValue === 6;

  // If token is on the final path
  if (token.finalPathPosition >= 0) {
    const newFinalPos = token.finalPathPosition + diceValue;
    return newFinalPos <= FINAL_PATH_LENGTH;
  }

  // Token is on the main path
  const startPos = START_POSITIONS[player.color];
  const stepsFromStart = (token.position - startPos + MAIN_PATH_LENGTH) % MAIN_PATH_LENGTH;
  const totalSteps = stepsFromStart + diceValue;

  // Can move on main path or enter final lane
  if (totalSteps < MAIN_PATH_LENGTH) return true;
  if (totalSteps <= MAIN_PATH_LENGTH + FINAL_PATH_LENGTH) return true;

  return false;
}

// Check if any token of the player can move
export function canPlayerMove(player: Player, diceValue: number): boolean {
  return player.tokens.some((token) => canTokenMove(token, diceValue, player));
}

// Move a token and return updated game state
export function moveToken(
  gameState: GameState,
  playerIndex: number,
  tokenId: number,
  diceValue: number
): { state: GameState; captured: boolean; finished: boolean } {
  const state = JSON.parse(JSON.stringify(gameState)) as GameState;
  const player = state.players[playerIndex];
  const token = player.tokens[tokenId];
  let captured = false;
  let finished = false;

  if (!canTokenMove(token, diceValue, player)) {
    return { state, captured: false, finished: false };
  }

  // Move from home
  if (token.isHome) {
    token.isHome = false;
    token.position = START_POSITIONS[player.color];
    // Check for capture at start position
    captured = checkAndCapture(state, player, token);
    return { state, captured, finished: false };
  }

  // Move on final path
  if (token.finalPathPosition >= 0) {
    const newFinalPos = token.finalPathPosition + diceValue;
    if (newFinalPos === FINAL_PATH_LENGTH) {
      token.isFinished = true;
      token.finalPathPosition = FINAL_PATH_LENGTH;
      finished = true;
      // Check if player has finished all tokens
      if (player.tokens.every((t) => t.isFinished)) {
        state.finishCount++;
        player.hasFinished = true;
        player.finishOrder = state.finishCount;
        // Check if game is over (only 1 player left)
        const activePlayers = state.players.filter((p) => !p.hasFinished);
        if (activePlayers.length <= 1) {
          state.gameOver = true;
          state.winner = player.name;
        }
      }
    } else {
      token.finalPathPosition = newFinalPos;
    }
    return { state, captured, finished };
  }

  // Move on main path
  const startPos = START_POSITIONS[player.color];
  const stepsFromStart = (token.position - startPos + MAIN_PATH_LENGTH) % MAIN_PATH_LENGTH;
  const totalSteps = stepsFromStart + diceValue;

  if (totalSteps >= MAIN_PATH_LENGTH) {
    // Enter final path
    token.finalPathPosition = totalSteps - MAIN_PATH_LENGTH;
    token.position = -1;
    if (token.finalPathPosition === FINAL_PATH_LENGTH) {
      token.isFinished = true;
      finished = true;
      if (player.tokens.every((t) => t.isFinished)) {
        state.finishCount++;
        player.hasFinished = true;
        player.finishOrder = state.finishCount;
        const activePlayers = state.players.filter((p) => !p.hasFinished);
        if (activePlayers.length <= 1) {
          state.gameOver = true;
          state.winner = player.name;
        }
      }
    }
  } else {
    token.position = (token.position + diceValue) % MAIN_PATH_LENGTH;
    // Check capture
    captured = checkAndCapture(state, player, token);
  }

  return { state, captured, finished };
}

function checkAndCapture(state: GameState, currentPlayer: Player, movedToken: Token): boolean {
  if (SAFE_POSITIONS.includes(movedToken.position)) return false;

  let captured = false;
  for (const otherPlayer of state.players) {
    if (otherPlayer.color === currentPlayer.color) continue;
    for (const otherToken of otherPlayer.tokens) {
      if (!otherToken.isHome && !otherToken.isFinished && otherToken.finalPathPosition < 0) {
        if (otherToken.position === movedToken.position) {
          // Send token home
          otherToken.isHome = true;
          otherToken.position = -1;
          captured = true;
        }
      }
    }
  }
  return captured;
}

// Advance to next player's turn
export function nextTurn(state: GameState, gotSix: boolean, captured: boolean): GameState {
  const newState = JSON.parse(JSON.stringify(state)) as GameState;

  // Extra turn if rolled 6 or captured
  if (gotSix || captured) {
    if (gotSix) {
      newState.consecutiveSixes++;
      // Three consecutive sixes = lose turn
      if (newState.consecutiveSixes >= 3) {
        newState.consecutiveSixes = 0;
        // Skip to next player
        do {
          newState.currentPlayerIndex = (newState.currentPlayerIndex + 1) % newState.players.length;
        } while (newState.players[newState.currentPlayerIndex].hasFinished);
        newState.turnMessage = `${newState.players[newState.currentPlayerIndex].name}'s turn (3 sixes penalty!)`;
      } else {
        newState.turnMessage = `${newState.players[newState.currentPlayerIndex].name} rolled 6! Extra turn!`;
      }
    } else {
      newState.consecutiveSixes = 0;
      newState.turnMessage = `${newState.players[newState.currentPlayerIndex].name} captured! Extra turn!`;
    }
  } else {
    newState.consecutiveSixes = 0;
    // Move to next active player
    do {
      newState.currentPlayerIndex = (newState.currentPlayerIndex + 1) % newState.players.length;
    } while (newState.players[newState.currentPlayerIndex].hasFinished);
    newState.turnMessage = `${newState.players[newState.currentPlayerIndex].name}'s turn`;
  }

  newState.diceRolled = false;
  return newState;
}

// Board coordinate mapping - maps position index to pixel coordinates for render
// The board is a 15x15 grid
export type CellCoord = { row: number; col: number };

// Generate the path coordinates for the main board (0-51)
export function getMainPathCoords(): CellCoord[] {
  const coords: CellCoord[] = [];

  // Starting from red's start (top row, going right)
  // Top horizontal path (positions 0-4): row 6, cols 1-5
  coords.push({ row: 6, col: 1 }); // 0 - Red start
  coords.push({ row: 6, col: 2 }); // 1
  coords.push({ row: 6, col: 3 }); // 2
  coords.push({ row: 6, col: 4 }); // 3
  coords.push({ row: 6, col: 5 }); // 4

  // Going up: row 5->0, col 6
  coords.push({ row: 5, col: 6 }); // 5
  coords.push({ row: 4, col: 6 }); // 6
  coords.push({ row: 3, col: 6 }); // 7
  coords.push({ row: 2, col: 6 }); // 8 - safe
  coords.push({ row: 1, col: 6 }); // 9
  coords.push({ row: 0, col: 6 }); // 10

  // Turn right: row 0, cols 7-8
  coords.push({ row: 0, col: 7 }); // 11
  coords.push({ row: 0, col: 8 }); // 12

  // Going down: rows 1-5, col 8
  coords.push({ row: 1, col: 8 }); // 13 - Green start
  coords.push({ row: 2, col: 8 }); // 14
  coords.push({ row: 3, col: 8 }); // 15
  coords.push({ row: 4, col: 8 }); // 16
  coords.push({ row: 5, col: 8 }); // 17

  // Going right: row 6, cols 9-13
  coords.push({ row: 6, col: 9 }); // 18
  coords.push({ row: 6, col: 10 }); // 19
  coords.push({ row: 6, col: 11 }); // 20
  coords.push({ row: 6, col: 12 }); // 21 - safe
  coords.push({ row: 6, col: 13 }); // 22
  coords.push({ row: 6, col: 14 }); // 23

  // Turn down: rows 7-8, col 14
  coords.push({ row: 7, col: 14 }); // 24
  coords.push({ row: 8, col: 14 }); // 25

  // Going left: row 8, cols 13-9
  coords.push({ row: 8, col: 13 }); // 26 - Yellow start
  coords.push({ row: 8, col: 12 }); // 27
  coords.push({ row: 8, col: 11 }); // 28
  coords.push({ row: 8, col: 10 }); // 29
  coords.push({ row: 8, col: 9 }); // 30

  // Going down: rows 9-13, col 8
  coords.push({ row: 9, col: 8 }); // 31
  coords.push({ row: 10, col: 8 }); // 32
  coords.push({ row: 11, col: 8 }); // 33
  coords.push({ row: 12, col: 8 }); // 34 - safe
  coords.push({ row: 13, col: 8 }); // 35
  coords.push({ row: 14, col: 8 }); // 36

  // Turn left: rows 14, cols 7-6
  coords.push({ row: 14, col: 7 }); // 37
  coords.push({ row: 14, col: 6 }); // 38

  // Going up: row 13-9, col 6
  coords.push({ row: 13, col: 6 }); // 39 - Blue start
  coords.push({ row: 12, col: 6 }); // 40
  coords.push({ row: 11, col: 6 }); // 41
  coords.push({ row: 10, col: 6 }); // 42
  coords.push({ row: 9, col: 6 }); // 43

  // Going left: row 8, cols 5-1
  coords.push({ row: 8, col: 5 }); // 44
  coords.push({ row: 8, col: 4 }); // 45
  coords.push({ row: 8, col: 3 }); // 46
  coords.push({ row: 8, col: 2 }); // 47 - safe
  coords.push({ row: 8, col: 1 }); // 48
  coords.push({ row: 8, col: 0 }); // 49

  // Turn up: rows 7-6, col 0
  coords.push({ row: 7, col: 0 }); // 50
  coords.push({ row: 6, col: 0 }); // 51 - connects back to 0 area

  return coords;
}

// Final path coordinates for each color
export function getFinalPathCoords(color: PlayerColor): CellCoord[] {
  switch (color) {
    case 'red':
      // row 7, cols 1-6
      return [
        { row: 7, col: 1 },
        { row: 7, col: 2 },
        { row: 7, col: 3 },
        { row: 7, col: 4 },
        { row: 7, col: 5 },
        { row: 7, col: 6 },
      ];
    case 'green':
      // rows 1-6, col 7
      return [
        { row: 1, col: 7 },
        { row: 2, col: 7 },
        { row: 3, col: 7 },
        { row: 4, col: 7 },
        { row: 5, col: 7 },
        { row: 6, col: 7 },
      ];
    case 'yellow':
      // row 7, cols 13-8
      return [
        { row: 7, col: 13 },
        { row: 7, col: 12 },
        { row: 7, col: 11 },
        { row: 7, col: 10 },
        { row: 7, col: 9 },
        { row: 7, col: 8 },
      ];
    case 'blue':
      // rows 13-8, col 7
      return [
        { row: 13, col: 7 },
        { row: 12, col: 7 },
        { row: 11, col: 7 },
        { row: 10, col: 7 },
        { row: 9, col: 7 },
        { row: 8, col: 7 },
      ];
  }
}

// Home area coordinates (for displaying tokens at home)
export function getHomeCoords(color: PlayerColor): CellCoord[] {
  switch (color) {
    case 'red':
      return [
        { row: 1, col: 1 },
        { row: 1, col: 3 },
        { row: 3, col: 1 },
        { row: 3, col: 3 },
      ];
    case 'green':
      return [
        { row: 1, col: 10 },
        { row: 1, col: 12 },
        { row: 3, col: 10 },
        { row: 3, col: 12 },
      ];
    case 'yellow':
      return [
        { row: 10, col: 10 },
        { row: 10, col: 12 },
        { row: 12, col: 10 },
        { row: 12, col: 12 },
      ];
    case 'blue':
      return [
        { row: 10, col: 1 },
        { row: 10, col: 3 },
        { row: 12, col: 1 },
        { row: 12, col: 3 },
      ];
  }
}
