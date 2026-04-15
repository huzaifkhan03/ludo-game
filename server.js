// Socket.IO Custom Server for Ludo Game
const { createServer } = require('http');
const { parse } = require('url');
const next = require('next');
const { Server } = require('socket.io');
const crypto = require('crypto');

function secureRollDice() {
  return crypto.randomInt(1, 7); // 1-6 inclusive, cryptographically random
}

const dev = process.env.NODE_ENV !== 'production';
const hostname = '0.0.0.0';
const port = parseInt(process.env.PORT || '3000', 10);

const app = next({ dev, hostname, port });
const handle = app.getRequestHandler();

// In-memory stores
const rooms = new Map();
const chatMessages = new Map();
const turnTimers = new Map(); // roomId -> interval

const TURN_TIME = 30; // seconds per turn
const COLORS = ['red', 'green', 'yellow', 'blue'];
const START_POSITIONS = { red: 0, green: 13, yellow: 26, blue: 39 };
const SAFE_POSITIONS = [0, 8, 13, 21, 26, 34, 39, 47];
const MAIN_PATH_LENGTH = 52;
const FINAL_PATH_LENGTH = 6;

function createTokens(color) {
  return [0, 1, 2, 3].map((id) => ({
    id, color, position: -1, isHome: true, isFinished: false, finalPathPosition: -1,
  }));
}

function createRoom(roomId) {
  return {
    roomId, players: [], currentPlayerIndex: 0,
    diceValue: 0, diceRolled: false,
    gameStarted: false, gameOver: false, winner: null,
    turnMessage: 'Waiting for players...',
    consecutiveSixes: 0, finishCount: 0,
    turnTimer: TURN_TIME,
  };
}

function canTokenMove(token, diceValue, playerColor) {
  if (token.isFinished) return false;
  if (token.isHome) return diceValue === 6;
  if (token.finalPathPosition >= 0) return token.finalPathPosition + diceValue <= FINAL_PATH_LENGTH;
  const startPos = START_POSITIONS[playerColor];
  const stepsFromStart = (token.position - startPos + MAIN_PATH_LENGTH) % MAIN_PATH_LENGTH;
  return stepsFromStart + diceValue <= MAIN_PATH_LENGTH + FINAL_PATH_LENGTH;
}

function canPlayerMove(player, diceValue) {
  return player.tokens.some((t) => canTokenMove(t, diceValue, player.color));
}

function checkAndCapture(room, currentPlayer, movedToken) {
  if (SAFE_POSITIONS.includes(movedToken.position)) return false;
  let captured = false;
  for (const other of room.players) {
    if (other.color === currentPlayer.color) continue;
    for (const t of other.tokens) {
      if (!t.isHome && !t.isFinished && t.finalPathPosition < 0 && t.position === movedToken.position) {
        t.isHome = true;
        t.position = -1;
        captured = true;
      }
    }
  }
  return captured;
}

function moveToken(room, playerIndex, tokenId, diceValue) {
  const player = room.players[playerIndex];
  const token = player.tokens[tokenId];
  if (!canTokenMove(token, diceValue, player.color)) return { captured: false, finished: false, valid: false };

  let captured = false, finished = false;

  if (token.isHome) {
    token.isHome = false;
    token.position = START_POSITIONS[player.color];
    captured = checkAndCapture(room, player, token);
    return { captured, finished: false, valid: true };
  }

  if (token.finalPathPosition >= 0) {
    const newP = token.finalPathPosition + diceValue;
    if (newP === FINAL_PATH_LENGTH) {
      token.isFinished = true; token.finalPathPosition = FINAL_PATH_LENGTH; finished = true;
      checkPlayerFinished(room, player);
    } else {
      token.finalPathPosition = newP;
    }
    return { captured, finished, valid: true };
  }

  const startPos = START_POSITIONS[player.color];
  const steps = (token.position - startPos + MAIN_PATH_LENGTH) % MAIN_PATH_LENGTH;
  const total = steps + diceValue;

  if (total >= MAIN_PATH_LENGTH) {
    token.finalPathPosition = total - MAIN_PATH_LENGTH;
    token.position = -1;
    if (token.finalPathPosition === FINAL_PATH_LENGTH) {
      token.isFinished = true; finished = true;
      checkPlayerFinished(room, player);
    }
  } else {
    token.position = (token.position + diceValue) % MAIN_PATH_LENGTH;
    captured = checkAndCapture(room, player, token);
  }

  return { captured, finished, valid: true };
}

