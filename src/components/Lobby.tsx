'use client';

import { useState } from 'react';

interface LobbyProps {
  onCreateRoom: (name: string) => void;
  onJoinRoom: (name: string, roomId: string) => void;
  error: string;
  loading: boolean;
  connected: boolean;
}

export default function Lobby({ onCreateRoom, onJoinRoom, error, loading, connected }: LobbyProps) {
  const [playerName, setPlayerName] = useState('');
  const [roomCode, setRoomCode] = useState('');
  const [mode, setMode] = useState<'menu' | 'create' | 'join'>('menu');

  const handleCreate = () => {
    if (playerName.trim()) {
      onCreateRoom(playerName.trim());
    }
  };

  const handleJoin = () => {
    if (playerName.trim() && roomCode.trim()) {
      onJoinRoom(playerName.trim(), roomCode.trim().toUpperCase());
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        {/* Logo */}
        <div className="text-center mb-8">
          <h1 className="text-5xl md:text-6xl font-extrabold mb-2">
            <span className="text-red-500">L</span>
            <span className="text-green-500">U</span>
            <span className="text-yellow-400">D</span>
            <span className="text-blue-500">O</span>
          </h1>
          <p className="text-gray-300 text-lg">Arena</p>
          <div className="flex justify-center gap-2 mt-3">
            <div className="w-3 h-3 rounded-full bg-red-500 animate-bounce" style={{ animationDelay: '0ms' }}></div>
            <div className="w-3 h-3 rounded-full bg-green-500 animate-bounce" style={{ animationDelay: '100ms' }}></div>
            <div className="w-3 h-3 rounded-full bg-yellow-400 animate-bounce" style={{ animationDelay: '200ms' }}></div>
            <div className="w-3 h-3 rounded-full bg-blue-500 animate-bounce" style={{ animationDelay: '300ms' }}></div>
          </div>
        </div>

        {/* Card */}
        <div className="bg-white/10 backdrop-blur-lg rounded-2xl p-6 md:p-8 border border-white/20 shadow-2xl">
          {/* Connection status */}
          <div className={`flex items-center gap-2 text-xs mb-3 ${connected ? 'text-green-400' : 'text-red-400'}`}>
            <span className={`w-2 h-2 rounded-full ${connected ? 'bg-green-400' : 'bg-red-400 animate-pulse'}`}></span>
            {connected ? 'Connected to server' : 'Connecting to server...'}
          </div>

          {error && (
            <div className="bg-red-500/20 border border-red-500/50 text-red-200 px-4 py-3 rounded-lg mb-4 text-sm">
              {error}
            </div>
          )}

          {mode === 'menu' && (
            <div className="space-y-4">
              <h2 className="text-xl font-bold text-center mb-6">Welcome to Ludo Arena!</h2>
              <button
                onClick={() => setMode('create')}
                className="w-full py-4 bg-gradient-to-r from-green-500 to-emerald-600 hover:from-green-600 hover:to-emerald-700 rounded-xl text-lg font-bold transition-all hover:scale-[1.02] active:scale-95 shadow-lg"
              >
                🎮 Create Room
              </button>
              <button
                onClick={() => setMode('join')}
                className="w-full py-4 bg-gradient-to-r from-blue-500 to-indigo-600 hover:from-blue-600 hover:to-indigo-700 rounded-xl text-lg font-bold transition-all hover:scale-[1.02] active:scale-95 shadow-lg"
              >
                🚪 Join Room
              </button>
              <div className="text-center text-gray-400 text-sm mt-4">
                Play with 2-4 players online
              </div>
            </div>
          )}

          {mode === 'create' && (
            <div className="space-y-4">
              <button
                onClick={() => setMode('menu')}
                className="text-gray-400 hover:text-white transition-colors text-sm flex items-center gap-1"
              >
                ← Back
              </button>
              <h2 className="text-xl font-bold">Create a Room</h2>
              <div>
                <label className="block text-sm text-gray-300 mb-2">Your Name</label>
                <input
                  type="text"
                  value={playerName}
                  onChange={(e) => setPlayerName(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleCreate()}
                  placeholder="Enter your name"
                  maxLength={20}
                  className="w-full px-4 py-3 bg-white/10 border border-white/20 rounded-lg text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-transparent"
                />
              </div>
              <button
                onClick={handleCreate}
                disabled={!playerName.trim() || loading || !connected}
                className="w-full py-3 bg-gradient-to-r from-green-500 to-emerald-600 hover:from-green-600 hover:to-emerald-700 rounded-lg font-bold transition-all hover:scale-[1.02] active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100"
              >
                {loading ? 'Creating...' : !connected ? 'Connecting...' : 'Create Room'}
              </button>
            </div>
          )}

          {mode === 'join' && (
            <div className="space-y-4">
              <button
                onClick={() => setMode('menu')}
                className="text-gray-400 hover:text-white transition-colors text-sm flex items-center gap-1"
              >
                ← Back
              </button>
              <h2 className="text-xl font-bold">Join a Room</h2>
              <div>
                <label className="block text-sm text-gray-300 mb-2">Your Name</label>
                <input
                  type="text"
                  value={playerName}
                  onChange={(e) => setPlayerName(e.target.value)}
                  placeholder="Enter your name"
                  maxLength={20}
                  className="w-full px-4 py-3 bg-white/10 border border-white/20 rounded-lg text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
              </div>
              <div>
                <label className="block text-sm text-gray-300 mb-2">Room Code</label>
                <input
                  type="text"
                  value={roomCode}
                  onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                  onKeyDown={(e) => e.key === 'Enter' && handleJoin()}
                  placeholder="Enter 6-digit code"
                  maxLength={6}
                  className="w-full px-4 py-3 bg-white/10 border border-white/20 rounded-lg text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent uppercase tracking-widest text-center text-xl font-mono"
                />
              </div>
              <button
                onClick={handleJoin}
                disabled={!playerName.trim() || !roomCode.trim() || loading || !connected}
                className="w-full py-3 bg-gradient-to-r from-blue-500 to-indigo-600 hover:from-blue-600 hover:to-indigo-700 rounded-lg font-bold transition-all hover:scale-[1.02] active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100"
              >
                {loading ? 'Joining...' : !connected ? 'Connecting...' : 'Join Room'}
              </button>
            </div>
          )}
        </div>

        {/* Rules hint */}
        <div className="text-center mt-6 text-gray-500 text-xs">
          Roll a 6 to bring tokens out • Capture opponents • First to finish wins!
        </div>
      </div>
    </div>
  );
}
