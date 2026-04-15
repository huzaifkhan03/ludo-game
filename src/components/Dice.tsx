'use client';

import { useState, useEffect } from 'react';

interface DiceProps {
  value: number;
  rolling: boolean;
  canRoll: boolean;
  onRoll: () => void;
  playerColor: string;
}

const dotPositions: Record<number, number[][]> = {
  1: [[1, 1]],
  2: [[0, 2], [2, 0]],
  3: [[0, 2], [1, 1], [2, 0]],
  4: [[0, 0], [0, 2], [2, 0], [2, 2]],
  5: [[0, 0], [0, 2], [1, 1], [2, 0], [2, 2]],
  6: [[0, 0], [0, 2], [1, 0], [1, 2], [2, 0], [2, 2]],
};

const colorMap: Record<string, { border: string; dot: string; glow: string; bg: string }> = {
  red: { border: '#DC2626', dot: '#DC2626', glow: 'rgba(220,38,38,0.4)', bg: '#FEF2F2' },
  green: { border: '#16A34A', dot: '#16A34A', glow: 'rgba(22,163,74,0.4)', bg: '#F0FDF4' },
  yellow: { border: '#CA8A04', dot: '#A16207', glow: 'rgba(234,179,8,0.4)', bg: '#FEFCE8' },
  blue: { border: '#2563EB', dot: '#2563EB', glow: 'rgba(37,99,235,0.4)', bg: '#EFF6FF' },
};

function DiceFace({ faceValue, dotColor }: { faceValue: number; dotColor: string }) {
  const dots = dotPositions[faceValue] || [];
  return (
    <div className="grid grid-cols-3 grid-rows-3 w-full h-full p-2.5">
      {[0, 1, 2].map((row) =>
        [0, 1, 2].map((col) => {
          const hasDot = dots.some(([r, c]) => r === row && c === col);
          return (
            <div key={`${row}-${col}`} className="flex items-center justify-center">
              {hasDot && (
                <div
                  className="w-4 h-4 rounded-full"
                  style={{
                    backgroundColor: dotColor,
                    boxShadow: `inset 0 -2px 3px rgba(0,0,0,0.25), 0 1px 2px rgba(0,0,0,0.15)`,
                  }}
                />
              )}
            </div>
          );
        })
      )}
    </div>
  );
}

// Generate a shuffled animation sequence that avoids the final value until reveal
function generateRollSequence(finalValue: number): number[] {
  const seq: number[] = [];
  const others = [1, 2, 3, 4, 5, 6].filter(n => n !== finalValue);
  // 14 frames of animation, shuffled, never showing final value
  for (let i = 0; i < 14; i++) {
    // Pick from others randomly, but avoid repeating the same number twice in a row
    let pick: number;
    do {
      pick = others[Math.floor(Math.random() * others.length)];
    } while (seq.length > 0 && pick === seq[seq.length - 1]);
    seq.push(pick);
  }
  return seq;
}

export default function Dice({ value, rolling, canRoll, onRoll, playerColor }: DiceProps) {
  const [displayValue, setDisplayValue] = useState(value || 1);
  const colors = colorMap[playerColor] || colorMap.red;

  useEffect(() => {
    if (rolling) {
      // Generate animation sequence that never shows the final value early
      const finalVal = value > 0 ? value : Math.ceil(Math.random() * 6);
      const sequence = generateRollSequence(finalVal);
      let frame = 0;
      // Start fast, slow down towards end
      const speeds = [40, 40, 40, 50, 50, 60, 60, 70, 80, 90, 100, 110, 130, 160];
      let timeout: NodeJS.Timeout;

      const tick = () => {
        if (frame < sequence.length) {
          setDisplayValue(sequence[frame]);
          timeout = setTimeout(tick, speeds[frame] || 100);
          frame++;
        }
      };
      tick();
      return () => clearTimeout(timeout);
    } else {
      if (value > 0) {
        setDisplayValue(value);
      }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rolling, value]);

  return (
    <div className="flex flex-col items-center gap-2">
      <button
        onClick={canRoll ? onRoll : undefined}
        disabled={!canRoll}
        className={`relative ${canRoll ? 'cursor-pointer hover:scale-105 active:scale-95' : 'cursor-not-allowed opacity-50'} transition-transform duration-150`}
      >
        <div
          className={`w-20 h-20 rounded-xl ${rolling ? 'dice-rolling' : ''}`}
          style={{
            backgroundColor: canRoll ? colors.bg : '#F3F4F6',
            border: `3px solid ${canRoll ? colors.border : '#D1D5DB'}`,
            boxShadow: canRoll
              ? `0 4px 12px ${colors.glow}, 0 2px 4px rgba(0,0,0,0.1), inset 0 1px 0 rgba(255,255,255,0.6)`
              : '0 2px 4px rgba(0,0,0,0.1), inset 0 1px 0 rgba(255,255,255,0.4)',
          }}
        >
          <DiceFace faceValue={displayValue} dotColor={canRoll ? colors.dot : '#9CA3AF'} />
        </div>

        {/* Value badge */}
        {value > 0 && !rolling && (
          <div
            className="absolute -top-2 -right-2 w-7 h-7 rounded-full flex items-center justify-center text-white text-xs font-black shadow-lg"
            style={{ backgroundColor: colors.border }}
          >
            {value}
          </div>
        )}
      </button>

      {canRoll && (
        <span className="text-xs text-gray-400 animate-pulse font-medium">🎲 Tap to roll!</span>
      )}
    </div>
  );
}
