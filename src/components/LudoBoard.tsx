'use client';

import { useMemo, useCallback, useRef, useState, useEffect } from 'react';
import {
  PlayerColor,
  Token,
  Player,
  getMainPathCoords,
  getFinalPathCoords,
  SAFE_POSITIONS,
  START_POSITIONS,
  canTokenMove,
} from '@/lib/gameEngine';

interface LudoBoardProps {
  players: Player[];
  currentPlayerIndex: number;
  myPlayerId: string;
  diceValue: number;
  diceRolled: boolean;
  onTokenClick: (tokenId: number) => void;
  gameStarted: boolean;
}

const CELL = 40;
const SIZE = 15 * CELL;

const FILLS: Record<PlayerColor, string> = {
  red: '#E53935',
  green: '#43A047',
  yellow: '#FBC02D',
  blue: '#1E88E5',
};

const FILLS_DARK: Record<PlayerColor, string> = {
  red: '#B71C1C',
  green: '#1B5E20',
  yellow: '#F57F17',
  blue: '#0D47A1',
};

const FILLS_LIGHT: Record<PlayerColor, string> = {
  red: '#FFCDD2',
  green: '#C8E6C9',
  yellow: '#FFF9C4',
  blue: '#BBDEFB',
};

const FILLS_MID: Record<PlayerColor, string> = {
  red: '#EF5350',
  green: '#66BB6A',
  yellow: '#FFEE58',
  blue: '#42A5F5',
};

const START_ARROWS: Record<number, string> = { 0: '→', 13: '↓', 26: '←', 39: '↑' };

// Pixel-centered home positions for each color's 4 tokens
// Each quadrant spans 6 cells (240px). Center them properly within the quadrant.
const QUAD_CENTERS: Record<PlayerColor, { cx: number; cy: number }> = {
  red:    { cx: 3 * CELL, cy: 3 * CELL },       // 120, 120
  green:  { cx: 12 * CELL, cy: 3 * CELL },      // 480, 120
  yellow: { cx: 12 * CELL, cy: 12 * CELL },     // 480, 480
  blue:   { cx: 3 * CELL, cy: 12 * CELL },      // 120, 480
};

const HOME_SPOT_OFFSET = 38; // px from center for each token in 2x2 grid

function getHomePixel(color: PlayerColor, tokenId: number): { x: number; y: number } {
  const { cx, cy } = QUAD_CENTERS[color];
  const offsets = [
    { x: -HOME_SPOT_OFFSET, y: -HOME_SPOT_OFFSET },
    { x: HOME_SPOT_OFFSET, y: -HOME_SPOT_OFFSET },
    { x: -HOME_SPOT_OFFSET, y: HOME_SPOT_OFFSET },
    { x: HOME_SPOT_OFFSET, y: HOME_SPOT_OFFSET },
  ];
  return { x: cx + offsets[tokenId].x, y: cy + offsets[tokenId].y };
}

// 5-pointed star SVG path
function starPath(cx: number, cy: number, r: number): string {
  const inner = r * 0.45;
  let d = '';
  for (let i = 0; i < 5; i++) {
    const oa = -Math.PI / 2 + (i * 2 * Math.PI) / 5;
    const ia = oa + Math.PI / 5;
    d += `${i === 0 ? 'M' : 'L'}${cx + r * Math.cos(oa)},${cy + r * Math.sin(oa)}`;
    d += `L${cx + inner * Math.cos(ia)},${cy + inner * Math.sin(ia)}`;
  }
  return d + 'Z';
}

