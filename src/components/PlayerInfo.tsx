'use client';

interface PlayerInfoProps {
  players: Array<{
    id: string;
    name: string;
    color: string;
    tokens: Array<{ isHome: boolean; isFinished: boolean; finalPathPosition: number }>;
    hasFinished: boolean;
    finishOrder: number;
  }>;
  currentPlayerIndex: number;
  myPlayerId: string;
  turnTimer: number;
}

const colorConfig: Record<string, { bg: string; border: string; text: string; ring: string; dot: string; timerBg: string }> = {
  red: { bg: 'bg-red-500/15', border: 'border-red-500/40', text: 'text-red-400', ring: 'ring-red-500', dot: 'bg-red-500', timerBg: 'bg-red-500' },
  green: { bg: 'bg-green-500/15', border: 'border-green-500/40', text: 'text-green-400', ring: 'ring-green-500', dot: 'bg-green-500', timerBg: 'bg-green-500' },
  yellow: { bg: 'bg-yellow-400/15', border: 'border-yellow-400/40', text: 'text-yellow-300', ring: 'ring-yellow-400', dot: 'bg-yellow-400', timerBg: 'bg-yellow-400' },
  blue: { bg: 'bg-blue-500/15', border: 'border-blue-500/40', text: 'text-blue-400', ring: 'ring-blue-500', dot: 'bg-blue-500', timerBg: 'bg-blue-500' },
};

export default function PlayerInfo({ players, currentPlayerIndex, myPlayerId, turnTimer }: PlayerInfoProps) {
  return (
    <div className="flex flex-row lg:flex-col gap-2">
      {players.map((player, index) => {
        const cfg = colorConfig[player.color] || colorConfig.red;
        const isActive = index === currentPlayerIndex;
        const isMe = player.id === myPlayerId;
        const tokensHome = player.tokens.filter((t) => t.isHome).length;
        const tokensFinished = player.tokens.filter((t) => t.isFinished).length;
        const tokensInPlay = 4 - tokensHome - tokensFinished;

        return (
          <div
            key={player.id}
            className={`
              ${cfg.bg} ${cfg.border} border rounded-xl p-2.5 relative overflow-hidden flex-1
              ${isActive ? `ring-2 ${cfg.ring}` : ''}
              transition-all duration-300
            `}
          >
            {/* Timer bar */}
            {isActive && !player.hasFinished && (
              <div className="absolute bottom-0 left-0 right-0 h-1 bg-white/10">
                <div
                  className={`h-full ${cfg.timerBg} transition-all duration-1000 ease-linear`}
                  style={{ width: `${(turnTimer / 30) * 100}%` }}
                />
              </div>
            )}

            <div className="flex items-center gap-2 mb-1">
              <div className={`w-3 h-3 rounded-full ${cfg.dot} ${isActive ? 'animate-pulse' : ''} flex-shrink-0`} />
              <span className={`font-bold text-xs ${cfg.text} truncate`}>
                {player.name}{isMe ? ' (You)' : ''}
              </span>
            </div>

            {player.hasFinished ? (
              <div className="flex items-center gap-1">
                <span className="text-base">🏆</span>
                <span className="text-[10px] text-gray-400">#{player.finishOrder}</span>
              </div>
            ) : (
              <div className="flex gap-2 text-[10px] text-gray-400">
                <span>🏠{tokensHome}</span>
                <span>🎯{tokensInPlay}</span>
                <span>✅{tokensFinished}</span>
              </div>
            )}

            {isActive && !player.hasFinished && (
              <div className={`mt-1 text-[10px] ${cfg.text} font-semibold flex items-center gap-1`}>
                <span className="inline-block w-1.5 h-1.5 rounded-full bg-current animate-ping" />
                {turnTimer}s
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