function checkPlayerFinished(room, player) {
  if (player.tokens.every((t) => t.isFinished)) {
    room.finishCount++;
    player.hasFinished = true;
    player.finishOrder = room.finishCount;
    const active = room.players.filter((p) => !p.hasFinished);
    if (active.length <= 1) {
      room.gameOver = true;
      room.winner = player.name;
    }
  }
}

function nextTurn(room, gotSix, captured) {
  if (gotSix || captured) {
    if (gotSix) {
      room.consecutiveSixes++;
      if (room.consecutiveSixes >= 3) {
        room.consecutiveSixes = 0;
        advanceToNextPlayer(room);
        room.turnMessage = `${room.players[room.currentPlayerIndex].name}'s turn (3 sixes penalty!)`;
      } else {
        room.turnMessage = `${room.players[room.currentPlayerIndex].name} rolled 6! Extra turn!`;
      }
    } else {
      room.consecutiveSixes = 0;
      room.turnMessage = `${room.players[room.currentPlayerIndex].name} captured! Extra turn!`;
    }
  } else {
    room.consecutiveSixes = 0;
    advanceToNextPlayer(room);
    room.turnMessage = `${room.players[room.currentPlayerIndex].name}'s turn`;
  }
  room.diceRolled = false;
  room.diceValue = 0;
  room.turnTimer = TURN_TIME;
}

function advanceToNextPlayer(room) {
  let tries = 0;
  do {
    room.currentPlayerIndex = (room.currentPlayerIndex + 1) % room.players.length;
    tries++;
  } while (room.players[room.currentPlayerIndex].hasFinished && tries < room.players.length);
}

function generateRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) code += chars.charAt(Math.floor(Math.random() * chars.length));
  return code;
}