// Calculate step-by-step animation path between positions
function calcAnimSteps(
  prev: { position: number; isHome: boolean; finalPos: number },
  token: Token,
  color: PlayerColor,
  mainPath: { row: number; col: number }[]
): { x: number; y: number }[] {
  const toXY = (c: { row: number; col: number }) => ({
    x: c.col * CELL + CELL / 2,
    y: c.row * CELL + CELL / 2,
  });
  const steps: { x: number; y: number }[] = [];

  // Home → Board
  if (prev.isHome && !token.isHome) {
    if (token.finalPathPosition >= 0) {
      const fc = getFinalPathCoords(color);
      if (token.finalPathPosition < fc.length) steps.push(toXY(fc[token.finalPathPosition]));
    } else if (token.position >= 0 && token.position < mainPath.length) {
      steps.push(toXY(mainPath[token.position]));
    }
    return steps;
  }

  // Board → Home (captured)
  if (!prev.isHome && token.isHome) {
    steps.push(getHomePixel(color, token.id));
    return steps;
  }

  // Main → Main
  if (!prev.isHome && prev.finalPos < 0 && !token.isHome && token.finalPathPosition < 0) {
    let pos = prev.position;
    let safety = 0;
    while (pos !== token.position && safety < 60) {
      pos = (pos + 1) % 52;
      steps.push(toXY(mainPath[pos]));
      safety++;
    }
    return steps;
  }

  // Main → Final path
  if (!prev.isHome && prev.finalPos < 0 && token.finalPathPosition >= 0) {
    const entryPos = (START_POSITIONS[color] + 51) % 52;
    let pos = prev.position;
    let safety = 0;
    while (pos !== entryPos && safety < 60) {
      pos = (pos + 1) % 52;
      steps.push(toXY(mainPath[pos]));
      safety++;
    }
    const fc = getFinalPathCoords(color);
    for (let i = 0; i <= token.finalPathPosition && i < fc.length; i++) {
      steps.push(toXY(fc[i]));
    }
    return steps;
  }

  // Final → Final
  if (prev.finalPos >= 0 && token.finalPathPosition > prev.finalPos) {
    const fc = getFinalPathCoords(color);
    for (let i = prev.finalPos + 1; i <= token.finalPathPosition && i < fc.length; i++) {
      steps.push(toXY(fc[i]));
    }
    return steps;
  }

  // Fallback
  if (token.isHome) {
    steps.push(getHomePixel(color, token.id));
  } else if (token.finalPathPosition >= 0) {
    const fc = getFinalPathCoords(color);
    if (token.finalPathPosition < fc.length) steps.push(toXY(fc[token.finalPathPosition]));
  } else if (token.position >= 0 && token.position < mainPath.length) {
    steps.push(toXY(mainPath[token.position]));
  }

  return steps;
}

