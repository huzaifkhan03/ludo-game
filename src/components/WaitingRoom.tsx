'use client';

interface WaitingRoomProps {
  roomId: string;
  players: Array<{
    id: string;
    name: string;
    color: string;
  }>;
  isHost: boolean;
  onStartGame: () => void;
  myPlayerId: string;
}

const colorBg: Record<string, string> = {
  red: 'bg-red-500',
  green: 'bg-green-500',
  yellow: 'bg-yellow-400',
  blue: 'bg-blue-500',
};

const colorBorder: Record<string, string> = {
  red: 'border-red-500/50',
  green: 'border-green-500/50',
  yellow: 'border-yellow-400/50',
  blue: 'border-blue-500/50',
};

export default function WaitingRoom({ roomId, players, isHost, onStartGame, myPlayerId }: WaitingRoomProps) {
  const copyCode = () => {
    navigator.clipboard.writeText(roomId);
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className="w-full max-w-lg">
        {/* Header */}
        <div className="text-center mb-6">
          <h1 className="text-3xl md:text-4xl font-extrabold mb-2">
            <span className="text-red-500">L</span>
            <span className="text-green-500">U</span>
            <span className="text-yellow-400">D</span>
            <span className="text-blue-500">O</span>
            <span className="text-white ml-2">Arena</span>
          </h1>
        </div>

        {/* Room Code */}
        <div className="bg-white/10 backdrop-blur-lg rounded-2xl p-6 border border-white/20 shadow-2xl mb-6">
          <div className="text-center mb-4">
            <p className="text-gray-400 text-sm mb-2">Room Code</p>
            <div className="flex items-center justify-center gap-3">
              <span className="text-4xl md:text-5xl font-mono font-bold tracking-[0.3em] text-white">
                {roomId}
              </span>
              <button
                onClick={copyCode}
                className="p-2 bg-white/10 hover:bg-white/20 rounded-lg transition-colors"
                title="Copy room code"
              >
                📋
              </button>
            </div>
            <p className="text-gray-500 text-xs mt-2">Share this code with friends to join</p>
          </div>
        </div>

        {/* Players */}
        <div className="bg-white/10 backdrop-blur-lg rounded-2xl p-6 border border-white/20 shadow-2xl mb-6">
          <h2 className="font-bold text-lg mb-4">Players ({players.length}/4)</h2>
          <div className="space-y-3">
            {players.map((player, index) => (
              <div
                key={player.id}
                className={`flex items-center gap-3 p-3 rounded-xl bg-white/5 border ${
                  colorBorder[player.color] || 'border-white/10'
                } animate-slide-in`}
              >
                <div className={`w-8 h-8 rounded-full ${colorBg[player.color]} flex items-center justify-center text-white font-bold text-sm`}>
                  {player.name.charAt(0).toUpperCase()}
                </div>
                <div className="flex-1">
                  <span className="font-medium">
                    {player.name}
                    {player.id === myPlayerId ? ' (You)' : ''}
                  </span>
                  <span className="text-xs text-gray-400 ml-2 capitalize">{player.color}</span>
                </div>
                {index === 0 && (
                  <span className="text-xs bg-yellow-500/20 text-yellow-300 px-2 py-1 rounded-full">Host</span>
                )}
              </div>
            ))}

            {/* Empty slots */}
            {Array.from({ length: 4 - players.length }).map((_, i) => (
              <div
                key={`empty-${i}`}
                className="flex items-center gap-3 p-3 rounded-xl bg-white/5 border border-dashed border-white/10"
              >
                <div className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center text-gray-600">
                  ?
                </div>
                <span className="text-gray-600">Waiting for player...</span>
              </div>
            ))}
          </div>
        </div>

        {/* Start button */}
        {isHost ? (
          <button
            onClick={onStartGame}
            disabled={players.length < 2}
            className="w-full py-4 bg-gradient-to-r from-green-500 to-emerald-600 hover:from-green-600 hover:to-emerald-700 rounded-xl text-lg font-bold transition-all hover:scale-[1.02] active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100 shadow-lg"
          >
            {players.length < 2 ? 'Waiting for players... (min 2)' : `Start Game (${players.length} players)`}
          </button>
        ) : (
          <div className="text-center">
            <div className="inline-flex items-center gap-2 bg-white/10 px-6 py-3 rounded-xl">
              <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse" />
              <span className="text-gray-300">Waiting for host to start...</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
