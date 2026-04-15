'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { getSocket, isSocketConnected, disconnectSocket } from '@/lib/socket';
import { canTokenMove } from '@/lib/gameEngine';
import Lobby from '@/components/Lobby';
import WaitingRoom from '@/components/WaitingRoom';
import LudoBoard from '@/components/LudoBoard';
import Dice from '@/components/Dice';
import PlayerInfo from '@/components/PlayerInfo';
import Chat from '@/components/Chat';
import GameOver from '@/components/GameOver';

type Phase = 'lobby' | 'waiting' | 'playing';

interface ChatMessage {
  id: string;
  playerId: string;
  playerName: string;
  playerColor: string;
  message: string;
  timestamp: number;
}

export default function Home() {
  const [phase, setPhase] = useState<Phase>('lobby');
  const [roomId, setRoomId] = useState('');
  const [playerId, setPlayerId] = useState('');
  const [myColor, setMyColor] = useState('');
  const [gameState, setGameState] = useState<any>(null);
  const [diceRolling, setDiceRolling] = useState(false);
  const [canRoll, setCanRoll] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatOpen, setChatOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notification, setNotification] = useState('');
  const [turnTimer, setTurnTimer] = useState(30);
  const [connected, setConnected] = useState(false);
  const notifTimeout = useRef<NodeJS.Timeout | null>(null);
  const playerIdRef = useRef('');
  const autoMovedRef = useRef(false);

  const showNotification = useCallback((msg: string, duration = 2500) => {
    setNotification(msg);
    if (notifTimeout.current) clearTimeout(notifTimeout.current);
    notifTimeout.current = setTimeout(() => setNotification(''), duration);
  }, []);

  // Keep playerIdRef in sync
  useEffect(() => { playerIdRef.current = playerId; }, [playerId]);

  // Determine if it's my turn
  const isMyTurn = gameState && gameState.gameStarted && !gameState.gameOver &&
    gameState.players[gameState.currentPlayerIndex]?.id === playerId;

  useEffect(() => {
    const socket = getSocket();
    socket.connect();

    socket.on('connect', () => setConnected(true));
    socket.on('disconnect', () => setConnected(false));
    socket.on('connect_error', () => setConnected(false));

    socket.on('game-update', (state) => {
      setGameState(state);
      const me = state.players[state.currentPlayerIndex];
      setCanRoll(me?.id === playerIdRef.current && !state.diceRolled && state.gameStarted && !state.gameOver);
    });

    socket.on('game-started', (state) => {
      setGameState(state);
      setPhase('playing');
      setTurnTimer(30);
      const me = state.players[state.currentPlayerIndex];
      setCanRoll(me?.id === playerIdRef.current);
      showNotification('Game started!');
    });

    socket.on('dice-rolled', ({ diceValue, canMove }) => {
      setDiceRolling(true);
      setTimeout(() => {
        setDiceRolling(false);
        if (!canMove) {
          showNotification(`Rolled ${diceValue} - No moves available`, 1500);
        }
      }, 600);
    });

    socket.on('timer-tick', (time: number) => {
      setTurnTimer(time);
    });

    socket.on('auto-skip', () => {
      // Timer reset handled by game-update
    });

    socket.on('turn-skipped', () => {
      showNotification('Turn skipped - Time up!', 1500);
    });

    socket.on('token-moved', ({ captured, finished }) => {
      if (captured) showNotification('Token captured!');
      if (finished) showNotification('Token reached home!');
    });

    socket.on('player-joined', ({ name, playerCount }) => {
      showNotification(`${name} joined (${playerCount}/4)`);
    });

    socket.on('player-left', ({ name }) => {
      showNotification(`${name} left the game`);
    });

    socket.on('new-message', (msg: ChatMessage) => {
      setChatMessages((prev) => [...prev, msg]);
      setChatOpen((open) => {
        if (!open) setUnreadCount((c) => c + 1);
        return open;
      });
    });

    socket.on('chat-history', (msgs: ChatMessage[]) => {
      setChatMessages(msgs);
    });

    return () => {
      socket.off('connect');
      socket.off('disconnect');
      socket.off('connect_error');
      socket.off('game-update');
      socket.off('game-started');
      socket.off('dice-rolled');
      socket.off('timer-tick');
      socket.off('auto-skip');
      socket.off('turn-skipped');
      socket.off('token-moved');
      socket.off('player-joined');
      socket.off('player-left');
      socket.off('new-message');
      socket.off('chat-history');
      disconnectSocket();
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showNotification]);

  const handleCreateRoom = useCallback((name: string) => {
    if (!isSocketConnected()) {
      setError('Not connected to server. Please wait and try again.');
      return;
    }
    setLoading(true);
    setError('');
    getSocket().timeout(8000).emit('create-room', { playerName: name }, (err: any, res: any) => {
      setLoading(false);
      if (err) { setError('Server not responding. Please try again.'); return; }
      if (res.error) { setError(res.error); return; }
      setRoomId(res.roomId);
      setPlayerId(res.playerId);
      setMyColor(res.color);
      setGameState(res.gameState);
      setPhase('waiting');
    });
  }, []);

  const handleJoinRoom = useCallback((name: string, roomCode: string) => {
    if (!isSocketConnected()) {
      setError('Not connected to server. Please wait and try again.');
      return;
    }
    setLoading(true);
    setError('');
    getSocket().timeout(8000).emit('join-room', { roomId: roomCode, playerName: name }, (err: any, res: any) => {
      setLoading(false);
      if (err) { setError('Server not responding. Please try again.'); return; }
      if (res.error) {
        setError(res.error);
        return;
      }
      setRoomId(res.roomId);
      setPlayerId(res.playerId);
      setMyColor(res.color);
      setGameState(res.gameState);
      setPhase('waiting');
    });
  }, []);

  const handleStartGame = useCallback(() => {
    getSocket().emit('start-game', (res: any) => {
      if (res.error) showNotification(res.error);
    });
  }, [showNotification]);

  const handleRollDice = useCallback(() => {
    if (!canRoll || diceRolling) return;
    getSocket().emit('roll-dice', (res: any) => {
      if (res.error) showNotification(res.error);
    });
  }, [canRoll, diceRolling, showNotification]);

  const handleTokenClick = useCallback((tokenId: number) => {
    if (!gameState || !gameState.diceRolled) return;
    getSocket().emit('move-token', { tokenId }, (res: any) => {
      if (res.error) showNotification(res.error);
    });
  }, [gameState, showNotification]);

  // Auto-move: if only one token can move after dice roll, auto-select it
  // Wait for dice animation to finish first (diceRolling=false), then auto-move
  useEffect(() => {
    // Reset flag when new turn starts (diceRolled becomes false)
    if (!gameState?.diceRolled) {
      autoMovedRef.current = false;
      return;
    }
    // Don't fire while dice is still animating
    if (diceRolling) return;
    // Don't fire twice
    if (autoMovedRef.current) return;
    if (!gameState || !gameState.gameStarted || gameState.gameOver) return;

    const me = gameState.players.find((p: any) => p.id === playerIdRef.current);
    if (!me || gameState.players[gameState.currentPlayerIndex]?.id !== me.id) return;

    const movableTokens = me.tokens.filter((t: any) =>
      !t.isFinished && canTokenMove(t, gameState.diceValue, me)
    );

    if (movableTokens.length === 1) {
      autoMovedRef.current = true;
      const timer = setTimeout(() => {
        getSocket().emit('move-token', { tokenId: movableTokens[0].id }, (res: any) => {
          if (res.error) showNotification(res.error);
        });
      }, 350);
      return () => clearTimeout(timer);
    }
  }, [gameState, diceRolling, showNotification]);

  const handleSendMessage = useCallback((message: string) => {
    getSocket().emit('send-message', { message });
  }, []);

  const handlePlayAgain = useCallback(() => {
    setPhase('lobby');
    setGameState(null);
    setRoomId('');
    setPlayerId('');
    setMyColor('');
    setChatMessages([]);
    setError('');
    setTurnTimer(30);
  }, []);

  const toggleChat = () => {
    setChatOpen((prev) => !prev);
    if (!chatOpen) setUnreadCount(0);
  };

  // Lobby
  if (phase === 'lobby') {
    return (
      <main className="min-h-screen flex items-center justify-center p-4">
        <Lobby onCreateRoom={handleCreateRoom} onJoinRoom={handleJoinRoom} error={error} loading={loading} connected={connected} />
      </main>
    );
  }

  // Waiting Room
  if (phase === 'waiting' && gameState) {
    return (
      <main className="min-h-screen flex items-center justify-center p-4">
        <WaitingRoom
          roomId={roomId}
          players={gameState.players}
          isHost={gameState.players[0]?.id === playerId}
          onStartGame={handleStartGame}
          myPlayerId={playerId}
        />
      </main>
    );
  }

  // Game
  if (phase === 'playing' && gameState) {
    const currentPlayer = gameState.players[gameState.currentPlayerIndex];

    return (
      <main className="min-h-screen flex flex-col lg:flex-row items-center justify-center gap-3 p-2 lg:p-4 relative">
        {/* Notification toast */}
        {notification && (
          <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 bg-slate-800/95 backdrop-blur border border-slate-600 text-white px-5 py-2.5 rounded-xl shadow-2xl text-sm font-medium no-move-toast">
            {notification}
          </div>
        )}

        {/* Left side: Player Info */}
        <div className="w-full lg:w-48 order-3 lg:order-1 flex-shrink-0">
          <PlayerInfo
            players={gameState.players}
            currentPlayerIndex={gameState.currentPlayerIndex}
            myPlayerId={playerId}
            turnTimer={turnTimer}
          />
        </div>

        {/* Center: Board + Dice */}
        <div className="flex flex-col items-center gap-2 order-1 lg:order-2 flex-shrink-0">
          {/* Turn message */}
          <div className="text-center">
            <p className="text-sm text-slate-300 font-medium">
              {gameState.turnMessage}
            </p>
            <p className="text-xs text-slate-500 mt-0.5">Room: {roomId}</p>
          </div>

          {/* Board */}
          <div>
            <LudoBoard
              players={gameState.players}
              currentPlayerIndex={gameState.currentPlayerIndex}
              myPlayerId={playerId}
              diceValue={gameState.diceValue}
              diceRolled={gameState.diceRolled}
              onTokenClick={handleTokenClick}
              gameStarted={gameState.gameStarted}
            />
          </div>

          {/* Dice */}
          <div className="flex items-center gap-4">
            <Dice
              value={gameState.diceValue}
              rolling={diceRolling}
              canRoll={isMyTurn && canRoll}
              onRoll={handleRollDice}
              playerColor={currentPlayer?.color || 'red'}
            />
            {isMyTurn && (
              <span className="text-xs text-emerald-400 font-medium animate-pulse">
                Your turn!
              </span>
            )}
          </div>
        </div>

        {/* Right side: Chat */}
        <div className="w-full lg:w-72 order-2 lg:order-3">
          {/* Mobile chat toggle */}
          <button
            onClick={toggleChat}
            className="lg:hidden w-full flex items-center justify-center gap-2 py-2 bg-slate-800 border border-slate-700 rounded-lg text-sm text-white mb-2"
          >
            💬 Chat
            {unreadCount > 0 && (
              <span className="bg-red-500 text-white text-xs w-5 h-5 flex items-center justify-center rounded-full">
                {unreadCount}
              </span>
            )}
          </button>

          {/* Desktop always visible, mobile toggleable */}
          <div className={`${chatOpen ? 'block' : 'hidden'} lg:block`}>
            <Chat
              messages={chatMessages}
              onSendMessage={handleSendMessage}
              currentPlayerId={playerId}
            />
          </div>
        </div>

        {/* Game Over Modal */}
        {gameState.gameOver && gameState.winner && (
          <GameOver
            winner={gameState.winner}
            players={gameState.players}
            onPlayAgain={handlePlayAgain}
          />
        )}
      </main>
    );
  }

  return (
    <main className="min-h-screen flex items-center justify-center">
      <div className="text-white text-lg">Loading...</div>
    </main>
  );
}