export default function LudoBoard({
  players,
  currentPlayerIndex,
  myPlayerId,
  diceValue,
  diceRolled,
  onTokenClick,
  gameStarted,
}: LudoBoardProps) {
  const mainPath = useMemo(() => getMainPathCoords(), []);

  // ── Animation state ──
  const [animCoords, setAnimCoords] = useState<Record<string, { x: number; y: number }>>({});
  const animQueueRef = useRef<Record<string, { x: number; y: number }[]>>({});
  const prevStatesRef = useRef<Record<string, { position: number; isHome: boolean; finalPos: number }>>({});
  const animTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const initRef = useRef(false);

  const isMyTurn = gameStarted && players[currentPlayerIndex]?.id === myPlayerId;
  const myPlayer = players.find((p) => p.id === myPlayerId);

  const canMoveToken = useCallback(
    (token: Token) => {
      if (!isMyTurn || !diceRolled || !myPlayer) return false;
      return canTokenMove(token, diceValue, myPlayer);
    },
    [isMyTurn, diceRolled, diceValue, myPlayer]
  );

  const getCoord = useCallback(
    (token: Token, color: PlayerColor) => {
      if (token.isHome) {
        return getHomePixel(color, token.id);
      }
      if (token.finalPathPosition >= 0) {
        const c = getFinalPathCoords(color)[token.finalPathPosition];
        return { x: c.col * CELL + CELL / 2, y: c.row * CELL + CELL / 2 };
      }
      const c = mainPath[token.position];
      return { x: c.col * CELL + CELL / 2, y: c.row * CELL + CELL / 2 };
    },
    [mainPath]
  );

  // Process one step from each token's animation queue
  const processQueue = useCallback(() => {
    const updates: Record<string, { x: number; y: number }> = {};
    let hasMore = false;
    for (const [key, queue] of Object.entries(animQueueRef.current)) {
      if (queue.length > 0) {
        updates[key] = queue.shift()!;
        if (queue.length > 0) hasMore = true;
        else delete animQueueRef.current[key];
      }
    }
    if (Object.keys(updates).length > 0) {
      setAnimCoords((prev) => ({ ...prev, ...updates }));
    }
    if (hasMore) {
      animTimerRef.current = setTimeout(processQueue, 120);
    } else {
      animTimerRef.current = null;
    }
  }, []);

  // Detect position changes and build animation queues
  useEffect(() => {
    const coords: Record<string, { x: number; y: number }> = {};
    let needsAnim = false;

    players.forEach((player) => {
      player.tokens.forEach((token) => {
        if (token.isFinished) return;
        const key = `${player.color}-${token.id}`;
        const prev = prevStatesRef.current[key];
        const color = player.color as PlayerColor;

        if (!initRef.current || !prev) {
          coords[key] = getCoord(token, color);
        } else {
          const changed =
            prev.isHome !== token.isHome ||
            prev.position !== token.position ||
            prev.finalPos !== token.finalPathPosition;
          if (changed) {
            const steps = calcAnimSteps(prev, token, color, mainPath);
            if (steps.length > 0) {
              animQueueRef.current[key] = [...(animQueueRef.current[key] || []), ...steps];
              needsAnim = true;
            }
          }
        }

        prevStatesRef.current[key] = {
          position: token.position,
          isHome: token.isHome,
          finalPos: token.finalPathPosition,
        };
      });
    });

    if (Object.keys(coords).length > 0) {
      setAnimCoords((prev) => ({ ...prev, ...coords }));
    }
    initRef.current = true;

    if (needsAnim && !animTimerRef.current) {
      animTimerRef.current = setTimeout(processQueue, 60);
    }
  }, [players, mainPath, getCoord, processQueue]);

  useEffect(() => {
    return () => {
      if (animTimerRef.current) clearTimeout(animTimerRef.current);
    };
  }, []);

  // ── SVG Definitions ──
  const renderDefs = () => (
    <defs>
      <filter id="tokenShadow" x="-30%" y="-30%" width="160%" height="160%">
        <feDropShadow dx="0" dy="2" stdDeviation="2" floodColor="#000" floodOpacity="0.35" />
      </filter>
      <filter id="boardShadow" x="-2%" y="-2%" width="104%" height="104%">
        <feDropShadow dx="0" dy="3" stdDeviation="5" floodColor="#000" floodOpacity="0.25" />
      </filter>
      <filter id="homeBoxShadow" x="-5%" y="-5%" width="110%" height="110%">
        <feDropShadow dx="0" dy="1" stdDeviation="3" floodColor="#000" floodOpacity="0.15" />
      </filter>
      {(['red', 'green', 'yellow', 'blue'] as PlayerColor[]).map((c) => (
        <g key={`grad-${c}`}>
          <linearGradient id={`bodyGrad-${c}`} x1="0" y1="0" x2="0.6" y2="1">
            <stop offset="0%" stopColor={FILLS_MID[c]} />
            <stop offset="60%" stopColor={FILLS[c]} />
            <stop offset="100%" stopColor={FILLS_DARK[c]} />
          </linearGradient>
          <radialGradient id={`headGrad-${c}`} cx="0.4" cy="0.35" r="0.6">
            <stop offset="0%" stopColor="white" stopOpacity="0.7" />
            <stop offset="50%" stopColor={FILLS_MID[c]} />
            <stop offset="100%" stopColor={FILLS_DARK[c]} />
          </radialGradient>
        </g>
      ))}
    </defs>
  );

  // ── Board Background ──
  const renderBoardBase = () => (
    <g>
      <rect x={0} y={0} width={SIZE} height={SIZE} fill="#F5F0E1" rx={12} filter="url(#boardShadow)" />
      <rect x={3} y={3} width={SIZE - 6} height={SIZE - 6} fill="none" stroke="#5D4037" strokeWidth={3} rx={10} />
    </g>
  );

  // ── Colored Quadrants ──
  const renderQuadrants = () => {
    const quads: { color: PlayerColor; gx: number; gy: number }[] = [
      { color: 'red', gx: 0, gy: 0 },
      { color: 'green', gx: 9, gy: 0 },
      { color: 'yellow', gx: 9, gy: 9 },
      { color: 'blue', gx: 0, gy: 9 },
    ];
    return quads.map(({ color, gx, gy }) => {
      const px = gx * CELL + 5;
      const py = gy * CELL + 5;
      const w = 6 * CELL - 10;
      const { cx, cy } = QUAD_CENTERS[color];
      const boxSize = HOME_SPOT_OFFSET * 2 + 36;
      const bx = cx - boxSize / 2;
      const by = cy - boxSize / 2;
      return (
        <g key={`q-${color}`}>
          <rect x={px} y={py} width={w} height={w} fill={FILLS[color]} rx={10} />
          <rect
            x={px + 4}
            y={py + 4}
            width={w - 8}
            height={w - 8}
            fill="none"
            stroke="rgba(255,255,255,0.25)"
            strokeWidth={1.5}
            rx={7}
          />
          <rect
            x={bx}
            y={by}
            width={boxSize}
            height={boxSize}
            fill="white"
            rx={10}
            filter="url(#homeBoxShadow)"
            stroke={FILLS_DARK[color]}
            strokeWidth={2}
          />
          {[0, 1, 2, 3].map((idx) => {
            const hp = getHomePixel(color, idx);
            return (
              <circle
                key={`sp-${color}-${idx}`}
                cx={hp.x}
                cy={hp.y}
                r={15}
                fill={FILLS_LIGHT[color]}
                stroke={FILLS[color]}
                strokeWidth={2.5}
              />
            );
          })}
        </g>
      );
    });
  };

  // ── Main Path ──
  const renderMainPath = () =>
    mainPath.map((coord, idx) => {
      const isSafe = SAFE_POSITIONS.includes(idx);
      const isStart = Object.values(START_POSITIONS).includes(idx);
      const startColor = isStart
        ? (Object.entries(START_POSITIONS).find(([, p]) => p === idx)?.[0] as PlayerColor)
        : null;
      const cx = coord.col * CELL;
      const cy = coord.row * CELL;
      let fill = '#FFFFFF';
      let stroke = '#C0C0C0';
      let sw = 0.6;
      if (startColor) {
        fill = FILLS[startColor];
        stroke = FILLS_DARK[startColor];
        sw = 1.5;
      }
      return (
        <g key={`p-${idx}`}>
          <rect
            x={cx + 0.5}
            y={cy + 0.5}
            width={CELL - 1}
            height={CELL - 1}
            fill={fill}
            stroke={stroke}
            strokeWidth={sw}
            rx={2}
          />
          {isSafe && !isStart && (
            <path
              d={starPath(cx + CELL / 2, cy + CELL / 2, 10)}
              fill="#FFB300"
              stroke="#FF8F00"
              strokeWidth={0.8}
            />
          )}
          {isStart && startColor && (
            <text
              x={cx + CELL / 2}
              y={cy + CELL / 2 + 1}
              textAnchor="middle"
              dominantBaseline="central"
              fill="white"
              fontSize={18}
              fontWeight="bold"
              style={{ filter: 'drop-shadow(0 1px 1px rgba(0,0,0,0.3))' }}
            >
              {START_ARROWS[idx]}
            </text>
          )}
        </g>
      );
    });

  // ── Final Paths ──
  const renderFinalPaths = () =>
    (['red', 'green', 'yellow', 'blue'] as PlayerColor[]).flatMap((color) => {
      const coords = getFinalPathCoords(color);
      return coords.map((coord, idx) => {
        const cx = coord.col * CELL;
        const cy = coord.row * CELL;
        const isLast = idx === coords.length - 1;
        return (
          <g key={`f-${color}-${idx}`}>
            <rect
              x={cx + 0.5}
              y={cy + 0.5}
              width={CELL - 1}
              height={CELL - 1}
              fill={isLast ? FILLS[color] : FILLS_LIGHT[color]}
              stroke={FILLS[color]}
              strokeWidth={1}
              rx={2}
            />
            <text
              x={cx + CELL / 2}
              y={cy + CELL / 2 + 1}
              textAnchor="middle"
              dominantBaseline="central"
              fill={isLast ? 'white' : FILLS_DARK[color]}
              fontSize={isLast ? 13 : 10}
              fontWeight="bold"
            >
              {isLast ? '★' : idx + 1}
            </text>
          </g>
        );
      });
    });

  // ── Center HOME ──
  const renderCenter = () => {
    const cx = 7.5 * CELL;
    const cy = 7.5 * CELL;
    const L = 6 * CELL;
    const R = 9 * CELL;
    const tris: { color: PlayerColor; pts: string }[] = [
      { color: 'red', pts: `${L},${L} ${L},${R} ${cx},${cy}` },
      { color: 'green', pts: `${L},${L} ${R},${L} ${cx},${cy}` },
      { color: 'yellow', pts: `${R},${L} ${R},${R} ${cx},${cy}` },
      { color: 'blue', pts: `${L},${R} ${R},${R} ${cx},${cy}` },
    ];
    return (
      <g>
        {tris.map(({ color, pts }) => (
          <polygon key={`ct-${color}`} points={pts} fill={FILLS[color]} stroke="white" strokeWidth={2} />
        ))}
        <circle cx={cx} cy={cy} r={18} fill="white" stroke="#5D4037" strokeWidth={2} />
        <text
          x={cx}
          y={cy - 1}
          textAnchor="middle"
          dominantBaseline="central"
          fill="#5D4037"
          fontSize={7}
          fontWeight="bold"
          letterSpacing={1}
        >
          HOME
        </text>
        <text
          x={cx}
          y={cy + 8}
          textAnchor="middle"
          dominantBaseline="central"
          fill="#8D6E63"
          fontSize={6}
        >
          •••
        </text>
      </g>
    );
  };

  // ── Tokens ──
  const renderTokens = () => {
    const elements: JSX.Element[] = [];
    const posCounts: Record<string, number> = {};
    const posIdx: Record<string, number> = {};

    players.forEach((player) => {
      player.tokens.forEach((token) => {
        if (token.isFinished) return;
        const key = token.isHome
          ? `home-${player.color}-${token.id}`
          : token.finalPathPosition >= 0
            ? `final-${player.color}-${token.finalPathPosition}`
            : `main-${token.position}`;
        posCounts[key] = (posCounts[key] || 0) + 1;
      });
    });

    players.forEach((player) => {
      player.tokens.forEach((token) => {
        if (token.isFinished) return;
        const tKey = `${player.color}-${token.id}`;
        const color = player.color as PlayerColor;

        let targetX: number, targetY: number;
        let posKey = '';

        if (token.isHome) {
          const hp = getHomePixel(color, token.id);
          targetX = hp.x;
          targetY = hp.y;
          posKey = `home-${player.color}-${token.id}`;
        } else if (token.finalPathPosition >= 0) {
          const coord = getFinalPathCoords(color)[token.finalPathPosition];
          if (!coord) return;
          targetX = coord.col * CELL + CELL / 2;
          targetY = coord.row * CELL + CELL / 2;
          posKey = `final-${player.color}-${token.finalPathPosition}`;
        } else {
          const coord = mainPath[token.position];
          if (!coord) return;
          targetX = coord.col * CELL + CELL / 2;
          targetY = coord.row * CELL + CELL / 2;
          posKey = `main-${token.position}`;
        }

        const count = posCounts[posKey] || 1;
        const idx = posIdx[posKey] || 0;
        posIdx[posKey] = idx + 1;

        // Use animated position, falling back to target
        let tx = animCoords[tKey]?.x ?? targetX;
        let ty = animCoords[tKey]?.y ?? targetY;

        // Offset stacked tokens
        if (count > 1 && !token.isHome) {
          const offsets = [
            [-7, -7],
            [7, -7],
            [-7, 7],
            [7, 7],
          ];
          tx += offsets[idx % 4][0];
          ty += offsets[idx % 4][1];
        }

        const isClickable = canMoveToken(token);
        const s = count > 1 && !token.isHome ? 18 : 26;

        elements.push(
          <g
            key={`tk-${player.color}-${token.id}`}
            style={{
              transform: `translate(${tx}px, ${ty}px)`,
              transition: 'transform 120ms linear',
              cursor: isClickable ? 'pointer' : 'default',
            }}
            onClick={isClickable ? () => onTokenClick(token.id) : undefined}
            filter="url(#tokenShadow)"
          >
            {/* Clickable pulse */}
            {isClickable && (
              <>
                <circle cx={0} cy={0} r={s * 0.7} fill="none" stroke="white" strokeWidth={2} opacity={0.6}>
                  <animate
                    attributeName="r"
                    values={`${s * 0.6};${s * 0.85};${s * 0.6}`}
                    dur="1s"
                    repeatCount="indefinite"
                  />
                  <animate
                    attributeName="opacity"
                    values="0.6;0.15;0.6"
                    dur="1s"
                    repeatCount="indefinite"
                  />
                </circle>
                <circle cx={0} cy={0} r={s * 0.5} fill={FILLS_LIGHT[color]} opacity={0.15}>
                  <animate
                    attributeName="opacity"
                    values="0.1;0.25;0.1"
                    dur="1s"
                    repeatCount="indefinite"
                  />
                </circle>
              </>
            )}

            {/* Shadow under token */}
            <ellipse cx={1} cy={s * 0.42} rx={s * 0.4} ry={s * 0.1} fill="rgba(0,0,0,0.2)" />

            {/* Base ring */}
            <ellipse cx={0} cy={s * 0.28} rx={s * 0.42} ry={s * 0.15} fill={FILLS_DARK[color]} />
            <ellipse cx={0} cy={s * 0.25} rx={s * 0.4} ry={s * 0.13} fill={FILLS[color]} />

            {/* Body cone */}
            <path
              d={`M ${-s * 0.37} ${s * 0.22}
                  Q ${-s * 0.33} ${-s * 0.02} ${-s * 0.18} ${-s * 0.2}
                  Q ${-s * 0.08} ${-s * 0.34} 0 ${-s * 0.38}
                  Q ${s * 0.08} ${-s * 0.34} ${s * 0.18} ${-s * 0.2}
                  Q ${s * 0.33} ${-s * 0.02} ${s * 0.37} ${s * 0.22}
                  Z`}
              fill={`url(#bodyGrad-${color})`}
              stroke={FILLS_DARK[color]}
              strokeWidth={0.6}
            />

            {/* Body shine streak */}
            <path
              d={`M ${-s * 0.08} ${s * 0.08}
                  Q ${-s * 0.06} ${-s * 0.06} ${-s * 0.02} ${-s * 0.18}
                  Q 0 ${-s * 0.26} ${s * 0.02} ${-s * 0.18}
                  Q ${s * 0.04} ${-s * 0.06} ${s * 0.06} ${s * 0.08}`}
              fill="none"
              stroke="rgba(255,255,255,0.35)"
              strokeWidth={1.5}
              strokeLinecap="round"
            />

            {/* Head sphere with gradient */}
            <circle
              cx={0}
              cy={-s * 0.28}
              r={s * 0.2}
              fill={`url(#headGrad-${color})`}
              stroke={FILLS_DARK[color]}
              strokeWidth={0.5}
            />

            {/* Head shine highlight */}
            <ellipse
              cx={-s * 0.06}
              cy={-s * 0.33}
              rx={s * 0.07}
              ry={s * 0.05}
              fill="white"
              opacity={0.55}
            />

            {/* Token number */}
            <text
              x={0}
              y={s * 0.04}
              textAnchor="middle"
              dominantBaseline="central"
              fill="white"
              fontSize={s * 0.28}
              fontWeight="bold"
              style={{ pointerEvents: 'none', textShadow: '0 1px 1px rgba(0,0,0,0.5)' }}
            >
              {token.id + 1}
            </text>

            {/* Clickable dashed ring */}
            {isClickable && (
              <circle
                cx={0}
                cy={0}
                r={s * 0.55}
                fill="none"
                stroke="white"
                strokeWidth={1.5}
                opacity={0.5}
                strokeDasharray="4,3"
              >
                <animate
                  attributeName="strokeDashoffset"
                  from="0"
                  to="14"
                  dur="1s"
                  repeatCount="indefinite"
                />
              </circle>
            )}
          </g>
        );
      });
    });

    return elements;
  };

  return (
    <div className="flex items-center justify-center w-full">
      <div className="w-full max-w-[600px] aspect-square">
        <svg
          viewBox={`0 0 ${SIZE} ${SIZE}`}
          className="w-full h-full select-none"
          style={{ maxHeight: '80vh' }}
        >
          {renderDefs()}
          {renderBoardBase()}
          {renderQuadrants()}
          {renderMainPath()}
          {renderFinalPaths()}
          {renderCenter()}
          {renderTokens()}
        </svg>
      </div>
    </div>
  );
}