function sanitize(str) {
  if (typeof str !== 'string') return '';
  return str.replace(/[<>"'&]/g, '').trim().slice(0, 50);
}

// ─── Turn timer management ───
function startTurnTimer(roomId, io) {
  stopTurnTimer(roomId);
  const interval = setInterval(() => {
    const room = rooms.get(roomId);
    if (!room || !room.gameStarted || room.gameOver) { stopTurnTimer(roomId); return; }

    room.turnTimer--;
    io.to(roomId).emit('timer-tick', room.turnTimer);

    if (room.turnTimer <= 0) {
      // Auto skip: if dice not rolled, auto-roll. If rolled but not moved, auto-skip.
      if (!room.diceRolled) {
        // Auto roll
        const diceValue = secureRollDice();
        room.diceValue = diceValue;
        room.diceRolled = true;
        const currentPlayer = room.players[room.currentPlayerIndex];

        if (!canPlayerMove(currentPlayer, diceValue)) {
          room.turnMessage = `${currentPlayer.name} - Time up! Rolled ${diceValue}, no moves`;
          nextTurn(room, false, false);
        } else {
          // Has moves but timed out, skip anyway
          room.turnMessage = `${currentPlayer.name} - Time up! Turn skipped`;
          nextTurn(room, false, false);
        }
      } else {
        // Dice was rolled but no token picked, skip
        const currentPlayer = room.players[room.currentPlayerIndex];
        room.turnMessage = `${currentPlayer.name} - Time up! Turn skipped`;
        nextTurn(room, false, false);
      }
      io.to(roomId).emit('game-update', room);
      io.to(roomId).emit('turn-skipped', { reason: 'timeout' });
    }
  }, 1000);
  turnTimers.set(roomId, interval);
}

function stopTurnTimer(roomId) {
  const t = turnTimers.get(roomId);
  if (t) { clearInterval(t); turnTimers.delete(roomId); }
}

function resetTurnTimer(room) {
  room.turnTimer = TURN_TIME;
}

app.prepare().then(() => {
  const httpServer = createServer((req, res) => {
    const parsedUrl = parse(req.url, true);
    handle(req, res, parsedUrl);
  });

  const io = new Server(httpServer, { cors: { origin: '*' }, pingTimeout: 60000 });

  io.on('connection', (socket) => {
    console.log(`Connected: ${socket.id}`);
    let currentRoom = null;

    socket.on('create-room', ({ playerName }, callback) => {
      const name = sanitize(playerName);
      if (!name) { callback({ error: 'Invalid name' }); return; }

      let roomId;
      do { roomId = generateRoomCode(); } while (rooms.has(roomId));

      const room = createRoom(roomId);
      const player = { id: socket.id, name, color: COLORS[0], tokens: createTokens(COLORS[0]), hasFinished: false, finishOrder: 0 };
      room.players.push(player);
      rooms.set(roomId, room);
      chatMessages.set(roomId, []);
      socket.join(roomId);
      currentRoom = roomId;
      room.turnMessage = `Waiting for more players... Room: ${roomId}`;
      callback({ roomId, playerId: socket.id, color: COLORS[0], gameState: room });
    });

    socket.on('join-room', ({ roomId, playerName }, callback) => {
      const name = sanitize(playerName);
      const rid = sanitize(roomId).toUpperCase();
      if (!name || !rid) { callback({ error: 'Invalid name or room code' }); return; }

      console.log(`Join attempt: code="${rid}" by "${name}" | Active rooms: [${[...rooms.keys()].join(', ')}]`);

      const room = rooms.get(rid);
      if (!room) { callback({ error: `Room "${rid}" not found. Active rooms: ${rooms.size}` }); return; }
      if (room.gameStarted) { callback({ error: 'Game already in progress' }); return; }
      if (room.players.length >= 4) { callback({ error: 'Room is full' }); return; }

      const color = COLORS[room.players.length];
      const player = { id: socket.id, name, color, tokens: createTokens(color), hasFinished: false, finishOrder: 0 };
      room.players.push(player);
      socket.join(rid);
      currentRoom = rid;
      room.turnMessage = `${room.players.length}/4 players. Waiting...`;

      callback({ roomId: rid, playerId: socket.id, color, gameState: room });
      io.to(rid).emit('game-update', room);
      io.to(rid).emit('player-joined', { name, color, playerCount: room.players.length });
      socket.emit('chat-history', chatMessages.get(rid) || []);
    });

    socket.on('start-game', (callback) => {
      if (!currentRoom) { callback({ error: 'Not in a room' }); return; }
      const room = rooms.get(currentRoom);
      if (!room) { callback({ error: 'Room not found' }); return; }
      if (room.players.length < 2) { callback({ error: 'Need at least 2 players' }); return; }
      if (room.players[0].id !== socket.id) { callback({ error: 'Only host can start' }); return; }
      if (room.gameStarted) { callback({ error: 'Already started' }); return; }

      room.gameStarted = true;
      room.currentPlayerIndex = 0;
      room.turnTimer = TURN_TIME;
      room.turnMessage = `${room.players[0].name}'s turn - Roll the dice!`;

      io.to(currentRoom).emit('game-started', room);
      callback({ success: true });
      startTurnTimer(currentRoom, io);
    });

    socket.on('roll-dice', (callback) => {
      if (!currentRoom) return;
      const room = rooms.get(currentRoom);
      if (!room || !room.gameStarted || room.gameOver) return;

      const currentPlayer = room.players[room.currentPlayerIndex];
      if (currentPlayer.id !== socket.id) { callback({ error: 'Not your turn' }); return; }
      if (room.diceRolled) { callback({ error: 'Already rolled' }); return; }

      const diceValue = secureRollDice();
      room.diceValue = diceValue;
      room.diceRolled = true;

      if (!canPlayerMove(currentPlayer, diceValue)) {
        room.turnMessage = `${currentPlayer.name} rolled ${diceValue} - No moves!`;
        io.to(currentRoom).emit('dice-rolled', { diceValue, canMove: false });
        io.to(currentRoom).emit('game-update', room);

        // Auto-skip after 1.5s delay so player sees the roll
        setTimeout(() => {
          const r = rooms.get(currentRoom);
          if (!r || r.gameOver) return;
          nextTurn(r, false, false);
          io.to(currentRoom).emit('game-update', r);
          io.to(currentRoom).emit('auto-skip', { diceValue });
        }, 1500);

        callback({ diceValue, canMove: false });
        return;
      }

      io.to(currentRoom).emit('dice-rolled', { diceValue, canMove: true });
      io.to(currentRoom).emit('game-update', room);
      resetTurnTimer(room);
      callback({ diceValue, canMove: true });
    });

    socket.on('move-token', ({ tokenId }, callback) => {
      if (!currentRoom) return;
      const room = rooms.get(currentRoom);
      if (!room || !room.gameStarted || room.gameOver) return;

      const playerIndex = room.currentPlayerIndex;
      const currentPlayer = room.players[playerIndex];
      if (currentPlayer.id !== socket.id) { callback({ error: 'Not your turn' }); return; }
      if (!room.diceRolled) { callback({ error: 'Roll first' }); return; }

      const result = moveToken(room, playerIndex, tokenId, room.diceValue);
      if (!result.valid) { callback({ error: 'Invalid move' }); return; }

      if (!room.gameOver) {
        nextTurn(room, room.diceValue === 6, result.captured);
      } else {
        room.turnMessage = `🎉 ${room.winner} wins the game!`;
        stopTurnTimer(currentRoom);
      }

      io.to(currentRoom).emit('game-update', room);
      io.to(currentRoom).emit('token-moved', { playerIndex, tokenId, captured: result.captured, finished: result.finished });
      callback({ success: true });
    });

    socket.on('send-message', ({ message }) => {
      if (!currentRoom) return;
      const room = rooms.get(currentRoom);
      if (!room) return;
      const player = room.players.find((p) => p.id === socket.id);
      if (!player) return;
      const text = sanitize(message);
      if (!text) return;

      const chatMsg = {
        id: `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        playerId: socket.id, playerName: player.name, playerColor: player.color,
        message: text, timestamp: Date.now(),
      };
      const msgs = chatMessages.get(currentRoom) || [];
      msgs.push(chatMsg);
      if (msgs.length > 100) msgs.shift();
      chatMessages.set(currentRoom, msgs);
      io.to(currentRoom).emit('new-message', chatMsg);
    });

    socket.on('disconnect', () => {
      console.log(`Disconnected: ${socket.id}`);
      if (!currentRoom) return;
      const room = rooms.get(currentRoom);
      if (!room) return;

      const idx = room.players.findIndex((p) => p.id === socket.id);
      if (idx === -1) return;
      const playerName = room.players[idx].name;

      if (!room.gameStarted) {
        room.players.splice(idx, 1);
        room.players.forEach((p, i) => { p.color = COLORS[i]; p.tokens.forEach((t) => (t.color = COLORS[i])); });
      } else {
        room.players[idx].hasFinished = true;
        room.players[idx].tokens.forEach((t) => { t.isHome = true; t.position = -1; t.isFinished = true; });

        if (room.currentPlayerIndex === idx) {
          const active = room.players.filter((p) => !p.hasFinished);
          if (active.length <= 1) {
            room.gameOver = true;
            room.winner = active[0]?.name || 'No one';
            room.turnMessage = `🎉 ${room.winner} wins! (Others left)`;
            stopTurnTimer(currentRoom);
          } else {
            advanceToNextPlayer(room);
            room.diceRolled = false;
            room.turnTimer = TURN_TIME;
            room.turnMessage = `${room.players[room.currentPlayerIndex].name}'s turn`;
          }
        }
      }

      io.to(currentRoom).emit('player-left', { name: playerName });
      io.to(currentRoom).emit('game-update', room);

      if (room.players.length === 0 || room.players.every((p) => p.hasFinished)) {
        stopTurnTimer(currentRoom);
        rooms.delete(currentRoom);
        chatMessages.delete(currentRoom);
      }
    });
  });

  httpServer.listen(port, () => {
    console.log(`> Ludo Game Server ready on http://${hostname}:${port}`);
  });
});
