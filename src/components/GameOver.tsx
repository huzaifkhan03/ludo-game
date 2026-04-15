'use client';

import { useEffect, useState, useRef } from 'react';

interface GameOverProps {
  winner: string;
  players: Array<{
    name: string;
    color: string;
    hasFinished: boolean;
    finishOrder: number;
  }>;
  onPlayAgain: () => void;
}

const colorText: Record<string, string> = {
  red: 'text-red-400',
  green: 'text-green-400',
  yellow: 'text-yellow-300',
  blue: 'text-blue-400',
};

const colorGlow: Record<string, string> = {
  red: '#EF4444',
  green: '#22C55E',
  yellow: '#EAB308',
  blue: '#3B82F6',
};

interface Particle {
  id: number;
  x: number;
  y: number;
  color: string;
  size: number;
  speedX: number;
  speedY: number;
  rotation: number;
  type: 'confetti' | 'spark';
}

function ConfettiCanvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const particlesRef = useRef<Particle[]>([]);
  const frameRef = useRef<number>(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;

    const colors = ['#EF4444', '#22C55E', '#EAB308', '#3B82F6', '#A855F7', '#EC4899', '#F97316', '#14B8A6'];

    // Create initial burst
    for (let i = 0; i < 150; i++) {
      particlesRef.current.push({
        id: i,
        x: canvas.width / 2 + (Math.random() - 0.5) * 200,
        y: canvas.height / 2 + (Math.random() - 0.5) * 100,
        color: colors[Math.floor(Math.random() * colors.length)],
        size: Math.random() * 8 + 3,
        speedX: (Math.random() - 0.5) * 16,
        speedY: Math.random() * -14 - 4,
        rotation: Math.random() * 360,
        type: Math.random() > 0.3 ? 'confetti' : 'spark',
      });
    }

    // Side bursts
    setTimeout(() => {
      for (let i = 0; i < 60; i++) {
        particlesRef.current.push({
          id: 200 + i,
          x: Math.random() > 0.5 ? 0 : canvas.width,
          y: canvas.height * 0.7,
          color: colors[Math.floor(Math.random() * colors.length)],
          size: Math.random() * 6 + 3,
          speedX: (Math.random() - 0.5) * 12,
          speedY: Math.random() * -18 - 5,
          rotation: Math.random() * 360,
          type: 'confetti',
        });
      }
    }, 300);

    const animate = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      particlesRef.current = particlesRef.current.filter((p) => {
        p.x += p.speedX;
        p.y += p.speedY;
        p.speedY += 0.25; // gravity
        p.speedX *= 0.99;
        p.rotation += p.speedX * 2;
        p.size *= 0.997;

        if (p.y > canvas.height + 20 || p.size < 0.5) return false;

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate((p.rotation * Math.PI) / 180);
        ctx.globalAlpha = Math.min(1, p.size / 2);

        if (p.type === 'confetti') {
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
        } else {
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(0, 0, p.size / 2, 0, Math.PI * 2);
          ctx.fill();
          // glow
          ctx.shadowColor = p.color;
          ctx.shadowBlur = 8;
          ctx.beginPath();
          ctx.arc(0, 0, p.size / 3, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.restore();
        return true;
      });

      if (particlesRef.current.length > 0) {
        frameRef.current = requestAnimationFrame(animate);
      }
    };

    frameRef.current = requestAnimationFrame(animate);

    return () => {
      if (frameRef.current) cancelAnimationFrame(frameRef.current);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="fixed inset-0 pointer-events-none z-[60]"
    />
  );
}

export default function GameOver({ winner, players, onPlayAgain }: GameOverProps) {
  const [show, setShow] = useState(false);
  const winnerPlayer = players.find((p) => p.name === winner);
  const winnerColor = winnerPlayer?.color || 'yellow';
  const glow = colorGlow[winnerColor] || '#EAB308';

  useEffect(() => {
    const t = setTimeout(() => setShow(true), 100);
    return () => clearTimeout(t);
  }, []);

  const sortedPlayers = [...players].sort((a, b) => {
    if (a.hasFinished && b.hasFinished) return a.finishOrder - b.finishOrder;
    if (a.hasFinished) return -1;
    if (b.hasFinished) return 1;
    return 0;
  });

  return (
    <>
      <ConfettiCanvas />
      <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-md flex items-center justify-center p-4">
        <div
          className={`relative bg-gradient-to-b from-slate-800 to-slate-900 border-2 rounded-3xl p-8 max-w-md w-full text-center shadow-2xl transition-all duration-700 ${
            show ? 'scale-100 opacity-100' : 'scale-50 opacity-0'
          }`}
          style={{ borderColor: glow, boxShadow: `0 0 60px ${glow}40, 0 0 120px ${glow}20` }}
        >
          {/* Crown */}
          <div className="relative -mt-20 mb-2 flex justify-center">
            <div className="crown-bounce text-7xl" style={{ filter: `drop-shadow(0 4px 20px ${glow})` }}>
              👑
            </div>
          </div>

          {/* Winner announcement */}
          <div className="mb-2">
            <p className="text-sm text-gray-400 uppercase tracking-widest mb-1 font-semibold">Victory!</p>
            <h2
              className="text-4xl font-black mb-1 winner-glow-text"
              style={{ color: glow }}
            >
              {winner}
            </h2>
            <p className="text-gray-300 text-lg">wins the game!</p>
          </div>

          {/* Trophy */}
          <div className="my-4 flex justify-center gap-1">
            <span className="text-4xl trophy-shine">🏆</span>
          </div>

          {/* Scoreboard */}
          <div className="space-y-2 mb-6">
            {sortedPlayers.map((player, idx) => (
              <div
                key={idx}
                className={`flex items-center gap-3 p-3 rounded-xl border transition-all ${
                  idx === 0
                    ? 'bg-yellow-500/10 border-yellow-500/30'
                    : 'bg-white/5 border-white/10'
                }`}
              >
                <span className="text-2xl w-8 text-center">
                  {idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : '4️⃣'}
                </span>
                <span className={`font-bold text-base ${colorText[player.color] || 'text-white'}`}>
                  {player.name}
                </span>
                {player.name === winner && (
                  <span className="ml-auto text-xs bg-yellow-500/20 text-yellow-300 px-2 py-0.5 rounded-full font-semibold">
                    👑 Champion
                  </span>
                )}
                {player.hasFinished && player.name !== winner && (
                  <span className="ml-auto text-xs text-gray-400">#{player.finishOrder}</span>
                )}
              </div>
            ))}
          </div>

          {/* Fireworks emoji decorations */}
          <div className="absolute top-4 left-4 text-2xl firework-pop" style={{ animationDelay: '0.2s' }}>🎆</div>
          <div className="absolute top-4 right-4 text-2xl firework-pop" style={{ animationDelay: '0.5s' }}>🎇</div>
          <div className="absolute bottom-16 left-6 text-xl firework-pop" style={{ animationDelay: '0.8s' }}>✨</div>
          <div className="absolute bottom-16 right-6 text-xl firework-pop" style={{ animationDelay: '1.1s' }}>🎉</div>

          <button
            onClick={onPlayAgain}
            className="w-full py-3.5 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 rounded-xl font-bold text-lg transition-all hover:scale-[1.03] active:scale-95 shadow-lg shadow-purple-900/30"
          >
            🎮 Play Again
          </button>
        </div>
      </div>
    </>
  );
}
