import React, { useState, useEffect, useRef } from "react";
import { EnhancedGame, OperatorClass, TerrainType, GameStateUpdate } from "../game/EnhancedGame";
import { useAuth } from "@/_core/hooks/useAuth";

const SCANLINE_STYLE: React.CSSProperties = {
  backgroundImage: "repeating-linear-gradient(0deg, transparent, transparent 2px, rgba(0,0,0,0.08) 2px, rgba(0,0,0,0.08) 4px)",
  backgroundSize: "100% 4px",
};

type LeaderboardEntry = {
  playerName: string;
  highestScore: number;
};

const HIGH_SCORE_STORAGE_KEY = "battlezone:leaderboard:v2";
const LEVEL_PROGRESS_STORAGE_KEY = "battlezone:level-progress:v1";
const LEVEL_BEST_SCORE_STORAGE_KEY = "battlezone:level-best-scores:v1";
const MAX_STAGE = 5;

type LevelProgress = {
  unlockedLevel: number;
};

type LevelBestScores = Record<number, number>;

type StageConfig = {
  level: number;
  name: string;
  subtitle: string;
  enemyIntel: string;
  threat: string;
  avatar: string;
  enemyBriefs: Array<{
    name: string;
    title: string;
    ability: string;
    danger: string;
    avatar: string;
  }>;
};

function svgDataUri(svg: string) {
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

function makeStageBanner(level: number, headline: string, accent: string, glyph: string) {
  return svgDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 420">
      <defs>
        <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#081018"/>
          <stop offset="55%" stop-color="#141018"/>
          <stop offset="100%" stop-color="#021820"/>
        </linearGradient>
        <linearGradient id="accent" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="${accent}" stop-opacity="0.95"/>
          <stop offset="100%" stop-color="#ffe07a" stop-opacity="0.2"/>
        </linearGradient>
      </defs>
      <rect width="800" height="420" fill="url(#bg)"/>
      <path d="M0 318 C120 270, 220 344, 338 292 S570 230, 800 286 L800 420 L0 420 Z" fill="#0d1a14"/>
      <path d="M0 286 C110 250, 220 310, 340 266 S560 192, 800 246" fill="none" stroke="url(#accent)" stroke-width="6" stroke-linecap="round" opacity="0.9"/>
      <g opacity="0.82">
        <rect x="70" y="120" width="140" height="10" fill="#7c4a24" transform="rotate(-10 70 120)"/>
        <rect x="106" y="94" width="18" height="98" fill="#3a2718" transform="rotate(-10 106 94)"/>
        <rect x="146" y="112" width="18" height="106" fill="#3a2718" transform="rotate(-10 146 112)"/>
        <circle cx="632" cy="98" r="44" fill="#d6b56a" opacity="0.12"/>
        <circle cx="632" cy="98" r="72" fill="#ffdd8833" opacity="0.22"/>
      </g>
      <text x="48" y="98" fill="#ffffff" font-size="46" font-family="Arial Black, Arial, sans-serif" letter-spacing="6">LEVEL ${level}</text>
      <text x="48" y="148" fill="#ffe08a" font-size="28" font-family="Arial, sans-serif" letter-spacing="3">${headline}</text>
      <text x="48" y="194" fill="#a8f6ff" font-size="18" font-family="Courier New, monospace" letter-spacing="4">WAR THEATRE SIGNAL</text>
      <text x="654" y="336" text-anchor="middle" fill="${accent}" font-size="112" font-family="Georgia, serif" font-weight="700" opacity="0.95">${glyph}</text>
      <rect x="46" y="242" width="268" height="6" fill="${accent}" opacity="0.8"/>
      <text x="48" y="286" fill="#dffcff" font-size="17" font-family="Courier New, monospace" letter-spacing="2">SELECT TO OPEN BRIEFING</text>
    </svg>
  `);
}

function makeWarMissionAvatar(level: number, title: string, accent: string, glyph: string) {
  return svgDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 700 860">
      <defs>
        <linearGradient id="bg" x1="0" y1="0" x2="0.9" y2="1">
          <stop offset="0%" stop-color="#071019"/>
          <stop offset="60%" stop-color="#111018"/>
          <stop offset="100%" stop-color="#030507"/>
        </linearGradient>
        <radialGradient id="glow" cx="50%" cy="32%" r="65%">
          <stop offset="0%" stop-color="${accent}" stop-opacity="0.35"/>
          <stop offset="100%" stop-color="#000000" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <rect width="700" height="860" fill="url(#bg)"/>
      <rect width="700" height="860" fill="url(#glow)"/>
      <path d="M0 640 L132 560 L214 596 L312 506 L402 548 L506 462 L700 518 L700 860 L0 860 Z" fill="#08130f"/>
      <path d="M28 534 L176 458 L246 498 L336 434 L426 478 L540 398 L678 450" fill="none" stroke="${accent}" stroke-width="5" stroke-linecap="round" opacity="0.72"/>
      <path d="M54 226 L636 226" stroke="rgba(255,255,255,0.1)" stroke-width="2" stroke-dasharray="16 18"/>
      <path d="M88 260 L620 260" stroke="rgba(255,255,255,0.08)" stroke-width="2" stroke-dasharray="8 16"/>
      <circle cx="352" cy="308" r="112" fill="#0b0f12" stroke="${accent}" stroke-width="5"/>
      <path d="M272 338 C292 246, 412 246, 432 338 L412 470 L292 470 Z" fill="#151a1f" stroke="#c8c8c8" stroke-opacity="0.08"/>
      <path d="M310 286 L350 328 L310 372" fill="none" stroke="${accent}" stroke-width="14" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M390 286 L350 328 L390 372" fill="none" stroke="${accent}" stroke-width="14" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="325" cy="338" r="11" fill="#ff5c5c"/>
      <circle cx="375" cy="338" r="11" fill="#ff5c5c"/>
      <path d="M312 428 Q350 456 388 428" fill="none" stroke="#ffd16b" stroke-width="6" stroke-linecap="round"/>
      <path d="M208 568 L500 568" stroke="rgba(255,255,255,0.14)" stroke-width="3"/>
      <text x="350" y="108" text-anchor="middle" fill="#ffffff" font-size="44" font-family="Arial Black, Arial, sans-serif" letter-spacing="6">LEVEL ${level}</text>
      <text x="350" y="162" text-anchor="middle" fill="#ffe08a" font-size="28" font-family="Arial, sans-serif" letter-spacing="4">${title}</text>
      <text x="350" y="738" text-anchor="middle" fill="${accent}" font-size="120" font-family="Georgia, serif" opacity="0.95">${glyph}</text>
      <text x="350" y="804" text-anchor="middle" fill="#d9efff" font-size="20" font-family="Courier New, monospace" letter-spacing="4">WAR BRIEFING FILE</text>
    </svg>
  `);
}

function makeEnemyAvatar(label: string, accent: string, glyph: string) {
  return svgDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 360">
      <defs>
        <radialGradient id="bg" cx="50%" cy="35%" r="75%">
          <stop offset="0%" stop-color="${accent}" stop-opacity="0.32"/>
          <stop offset="100%" stop-color="#050607" stop-opacity="1"/>
        </radialGradient>
      </defs>
      <rect width="360" height="360" rx="24" fill="url(#bg)"/>
      <circle cx="180" cy="148" r="82" fill="#101417" stroke="${accent}" stroke-width="4"/>
      <path d="M116 152 C140 96, 220 96, 244 152 L228 224 L132 224 Z" fill="#1b1f23" stroke="#d8d8d8" stroke-opacity="0.12"/>
      <path d="M136 126 L168 158 L136 186" fill="none" stroke="${accent}" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M224 126 L192 158 L224 186" fill="none" stroke="${accent}" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="156" cy="160" r="10" fill="#ff5d5d"/>
      <circle cx="204" cy="160" r="10" fill="#ff5d5d"/>
      <path d="M150 204 Q180 228 210 204" fill="none" stroke="#ffcf70" stroke-width="5" stroke-linecap="round"/>
      <text x="180" y="312" text-anchor="middle" fill="#ffffff" font-size="24" font-family="Arial Black, Arial, sans-serif" letter-spacing="4">${label}</text>
      <text x="180" y="66" text-anchor="middle" fill="${accent}" font-size="74" font-family="Georgia, serif" opacity="0.92">${glyph}</text>
    </svg>
  `);
}

const STAGES: StageConfig[] = [
  {
    level: 1,
    name: "Operation Ember",
    subtitle: "Forward Recon",
    enemyIntel: "3 enemies · Assault + Scout",
    threat: "LOW",
    avatar: makeWarMissionAvatar(1, "EMBER FRONT", "#ff6a2a", "I"),
    enemyBriefs: [
      { name: "Scout", title: "Ash Runner", ability: "Rushes exposed targets and closes gaps fast.", danger: "Fast flank pressure", avatar: makeEnemyAvatar("Scout", "#00d8ff", "S") },
      { name: "Assault", title: "Frontline Rifleman", ability: "Keeps pressure with burst rifle fire from mid range.", danger: "Sustained fire", avatar: makeEnemyAvatar("Assault", "#ff4b4b", "A") },
    ],
  },
  {
    level: 2,
    name: "Operation Iron Tide",
    subtitle: "Counter-Strike",
    enemyIntel: "5 enemies · + Medics",
    threat: "MOD",
    avatar: makeWarMissionAvatar(2, "IRON TIDE", "#7fdcff", "II"),
    enemyBriefs: [
      { name: "Scout", title: "Ash Runner", ability: "Circles the fight and punishes bad positioning.", danger: "High mobility", avatar: makeEnemyAvatar("Scout", "#00d8ff", "S") },
      { name: "Assault", title: "Frontline Rifleman", ability: "Pins you in place while allies advance.", danger: "Burst damage", avatar: makeEnemyAvatar("Assault", "#ff4b4b", "A") },
      { name: "Medic", title: "Blood Line", ability: "Sustains squads by recovering after contact.", danger: "Heals the squad", avatar: makeEnemyAvatar("Medic", "#00ff88", "M") },
    ],
  },
  {
    level: 3,
    name: "Operation Black Thunder",
    subtitle: "Urban Breach",
    enemyIntel: "7 enemies · + Tanks",
    threat: "HIGH",
    avatar: makeWarMissionAvatar(3, "BLACK THUNDER", "#7dffb0", "III"),
    enemyBriefs: [
      { name: "Tank", title: "Breaker Unit", ability: "Absorbs damage and forces close-range fights.", danger: "Damage sponge", avatar: makeEnemyAvatar("Tank", "#c8c8c8", "T") },
      { name: "Medic", title: "Blood Line", ability: "Keeps the assault line alive under fire.", danger: "Team sustain", avatar: makeEnemyAvatar("Medic", "#00ff88", "M") },
      { name: "Assault", title: "Frontline Rifleman", ability: "Pressures openings in your cover.", danger: "Consistent DPS", avatar: makeEnemyAvatar("Assault", "#ff4b4b", "A") },
    ],
  },
  {
    level: 4,
    name: "Operation Night Spear",
    subtitle: "Long Range Contact",
    enemyIntel: "10 enemies · + Snipers",
    threat: "SEVERE",
    avatar: makeWarMissionAvatar(4, "NIGHT SPEAR", "#77d2ff", "IV"),
    enemyBriefs: [
      { name: "Sniper", title: "Ghost Marksman", ability: "Punishes open ground with precise long-range shots.", danger: "Headshot threat", avatar: makeEnemyAvatar("Sniper", "#8cff8c", "N") },
      { name: "Tank", title: "Breaker Unit", ability: "Locks lanes while snipers take aim.", danger: "Zone control", avatar: makeEnemyAvatar("Tank", "#c8c8c8", "T") },
      { name: "Medic", title: "Blood Line", ability: "Recovers wounded squad members during siege.", danger: "Battle recovery", avatar: makeEnemyAvatar("Medic", "#00ff88", "M") },
    ],
  },
  {
    level: 5,
    name: "Operation Last Signal",
    subtitle: "Final Warfront",
    enemyIntel: "13 enemies · + Hackers",
    threat: "EXTREME",
    avatar: makeWarMissionAvatar(5, "LAST SIGNAL", "#ff8b5e", "V"),
    enemyBriefs: [
      { name: "Hacker", title: "Signal Jammer", ability: "Disrupts vision and pressure with battlefield interference.", danger: "Radar disruption", avatar: makeEnemyAvatar("Hacker", "#ff55ff", "H") },
      { name: "Sniper", title: "Ghost Marksman", ability: "Controls open ground from afar.", danger: "Precision shots", avatar: makeEnemyAvatar("Sniper", "#8cff8c", "N") },
      { name: "Tank", title: "Breaker Unit", ability: "Protects the assault wave under heavy fire.", danger: "Frontline wall", avatar: makeEnemyAvatar("Tank", "#c8c8c8", "T") },
    ],
  },
];
const DEFAULT_LEADERBOARD: LeaderboardEntry[] = [
  { playerName: "Phantom", highestScore: 8500 },
  { playerName: "Viper", highestScore: 7200 },
  { playerName: "Reaper", highestScore: 6800 },
  { playerName: "Shadow", highestScore: 6100 },
  { playerName: "Nexus", highestScore: 5400 },
];

function loadLeaderboardFromStorage(): LeaderboardEntry[] {
  if (typeof window === "undefined") return DEFAULT_LEADERBOARD;
  try {
    const raw = window.localStorage.getItem(HIGH_SCORE_STORAGE_KEY);
    if (!raw) return DEFAULT_LEADERBOARD;
    const parsed = JSON.parse(raw) as LeaderboardEntry[];
    if (!Array.isArray(parsed)) return DEFAULT_LEADERBOARD;
    return parsed
      .filter((entry) => entry && typeof entry.playerName === "string" && typeof entry.highestScore === "number")
      .sort((a, b) => b.highestScore - a.highestScore)
      .slice(0, 10);
  } catch {
    return DEFAULT_LEADERBOARD;
  }
}

function loadLevelProgress(): LevelProgress {
  if (typeof window === "undefined") return { unlockedLevel: 1 };
  try {
    const raw = window.localStorage.getItem(LEVEL_PROGRESS_STORAGE_KEY);
    if (!raw) return { unlockedLevel: 1 };
    const parsed = JSON.parse(raw) as LevelProgress;
    const unlockedLevel = Number(parsed?.unlockedLevel ?? 1);
    return { unlockedLevel: Math.max(1, Math.min(MAX_STAGE, Math.floor(unlockedLevel))) };
  } catch {
    return { unlockedLevel: 1 };
  }
}

function loadLevelBestScores(): LevelBestScores {
  if (typeof window === "undefined") return { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  try {
    const raw = window.localStorage.getItem(LEVEL_BEST_SCORE_STORAGE_KEY);
    if (!raw) return { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const scores: LevelBestScores = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    for (const stage of STAGES) {
      const value = Number(parsed?.[String(stage.level)] ?? 0);
      scores[stage.level] = Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
    }
    return scores;
  } catch {
    return { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  }
}

const OPERATORS = {
  assault: { name: "Assault", color: "#ff3333", passive: "+20% weapon damage", desc: "High damage output specialist", avatar: "https://d2xsxph8kpxj0f.cloudfront.net/310519663591457169/HEZCCmFqw9NSfvi8F4xD3F/operator_assault-DUrkDsTV5B7xoCCGPRkMSp.webp" },
  medic: { name: "Medic", color: "#00ff88", passive: "Healing +50% effective", desc: "Support and healing expert", avatar: "https://d2xsxph8kpxj0f.cloudfront.net/310519663591457169/HEZCCmFqw9NSfvi8F4xD3F/operator_medic-agV8R6Pq89N9Z7dEmfByT2.webp" },
  scout: { name: "Scout", color: "#00ccff", passive: "+25% movement speed", desc: "Fast and agile operator", avatar: "https://d2xsxph8kpxj0f.cloudfront.net/310519663591457169/HEZCCmFqw9NSfvi8F4xD3F/operator_scout-48utt3eSve6u9AxtT28gRU.webp" },
  tank: { name: "Tank", color: "#888888", passive: "+50 armor, -20% damage", desc: "Heavy armor specialist", avatar: "https://d2xsxph8kpxj0f.cloudfront.net/310519663591457169/HEZCCmFqw9NSfvi8F4xD3F/operator_tank-PHWvew4LzLfYBbULhaL89H.webp" },
  sniper: { name: "Sniper", color: "#336633", passive: "+50% headshot damage", desc: "Long-range precision expert", avatar: "https://d2xsxph8kpxj0f.cloudfront.net/310519663591457169/HEZCCmFqw9NSfvi8F4xD3F/operator_sniper-CL7Wa2wKFRHEiksEfteDNP.webp" },
  hacker: { name: "Hacker", color: "#ff00ff", passive: "Radar ability (5s)", desc: "Electronic warfare specialist", avatar: "https://d2xsxph8kpxj0f.cloudfront.net/310519663591457169/HEZCCmFqw9NSfvi8F4xD3F/operator_hacker-nTGD9SevRWEGL7Hr3952Ee.webp" },
};

const SELECTABLE_OPERATORS: OperatorClass[] = ["assault", "tank", "scout", "medic"];

const TERRAINS = {
  forest: { name: "Forest", desc: "Dense trees, varied elevation", icon: "🌲" },
  beach: { name: "Beach", desc: "Sand, water, flat terrain", icon: "🏖️" },
  mountains: { name: "Mountains", desc: "Steep slopes, cliffs, rocky", icon: "⛰️" },
};

export default function GameNew() {
  const { user, loading } = useAuth();
  const [screen, setScreen] = useState<"menu" | "levelSelect" | "operator" | "playing" | "dead" | "results">("menu");
  const [selectedTerrain, setSelectedTerrain] = useState<TerrainType>("forest");
  const [selectedOperator, setSelectedOperator] = useState<OperatorClass>("assault");
  const [selectedLevel, setSelectedLevel] = useState<number>(1);
  const [unlockedLevel, setUnlockedLevel] = useState<number>(1);
  const [levelBestScores, setLevelBestScores] = useState<LevelBestScores>({ 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 });
  const [gameState, setGameState] = useState<GameStateUpdate | null>(null);
  const [isPointerLocked, setIsPointerLocked] = useState(false);
  const [showTutorial, setShowTutorial] = useState(true);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [personalBest, setPersonalBest] = useState(0);
  const [musicVolume, setMusicVolume] = useState(0.3);
  const [levelPopupStage, setLevelPopupStage] = useState<StageConfig | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<EnhancedGame | null>(null);
  const resultsProcessedRef = useRef(false);
  const backgroundMusicRef = useRef<HTMLAudioElement>(null);

  useEffect(() => {
    const stored = loadLeaderboardFromStorage();
    const progress = loadLevelProgress();
    const scoresByLevel = loadLevelBestScores();
    setLeaderboard(stored);
    setPersonalBest(stored[0]?.highestScore ?? 0);
    setUnlockedLevel(progress.unlockedLevel);
    setSelectedLevel(progress.unlockedLevel);
    setLevelBestScores(scoresByLevel);
  }, []);

  useEffect(() => {
    if (!leaderboard.length) return;
    setPersonalBest(leaderboard[0]?.highestScore ?? 0);
    try {
      window.localStorage.setItem(HIGH_SCORE_STORAGE_KEY, JSON.stringify(leaderboard));
    } catch {
      // Storage can fail in private mode; gameplay should still continue.
    }
  }, [leaderboard]);

  useEffect(() => {
    try {
      window.localStorage.setItem(LEVEL_PROGRESS_STORAGE_KEY, JSON.stringify({ unlockedLevel }));
    } catch {
      // Ignore write failures in restrictive browser modes.
    }
  }, [unlockedLevel]);

  useEffect(() => {
    try {
      window.localStorage.setItem(LEVEL_BEST_SCORE_STORAGE_KEY, JSON.stringify(levelBestScores));
    } catch {
      // Ignore write failures in restrictive browser modes.
    }
  }, [levelBestScores]);

  useEffect(() => {
    if (screen !== "results" || !gameState || resultsProcessedRef.current) return;

    const playerName = user?.name || `${OPERATORS[gameState.operatorClass]?.name ?? "Operator"}`;
    const existing = leaderboard.find((entry) => entry.playerName === playerName)?.highestScore ?? 0;
    const updatedScore = Math.max(existing, gameState.score);
    const next = [
      ...leaderboard.filter((entry) => entry.playerName !== playerName),
      { playerName, highestScore: updatedScore },
    ]
      .sort((a, b) => b.highestScore - a.highestScore)
      .slice(0, 10);

    setLeaderboard(next);
    setPersonalBest((prev) => Math.max(prev, updatedScore));
    const clearedLevel = Math.max(1, Math.min(MAX_STAGE, gameState.level));
    setLevelBestScores((prev) => ({ ...prev, [clearedLevel]: Math.max(prev[clearedLevel] ?? 0, gameState.score) }));
    if (gameState.phase === "won") {
      setUnlockedLevel((prev) => Math.max(prev, Math.min(MAX_STAGE, clearedLevel + 1)));
    }
    resultsProcessedRef.current = true;
  }, [screen, gameState, leaderboard, user]);

  const cleanupGameSession = () => {
    gameRef.current?.dispose();
    gameRef.current = null;
  };

  useEffect(() => {
    const music = backgroundMusicRef.current;
    if (!music) return;

    music.volume = musicVolume;

    if (screen === "playing") {
      music.pause();
      return;
    }

    music.play().catch(() => {
      // Browser autoplay policies may block until user interaction.
    });
  }, [screen, musicVolume]);

  const startGame = async () => {
    if (!canvasRef.current) return;

    const game = new EnhancedGame(canvasRef.current, selectedOperator, selectedTerrain, selectedLevel);
    gameRef.current = game;

    game.onStateUpdate = (state) => {
      setGameState(state);
      if (state.phase === "dead" || state.phase === "won") {
        setScreen("results");
      }
    };

    game.onPointerLockChange = (locked) => {
      setIsPointerLocked(locked);
    };
  };

  useEffect(() => {
    return () => {
      cleanupGameSession();
    };
  }, []);

  // When screen changes to "playing", start the game
  useEffect(() => {
    if (screen === "playing" && canvasRef.current && !gameRef.current) {
      resultsProcessedRef.current = false;
      startGame();
    }
  }, [screen, selectedLevel]);

  useEffect(() => {
    if (screen !== "playing") return;
    gameRef.current?.setPaused(showTutorial);
  }, [screen, showTutorial]);

  if (loading) return <LoadingScreen />;

  return (
    <div style={{ width: "100vw", height: "100dvh", minHeight: "100vh", overflow: "hidden", background: "#000005", position: "relative", ...SCANLINE_STYLE }}>
      <audio ref={backgroundMusicRef} src="/audio/homepage_battle_music.mp3" loop autoPlay preload="auto" playsInline />
      {screen === "menu" && (
        <MainMenu
          onDeploy={() => {
            setScreen("levelSelect");
          }}
          leaderboard={leaderboard}
          personalBest={personalBest}
        />
      )}

      {screen === "levelSelect" && (
        <LevelSelectScreen
          stages={STAGES}
          selectedLevel={selectedLevel}
          unlockedLevel={unlockedLevel}
          levelBestScores={levelBestScores}
          levelPopupStage={levelPopupStage}
          onBack={() => setScreen("menu")}
          onSelectLevel={(level) => {
            setSelectedLevel(level);
            setLevelPopupStage(STAGES[level - 1]);
          }}
          onClosePopup={() => {
            setLevelPopupStage(null);
          }}
          onPlayPopup={() => {
            setLevelPopupStage(null);
            setSelectedTerrain("forest");
            setScreen("operator");
          }}
        />
      )}

      {screen === "operator" && (
        <OperatorSelection
          onBack={() => {
            setScreen("levelSelect");
          }}
          onSelect={(o) => {
            setSelectedOperator(o);
            setScreen("playing");
          }}
        />
      )}
      {screen === "playing" && (
        <>
          <canvas ref={canvasRef} style={{ position: "absolute", top: 0, left: 0, width: "100%", height: "100%", display: "block" }} />
          <BattlefieldCinematicOverlay />
          {gameState && (
            <GameHUD
              state={gameState}
              isPointerLocked={isPointerLocked}
              onExit={() => {
                cleanupGameSession();
                setGameState(null);
                setScreen("menu");
              }}
              showTutorial={showTutorial}
              setShowTutorial={setShowTutorial}
            />
          )}
          <div style={{ position: "absolute", top: "20px", left: "20px", background: "rgba(0, 0, 5, 0.8)", border: "1px solid #00ffff", padding: "10px 15px", borderRadius: "4px", zIndex: 100, fontFamily: "'Share Tech Mono', monospace", fontSize: "12px", color: "#00ffff", display: "flex", alignItems: "center", gap: "10px" }}>
            <span>VOL</span>
            <input type="range" min="0" max="1" step="0.1" value={musicVolume} onChange={(e) => { const newVol = parseFloat(e.target.value); setMusicVolume(newVol); if (backgroundMusicRef.current) backgroundMusicRef.current.volume = newVol; }} style={{ width: "80px", cursor: "pointer" }} />
            <span>{Math.round(musicVolume * 100)}%</span>
          </div>
        </>
      )}
      {screen === "results" && gameState && (
        <ResultsScreen
          state={gameState}
          selectedLevel={selectedLevel}
          bestLevelScore={levelBestScores[selectedLevel] ?? 0}
          onRestart={() => {
            cleanupGameSession();
            setGameState(null);
            resultsProcessedRef.current = false;
            setScreen("menu");
          }}
        />
      )}
    </div>
  );
}

function LoadingScreen() {
  return (
    <div style={{ width: "100vw", height: "100dvh", background: "#000005", display: "flex", alignItems: "center", justifyContent: "center", flexDirection: "column", ...SCANLINE_STYLE }}>
      <div style={{ fontFamily: "'Orbitron',monospace", fontSize: "clamp(20px,4vw,36px)", color: "#00ffff", textShadow: "3px 0 0 rgba(255,0,255,0.8), -3px 0 0 rgba(0,255,255,0.8)", letterSpacing: "0.2em" }}>BATTLEZONE</div>
      <div style={{ marginTop: 16, color: "rgba(0,255,255,0.5)", fontFamily: "'Share Tech Mono',monospace", fontSize: "clamp(10px,1.5vw,13px)", letterSpacing: "0.3em", animation: "pulse 1s infinite" }}>INITIALIZING...</div>
    </div>
  );
}

function MainMenu({
  onDeploy,
  leaderboard,
  personalBest,
}: {
  onDeploy: () => void;
  leaderboard: LeaderboardEntry[];
  personalBest: number;
}) {
  const [hoverDeploy, setHoverDeploy] = React.useState(false);
  const [deployPressed, setDeployPressed] = React.useState(false);

  const handleDeploy = () => {
    setDeployPressed(true);
    window.setTimeout(() => {
      onDeploy();
    }, 130);
  };

  return (
    <>
      <style>{`
        @keyframes menuGridPulse {
          0% { opacity: 0.16; }
          50% { opacity: 0.32; }
          100% { opacity: 0.16; }
        }
        @keyframes titleSurge {
          0% {
            text-shadow: 2px 0 0 rgba(255, 95, 31, 0.65), -2px 0 0 rgba(0, 220, 255, 0.65), 0 0 24px rgba(255, 95, 31, 0.22);
          }
          50% {
            text-shadow: -3px 0 0 rgba(255, 95, 31, 0.92), 3px 0 0 rgba(0, 220, 255, 0.92), 0 0 40px rgba(0, 220, 255, 0.26);
          }
          100% {
            text-shadow: 2px 0 0 rgba(255, 95, 31, 0.65), -2px 0 0 rgba(0, 220, 255, 0.65), 0 0 24px rgba(255, 95, 31, 0.22);
          }
        }
        @keyframes revealUp {
          from { opacity: 0; transform: translateY(24px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes deployGlow {
          0%, 100% { box-shadow: 0 0 26px rgba(43, 255, 149, 0.36), inset 0 0 12px rgba(43, 255, 149, 0.13); }
          50% { box-shadow: 0 0 48px rgba(43, 255, 149, 0.72), inset 0 0 18px rgba(43, 255, 149, 0.21); }
        }
        @keyframes deadlyHover {
          0%, 100% {
            transform: scale(1) translateY(0);
            filter: saturate(1);
          }
          50% {
            transform: scale(1.015) translateY(-1px);
            filter: saturate(1.35);
          }
        }
        @keyframes deadlyStrike {
          0% {
            transform: scale(1);
            filter: brightness(1) saturate(1);
          }
          35% {
            transform: scale(0.955);
            filter: brightness(1.35) saturate(1.55);
          }
          70% {
            transform: scale(1.045);
            filter: brightness(1.6) saturate(1.8);
          }
          100% {
            transform: scale(1);
            filter: brightness(1) saturate(1);
          }
        }
        @keyframes cardBeam {
          from { transform: translateX(-120%); }
          to { transform: translateX(220%); }
        }
        .main-menu-shell {
          position: fixed;
          inset: 0;
          background:
            radial-gradient(circle at 10% 14%, rgba(255, 56, 56, 0.3), transparent 44%),
            radial-gradient(circle at 84% 16%, rgba(0, 220, 255, 0.24), transparent 48%),
            radial-gradient(circle at 18% 84%, rgba(255, 110, 72, 0.14), transparent 55%),
            radial-gradient(circle at 82% 82%, rgba(110, 240, 255, 0.12), transparent 58%),
            linear-gradient(145deg, rgba(11, 7, 16, 0.98), rgba(2, 14, 24, 0.99));
          z-index: -1;
        }
        .main-menu-grid-layer {
          position: absolute;
          inset: 0;
          background-image:
            linear-gradient(0deg, transparent 24%, rgba(0, 220, 255, 0.06) 25%, rgba(0, 220, 255, 0.06) 26%, transparent 27%, transparent 74%, rgba(0, 220, 255, 0.06) 75%, rgba(0, 220, 255, 0.06) 76%, transparent 77%, transparent),
            linear-gradient(90deg, transparent 24%, rgba(0, 220, 255, 0.06) 25%, rgba(0, 220, 255, 0.06) 26%, transparent 27%, transparent 74%, rgba(0, 220, 255, 0.06) 75%, rgba(0, 220, 255, 0.06) 76%, transparent 77%, transparent);
          background-size: 76px 76px;
          filter: drop-shadow(0 0 6px rgba(0, 220, 255, 0.2));
          animation: menuGridPulse 4.8s ease-in-out infinite;
        }
        .menu-wrap {
          width: 100%;
          min-height: 100dvh;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: flex-start;
          gap: clamp(14px, 2.1vh, 24px);
          padding: clamp(28px, 5.5vh, 64px) clamp(14px, 3vw, 34px) clamp(38px, 6vh, 74px);
          box-sizing: border-box;
          overflow-y: auto;
          overflow-x: hidden;
          position: relative;
          z-index: 1;
        }
        .menu-stat-grid {
          display: grid;
          grid-template-columns: repeat(3, minmax(140px, 1fr));
          gap: clamp(10px, 1.5vw, 18px);
          width: min(940px, 100%);
        }
        .menu-stat-card {
          position: relative;
          overflow: hidden;
          border-radius: 8px;
        }
        .menu-stat-card::before {
          content: "";
          position: absolute;
          top: 0;
          left: 0;
          width: 34%;
          height: 100%;
          background: linear-gradient(100deg, transparent, rgba(255, 255, 255, 0.16), transparent);
          animation: cardBeam 2.9s linear infinite;
          pointer-events: none;
        }
        .menu-top-stats {
          width: min(940px, 100%);
          display: grid;
          grid-template-columns: repeat(2, minmax(180px, 1fr));
          gap: clamp(10px, 1.8vw, 18px);
        }
        .menu-board-row {
          display: grid;
          grid-template-columns: 110px minmax(0, 1fr) 90px;
          align-items: center;
          gap: 12px;
        }
        @media (max-width: 760px) {
          .menu-wrap {
            gap: 12px;
            padding-top: 24px;
            padding-bottom: 30px;
          }
          .menu-stat-grid {
            grid-template-columns: 1fr;
          }
          .menu-top-stats {
            grid-template-columns: 1fr;
          }
          .menu-board-row {
            grid-template-columns: 88px minmax(0, 1fr) 72px;
            gap: 8px;
          }
        }
      `}</style>
      <div className="main-menu-shell" />
      <div className="main-menu-grid-layer" />

      <div className="menu-wrap">
        <div style={{ textAlign: "center", animation: "revealUp 0.9s ease-out", marginTop: "clamp(8px, 1.5vh, 16px)", marginBottom: "clamp(8px, 1.5vh, 14px)" }}>
          <h1
            style={{
              fontFamily: "'Orbitron',monospace",
              fontSize: "clamp(46px,9vw,108px)",
              fontWeight: 900,
              color: "#fefefe",
              margin: 0,
              lineHeight: 0.95,
              letterSpacing: "0.09em",
              animation: "titleSurge 3.4s ease-in-out infinite",
            }}
          >
            BATTLEZONE
          </h1>
          <div
            style={{
              fontFamily: "'Share Tech Mono',monospace",
              fontSize: "clamp(10px,1.5vw,14px)",
              color: "#2bff95",
              letterSpacing: "0.28em",
              marginTop: 6,
              fontWeight: 700,
            }}
          >
            LAST SIGNAL PROTOCOL
          </div>
       
        </div>

        <div className="menu-stat-grid" style={{ animation: "revealUp 1.05s ease-out", marginTop: 2, marginBottom: 6 }}>
          <div className="menu-stat-card" style={{ padding: "14px 16px", background: "linear-gradient(140deg, rgba(0, 200, 236, 0.22), rgba(6, 40, 60, 0.65))", border: "1px solid rgba(0, 220, 255, 0.46)", textAlign: "center" }}>
           
            <div style={{ fontFamily: "'Orbitron',monospace", color: "#00dcff", fontSize: "clamp(22px,2.8vw,34px)", fontWeight: 900, marginTop: 4 }}>HARDCODE GUNPLAY</div>
          </div>
          <div className="menu-stat-card" style={{ padding: "14px 16px", background: "linear-gradient(140deg, rgba(255, 95, 31, 0.18), rgba(82, 23, 12, 0.68))", border: "1px solid rgba(255, 126, 46, 0.46)", textAlign: "center" }}>
         
            <div style={{ fontFamily: "'Orbitron',monospace", color: "#ff8f38", fontSize: "clamp(22px,2.8vw,34px)", fontWeight: 900, marginTop: 4 }}>MERCILESS COMABT</div>
          </div>
          <div className="menu-stat-card" style={{ padding: "14px 16px", background: "linear-gradient(140deg, rgba(43, 255, 149, 0.2), rgba(7, 56, 30, 0.7))", border: "1px solid rgba(43, 255, 149, 0.46)", textAlign: "center" }}>
          
            <div style={{ fontFamily: "'Orbitron',monospace", color: "#2bff95", fontSize: "clamp(22px,2.8vw,34px)", fontWeight: 900, marginTop: 4 }}>SHRINKING ZONE</div>
          </div>
        </div>

        <button
          onClick={handleDeploy}
          onMouseEnter={() => setHoverDeploy(true)}
          onMouseLeave={() => {
            setHoverDeploy(false);
            setDeployPressed(false);
          }}
          onMouseDown={() => setDeployPressed(true)}
          onMouseUp={() => setDeployPressed(false)}
          style={{
            width: "min(940px, 100%)",
            marginTop: "clamp(6px, 1.2vh, 12px)",
            marginBottom: "clamp(8px, 1.4vh, 14px)",
            minHeight: "clamp(68px, 9vh, 92px)",
            padding: "clamp(14px,2.2vh,20px) clamp(24px,4.5vw,38px)",
            background: hoverDeploy
              ? "linear-gradient(132deg, rgba(255, 64, 64, 0.3), rgba(0, 220, 255, 0.24), rgba(43, 255, 149, 0.26))"
              : "linear-gradient(132deg, rgba(255, 64, 64, 0.16), rgba(0, 220, 255, 0.11), rgba(43, 255, 149, 0.14))",
            border: "2px solid rgba(43, 255, 149, 0.72)",
            color: "#b5ffe0",
            fontFamily: "'Orbitron',monospace",
            fontSize: "clamp(16px,2.1vw,22px)",
            lineHeight: 1.1,
            letterSpacing: "0.24em",
            cursor: "pointer",
            transition: "all 0.3s cubic-bezier(0.34, 1.56, 0.64, 1)",
            animation: deployPressed
              ? "deadlyStrike 0.26s cubic-bezier(0.22, 1, 0.36, 1)"
              : hoverDeploy
              ? "deployGlow 0.75s ease-in-out infinite, deadlyHover 0.95s ease-in-out infinite"
              : "none",
            boxShadow: hoverDeploy
              ? "0 0 52px rgba(0, 220, 255, 0.58), 0 0 60px rgba(255, 68, 68, 0.35), inset 0 0 20px rgba(43, 255, 149, 0.26)"
              : "0 0 20px rgba(0, 220, 255, 0.24), 0 0 16px rgba(255, 68, 68, 0.2)",
            fontWeight: 800,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            position: "relative",
            overflow: "visible",
            borderRadius: 8,
            textTransform: "uppercase",
            whiteSpace: "normal",
            textAlign: "center",
          }}
        >
          <span style={{ position: "relative", zIndex: 1 }}>Deploy To Warzone</span>
        </button>

        {leaderboard.length > 0 && (
          <div style={{ width: "min(940px, 100%)", animation: "revealUp 1.2s ease-out" }}>
            <div className="menu-top-stats" style={{ marginBottom: 14 }}>
              <div style={{ padding: "14px 16px", background: "linear-gradient(135deg, rgba(255, 180, 65, 0.16), rgba(72, 43, 12, 0.66))", border: "1px solid rgba(255, 180, 65, 0.4)", borderRadius: 8, textAlign: "center" }}>
                <div style={{ fontFamily: "'Orbitron',monospace", fontSize: "clamp(10px,1.1vw,12px)", color: "#ffd28c", letterSpacing: "0.15em", marginBottom: 8 }}>
                  PERSONAL BEST
                </div>
                <div style={{ fontFamily: "'Orbitron',monospace", fontSize: "clamp(28px,4vw,42px)", fontWeight: 900, color: "#ffb441" }}>
                  {personalBest}
                </div>
              </div>
              <div style={{ padding: "14px 16px", background: "linear-gradient(135deg, rgba(43, 255, 149, 0.16), rgba(11, 58, 34, 0.66))", border: "1px solid rgba(43, 255, 149, 0.4)", borderRadius: 8, textAlign: "center" }}>
                <div style={{ fontFamily: "'Orbitron',monospace", fontSize: "clamp(10px,1.1vw,12px)", color: "#8dffc5", letterSpacing: "0.15em", marginBottom: 8 }}>
                  CURRENT STREAK
                </div>
                <div style={{ fontFamily: "'Orbitron',monospace", fontSize: "clamp(28px,4vw,42px)", fontWeight: 900, color: "#2bff95" }}>
                  {Math.max(1, Math.floor(personalBest / 850))}
                </div>
              </div>
            </div>
{/* 
            <div style={{ padding: 14, background: "linear-gradient(145deg, rgba(7, 12, 22, 0.8), rgba(5, 22, 30, 0.78))", border: "1px solid rgba(0, 220, 255, 0.28)", borderRadius: 8 }}>
              <div style={{ fontFamily: "'Orbitron',monospace", fontSize: "clamp(11px,1.3vw,13px)", color: "#9beeff", letterSpacing: "0.18em", marginBottom: 10, textAlign: "center" }}>
                GLOBAL LEADERBOARD
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {leaderboard.slice(0, 5).map((entry, i) => {
                  const ranks = ["ALPHA", "BETA", "GAMMA", "DELTA", "OMEGA"];
                  return (
                    <div
                      key={i}
                      className="menu-board-row"
                      style={{
                        padding: "10px 12px",
                        background: i === 0 ? "rgba(255, 180, 65, 0.14)" : "rgba(0, 220, 255, 0.06)",
                        border: `1px solid ${i === 0 ? "rgba(255, 180, 65, 0.35)" : "rgba(0, 220, 255, 0.18)"}`,
                        borderRadius: 6,
                        fontSize: "clamp(11px,1.2vw,13px)",
                        color: i === 0 ? "#ffd28c" : "rgba(238,250,255,0.9)",
                      }}
                    >
                      <span style={{ fontWeight: 700 }}>{ranks[i]} #{i + 1}</span>
                      <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{entry.playerName}</span>
                      <span style={{ color: "#ffb441", fontWeight: 800, textAlign: "right" }}>{entry.highestScore}</span>
                    </div>
                  );
                })}
              </div>
            </div> */}
          </div>
        )}
      </div>
    </>
  );
}

function LevelSelectScreen({
  stages,
  selectedLevel,
  unlockedLevel,
  levelBestScores,
  levelPopupStage,
  onBack,
  onSelectLevel,
  onClosePopup,
  onPlayPopup,
}: {
  stages: StageConfig[];
  selectedLevel: number;
  unlockedLevel: number;
  levelBestScores: LevelBestScores;
  levelPopupStage: StageConfig | null;
  onBack: () => void;
  onSelectLevel: (level: number) => void;
  onClosePopup: () => void;
  onPlayPopup: () => void;
}) {
  return (
    <div style={{ width: "100%", height: "100%", padding: "clamp(14px,3vw,32px)", boxSizing: "border-box", display: "flex", flexDirection: "column", gap: 16, overflowY: "auto", background: "radial-gradient(circle at 12% 12%, rgba(255,70,70,0.12), transparent 36%), radial-gradient(circle at 88% 18%, rgba(0,220,255,0.12), transparent 34%), linear-gradient(180deg, rgba(3,6,10,0.96), rgba(0,0,0,1))" }}>
      <style>{`
        .mission-grid {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 18px;
          align-content: start;
          width: 100%;
          max-width: 1320px;
          margin: 0 auto;
        }
        @media (max-width: 1180px) {
          .mission-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
        }
        @media (max-width: 760px) {
          .mission-grid {
            grid-template-columns: minmax(0, 1fr);
          }
        }
      `}</style>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: 12, flexWrap: "wrap" }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontFamily: "'Orbitron',monospace", fontSize: "clamp(24px,4vw,42px)", color: "#f4fcff", letterSpacing: "0.18em", lineHeight: 1.1, textShadow: "0 0 20px rgba(255,120,120,0.35), 0 0 28px rgba(0,220,255,0.25)" }}>SELECT MISSION</div>
          <div style={{ color: "rgba(220,240,255,0.72)", fontSize: "clamp(10px,1vw,12px)", letterSpacing: "0.18em", marginTop: 6 }}>UNLOCKED UP TO LEVEL {unlockedLevel} · CHOOSE YOUR WARFRONT</div>
          <div style={{ color: "rgba(255,220,170,0.9)", fontSize: "clamp(10px,1vw,12px)", letterSpacing: "0.08em", marginTop: 6 }}>HOSTILE ROLES SHOWN BELOW ARE ENEMY COMBAT CLASSES, NOT PLAYER CLASSES.</div>
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", justifyContent: "flex-end" }}>
          <button onClick={onBack} style={{ padding: "10px 16px", background: "rgba(0,0,0,0.55)", border: "1px solid rgba(0,255,255,0.45)", color: "#00ffff", fontFamily: "'Orbitron',monospace", letterSpacing: "0.14em", cursor: "pointer" }}>
            BACK
          </button>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 16, alignItems: "stretch" }}>
        <div className="mission-grid">
          {stages.map((stage) => {
            const unlocked = stage.level <= unlockedLevel;
            const selected = selectedLevel === stage.level;
            return (
              <button
                key={stage.level}
                onClick={() => unlocked && onSelectLevel(stage.level)}
                disabled={!unlocked}
                style={{
                  position: "relative",
                  padding: 0,
                  minHeight: 388,
                  textAlign: "left",
                  border: selected ? "2px solid #00ffcc" : "1px solid rgba(255,255,255,0.22)",
                  background: selected ? "linear-gradient(180deg, rgba(14,36,36,0.99), rgba(4,8,14,0.98))" : "linear-gradient(180deg, rgba(8,12,18,0.98), rgba(2,4,8,0.98))",
                  color: "#f3fbff",
                  opacity: unlocked ? 1 : 0.55,
                  cursor: unlocked ? "pointer" : "not-allowed",
                  overflow: "hidden",
                  boxShadow: selected ? "0 0 28px rgba(0,255,204,0.22)" : "0 14px 28px rgba(0,0,0,0.42)",
                }}
              >
                <div style={{ position: "relative", height: 236, overflow: "hidden" }}>
                  <img src={stage.avatar} alt={stage.name} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block", filter: unlocked ? "none" : "grayscale(1) brightness(0.65)" }} />
                  <div style={{ position: "absolute", inset: 0, background: "linear-gradient(180deg, transparent 0%, rgba(0,0,0,0.2) 50%, rgba(0,0,0,0.86) 100%)" }} />
                  <div style={{ position: "absolute", left: 12, bottom: 10, right: 12 }}>
                    <div style={{ fontFamily: "'Orbitron',monospace", fontSize: 13, fontWeight: 800, letterSpacing: "0.08em", color: selected ? "#00ffcc" : "#ffffff" }}>LEVEL {stage.level}</div>
                    <div style={{ fontSize: "clamp(18px,2.2vw,22px)", color: "#ffe7b0", fontFamily: "'Orbitron',monospace", fontWeight: 800, marginTop: 3 }}>{stage.name}</div>
                  </div>
                  {!unlocked && <div style={{ position: "absolute", top: 10, right: 10, padding: "3px 7px", fontSize: 10, letterSpacing: "0.14em", border: "1px solid rgba(255,100,100,0.8)", background: "rgba(50,0,0,0.72)", color: "#ff9a9a" }}>LOCKED</div>}
                  {selected && <div style={{ position: "absolute", top: 10, left: 10, padding: "3px 7px", fontSize: 10, letterSpacing: "0.14em", border: "1px solid rgba(0,255,204,0.8)", background: "rgba(0,40,40,0.72)", color: "#00ffcc" }}>SELECTED</div>}
                </div>
                <div style={{ padding: 16 }}>
                  <div style={{ fontSize: 13, color: "rgba(220,240,255,0.72)", marginTop: 2, lineHeight: 1.5 }}>{stage.subtitle}</div>
                  <div style={{ fontSize: 13, color: "rgba(255,210,140,0.9)", marginTop: 10, lineHeight: 1.5 }}>{stage.enemyIntel}</div>
                  <div style={{ fontSize: 13, color: "rgba(255,120,120,0.95)", marginTop: 4, fontWeight: 700 }}>THREAT: {stage.threat}</div>
                  <div style={{ fontSize: 13, color: "#ffcc00", marginTop: 10, fontWeight: 700 }}>BEST SCORE: {levelBestScores[stage.level] ?? 0}</div>
                  <div style={{ marginTop: 14, display: "inline-block", padding: "6px 12px", fontSize: 10, letterSpacing: "0.14em", border: "1px solid rgba(255,120,120,0.7)", color: "#ffb3b3", background: "rgba(56,0,0,0.46)" }}>
                    VIEW BRIEF
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {levelPopupStage && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.82)", display: "flex", alignItems: "center", justifyContent: "center", padding: 14, zIndex: 2500 }}>
          <div style={{ width: "min(900px, 100%)", maxHeight: "92vh", overflowY: "auto", border: "1px solid rgba(0,255,255,0.28)", background: "linear-gradient(180deg, rgba(7,12,20,0.98), rgba(0,0,0,0.96))", boxShadow: "0 20px 50px rgba(0,0,0,0.6)" }}>
            <div style={{ position: "sticky", top: 0, zIndex: 2, display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 14px", borderBottom: "1px solid rgba(255,255,255,0.12)", background: "rgba(6,8,12,0.9)" }}>
              <div style={{ fontFamily: "'Orbitron',monospace", letterSpacing: "0.14em", color: "#ffffff", fontSize: "clamp(14px,2vw,18px)" }}>
                LEVEL {levelPopupStage.level}: {levelPopupStage.name}
              </div>
              <button onClick={onClosePopup} style={{ width: 34, height: 34, border: "1px solid rgba(255,120,120,0.8)", background: "rgba(60,0,0,0.6)", color: "#ffbcbc", fontSize: 18, lineHeight: 1, cursor: "pointer" }}>x</button>
            </div>
            <div style={{ padding: 14, display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 14 }}>
              <div style={{ minWidth: 0 }}>
                <img src={levelPopupStage.avatar} alt={levelPopupStage.name} style={{ width: "100%", height: 220, objectFit: "cover", border: "1px solid rgba(255,255,255,0.16)" }} />
                <div style={{ marginTop: 10, color: "rgba(255,235,170,0.9)", fontSize: 12, letterSpacing: "0.16em", fontFamily: "'Orbitron',monospace" }}>MISSION DESCRIPTION</div>
                <div style={{ marginTop: 8, color: "rgba(225,240,255,0.85)", fontSize: 13, lineHeight: 1.75 }}>
                  {levelPopupStage.subtitle}. This battlefield contains {levelPopupStage.enemyIntel.toLowerCase()} and escalates pressure quickly if you stay exposed.
                </div>
                <div style={{ marginTop: 8, color: "#ffb8b8", fontSize: 12, lineHeight: 1.7 }}>
                  THREAT LEVEL: {levelPopupStage.threat}. Move aggressively, keep the zone, and clear every hostile unit to unlock the next mission.
                </div>
                <div style={{ display: "flex", gap: 10, marginTop: 14, flexWrap: "wrap" }}>
                  <button onClick={onPlayPopup} style={{ padding: "12px 18px", background: "rgba(0,255,136,0.16)", border: "1px solid rgba(0,255,136,0.75)", color: "#00ff88", fontFamily: "'Orbitron',monospace", letterSpacing: "0.14em", cursor: "pointer", minWidth: 120 }}>
                    PLAY
                  </button>
                  
                </div>
              </div>

              <div style={{ minWidth: 0, display: "flex", flexDirection: "column", gap: 10 }}>
                <div style={{ color: "#00ffff", fontSize: 12, letterSpacing: "0.16em", fontFamily: "'Orbitron',monospace" }}>HOSTILE ROLES (ENEMIES)</div>
                {levelPopupStage.enemyBriefs.map((enemy) => (
                  <div key={`${levelPopupStage.level}-${enemy.name}-${enemy.title}`} style={{ display: "grid", gridTemplateColumns: "72px 1fr", gap: 10, padding: 8, border: "1px solid rgba(255,255,255,0.12)", background: "rgba(255,255,255,0.03)" }}>
                    <img src={enemy.avatar} alt={enemy.title} style={{ width: 72, height: 72, objectFit: "cover", borderRadius: 6, border: "1px solid rgba(255,255,255,0.16)" }} />
                    <div>
                      <div style={{ fontFamily: "'Orbitron',monospace", color: "#ffffff", fontSize: 12, letterSpacing: "0.08em" }}>HOSTILE {enemy.name.toUpperCase()} · {enemy.title}</div>
                      <div style={{ color: "rgba(240,248,255,0.84)", fontSize: 12, marginTop: 4, lineHeight: 1.6 }}>{enemy.ability}</div>
                      <div style={{ color: "#ffcc66", fontSize: 11, marginTop: 4 }}>DANGER: {enemy.danger}</div>
                    </div>
                  </div>
                ))}
                <div style={{ marginTop: 4, padding: 10, border: "1px solid rgba(0,255,136,0.28)", background: "rgba(0,255,136,0.08)", color: "rgba(220,255,230,0.92)", fontSize: 12, lineHeight: 1.7 }}>
                  Close this popup to continue to operator selection, then deploy immediately.
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function MissionBriefingScreen() {
  return null;
}

function TerrainSelection({ onSelect }: { onSelect: (terrain: TerrainType) => void }) {
  return (
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "clamp(20px,3vw,40px)", boxSizing: "border-box", gap: "clamp(20px,4vh,40px)" }}>
      <div style={{ fontFamily: "'Orbitron',monospace", fontSize: "clamp(24px,4vw,40px)", color: "#00ffff", letterSpacing: "0.2em" }}>
        SELECT BATTLEFIELD
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(clamp(180px,25vw,280px), 1fr))", gap: "clamp(16px,2vw,24px)", width: "100%", maxWidth: 900 }}>
        {(Object.entries(TERRAINS) as [TerrainType, any][]).map(([key, terrain]) => (
          <button
            key={key}
            onClick={() => onSelect(key)}
            style={{
              padding: "clamp(16px,2vh,24px)",
              background: "rgba(0,100,200,0.1)",
              border: "2px solid rgba(0,150,255,0.4)",
              color: "#00ccff",
              fontFamily: "'Orbitron',monospace",
              fontSize: "clamp(14px,1.8vw,16px)",
              letterSpacing: "0.15em",
              cursor: "pointer",
              transition: "all 0.3s",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 8,
            }}
            onMouseEnter={(e) => {
              (e.target as HTMLElement).style.background = "rgba(0,150,255,0.2)";
              (e.target as HTMLElement).style.borderColor = "rgba(0,255,255,0.8)";
              (e.target as HTMLElement).style.boxShadow = "0 0 20px rgba(0,200,255,0.5)";
              (e.target as HTMLElement).style.transform = "scale(1.05)";
            }}
            onMouseLeave={(e) => {
              (e.target as HTMLElement).style.background = "rgba(0,100,200,0.1)";
              (e.target as HTMLElement).style.borderColor = "rgba(0,150,255,0.4)";
              (e.target as HTMLElement).style.boxShadow = "none";
              (e.target as HTMLElement).style.transform = "scale(1)";
            }}
          >
            <div style={{ fontSize: "clamp(28px,4vw,40px)" }}>{terrain.icon}</div>
            <div>{terrain.name}</div>
            <div style={{ fontSize: "clamp(10px,1vw,11px)", color: "rgba(0,255,255,0.6)" }}>{terrain.desc}</div>
          </button>
        ))}
      </div>
    </div>
  );
}

function OperatorSelection({ onSelect, onBack }: { onSelect: (op: OperatorClass) => void; onBack: () => void }) {
  const roleStats: Record<OperatorClass, { aggression: number; mobility: number; sustain: number; utility: number }> = {
    assault: { aggression: 95, mobility: 75, sustain: 65, utility: 45 },
    medic: { aggression: 60, mobility: 70, sustain: 95, utility: 90 },
    scout: { aggression: 70, mobility: 100, sustain: 55, utility: 80 },
    tank: { aggression: 85, mobility: 45, sustain: 100, utility: 55 },
    sniper: { aggression: 90, mobility: 60, sustain: 50, utility: 70 },
    hacker: { aggression: 65, mobility: 80, sustain: 60, utility: 100 },
  };

  const statRows: Array<{ key: keyof (typeof roleStats)[OperatorClass]; label: string }> = [
    { key: "aggression", label: "DMG" },
    { key: "mobility", label: "MOB" },
    { key: "sustain", label: "SUR" },
    { key: "utility", label: "UTIL" },
  ];

  return (
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "clamp(18px,3vw,36px)", boxSizing: "border-box", gap: "clamp(14px,2vh,22px)", background: "radial-gradient(circle at 30% 20%, rgba(255,80,80,0.12) 0%, transparent 40%), radial-gradient(circle at 80% 80%, rgba(0,220,255,0.12) 0%, transparent 42%)" }}>
      <div style={{ width: "100%", maxWidth: 1160, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        <div style={{ textAlign: "left", minWidth: 0 }}>
        <div style={{ fontFamily: "'Orbitron',monospace", fontSize: "clamp(24px,4vw,40px)", color: "#f3fcff", letterSpacing: "0.25em", textShadow: "0 0 20px rgba(0,255,255,0.45)" }}>
          SELECT OPERATOR
        </div>
        <div style={{ marginTop: 4, fontFamily: "'Share Tech Mono', monospace", fontSize: "clamp(10px,1.1vw,12px)", letterSpacing: "0.2em", color: "rgba(255,255,255,0.6)" }}>
          BUILD YOUR STRIKE PROFILE
        </div>
        </div>
        <button onClick={onBack} style={{ padding: "10px 16px", background: "rgba(0,0,0,0.55)", border: "1px solid rgba(0,255,255,0.45)", color: "#00ffff", fontFamily: "'Orbitron',monospace", letterSpacing: "0.14em", cursor: "pointer" }}>
          BACK TO MISSIONS
        </button>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(clamp(190px,24vw,260px), 1fr))", gap: "clamp(14px,2vw,20px)", width: "100%", maxWidth: 1180, alignItems: "stretch" }}>
        {SELECTABLE_OPERATORS.map((key) => {
          const op = OPERATORS[key];
          return (
          <button
            key={key}
            onClick={() => onSelect(key)}
            style={{
              padding: "clamp(10px,1.5vh,14px)",
              minHeight: 420,
              background: `linear-gradient(160deg, rgba(8,12,20,0.98) 0%, rgba(${parseInt(op.color.slice(1, 3), 16)}, ${parseInt(op.color.slice(3, 5), 16)}, ${parseInt(op.color.slice(5, 7), 16)}, 0.22) 100%)`,
              border: `1px solid ${op.color}`,
              color: "#f7fcff",
              fontFamily: "'Orbitron',monospace",
              fontSize: "clamp(13px,1.6vw,15px)",
              letterSpacing: "0.1em",
              cursor: "pointer",
              transition: "all 0.25s",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 8,
              borderRadius: 8,
              overflow: "hidden",
              position: "relative",
              boxShadow: `0 0 0 1px rgba(255,255,255,0.05) inset, 0 18px 34px rgba(0,0,0,0.4)`,
            }}
            onMouseEnter={(e) => {
              const target = e.currentTarget;
              target.style.boxShadow = `0 14px 32px rgba(0,0,0,0.45), 0 0 28px ${op.color}`;
              target.style.transform = "translateY(-4px) scale(1.02)";
            }}
            onMouseLeave={(e) => {
              const target = e.currentTarget;
              target.style.boxShadow = "none";
              target.style.transform = "translateY(0) scale(1)";
            }}
          >
            <div style={{ position: "absolute", top: 8, left: 8, padding: "2px 7px", fontSize: 10, letterSpacing: "0.12em", border: `1px solid ${op.color}`, color: op.color, background: "rgba(0,0,0,0.55)" }}>
              {key.toUpperCase()}
            </div>
            {op.avatar && (
              <img
                src={op.avatar}
                alt={op.name}
                onError={(e) => {
                  const img = e.currentTarget;
                  img.onerror = null;
                  img.src = "/audio/sniper-fallback.svg";
                }}
                style={{ width: "100%", height: "170px", objectFit: "cover", borderRadius: 6, border: `1px solid ${op.color}`, boxShadow: `inset 0 0 24px rgba(0,0,0,0.45), 0 0 10px ${op.color}` }}
              />
            )}
            <div style={{ fontSize: "clamp(16px,2vw,18px)", fontWeight: "bold", color: op.color }}>{op.name}</div>
            <div style={{ fontSize: "clamp(10px,1vw,11px)", color: "rgba(255,255,255,0.82)", minHeight: 30 }}>{op.desc}</div>
            <div style={{ width: "100%", display: "grid", gap: 4, marginTop: 4 }}>
              {statRows.map((row) => {
                const value = roleStats[key][row.key];
                return (
                  <div key={`${key}-${row.key}`} style={{ display: "grid", gridTemplateColumns: "34px 1fr", alignItems: "center", gap: 6 }}>
                    <span style={{ fontSize: 9, color: "rgba(255,255,255,0.6)", letterSpacing: "0.1em" }}>{row.label}</span>
                    <div style={{ height: 4, background: "rgba(255,255,255,0.12)", borderRadius: 99, overflow: "hidden" }}>
                      <div style={{ width: `${value}%`, height: "100%", background: `linear-gradient(90deg, ${op.color}, #ffffff)` }} />
                    </div>
                  </div>
                );
              })}
            </div>
            <div style={{ marginTop: 6, fontSize: "clamp(9px,0.9vw,10px)", color: "rgba(255,255,255,0.65)", borderTop: "1px solid rgba(255,255,255,0.12)", paddingTop: 6 }}>
              PASSIVE: {op.passive}
            </div>
            <div style={{ marginTop: 4, fontSize: "clamp(9px,0.9vw,10px)", color: "rgba(173,220,255,0.85)" }}>
              {key === "assault" && "WEAPON: AKM | POWER: +20% damage"}
              {key === "tank" && "WEAPON: SPAS-12 | POWER: +armor, damage resist"}
              {key === "scout" && "WEAPON: MP5 | POWER: +movement speed"}
              {key === "medic" && "WEAPON: M416 | POWER: combat regen"}
            </div>
            <div style={{ marginTop: "auto", width: "100%", padding: "6px 0", borderTop: "1px solid rgba(255,255,255,0.12)", color: "#ffffff", fontSize: "clamp(10px,1vw,11px)", letterSpacing: "0.15em" }}>
              DEPLOY AS {op.name.toUpperCase()}
            </div>
          </button>
        );
        })}
      </div>
    </div>
  );
}

function BattlefieldCinematicOverlay() {
  return (
    <>
      <div
        style={{
          position: "absolute",
          inset: 0,
          pointerEvents: "none",
          background: "radial-gradient(circle at 20% 25%, rgba(255,110,60,0.2) 0%, transparent 36%), radial-gradient(circle at 75% 70%, rgba(0,160,255,0.16) 0%, transparent 38%)",
          mixBlendMode: "screen",
          animation: "pulse 6s ease-in-out infinite",
        }}
      />
      <div
        style={{
          position: "absolute",
          inset: 0,
          pointerEvents: "none",
          backgroundImage: "linear-gradient(115deg, rgba(255,255,255,0.08) 0%, transparent 35%, rgba(255,255,255,0.06) 70%, transparent 100%)",
          backgroundSize: "200% 200%",
          animation: "shimmerBattlefield 7s linear infinite",
          opacity: 0.28,
        }}
      />
      <div
        style={{
          position: "absolute",
          inset: 0,
          pointerEvents: "none",
          boxShadow: "inset 0 0 130px rgba(0,0,0,0.72)",
        }}
      />
    </>
  );
}

function GameHUD({ state, isPointerLocked, onExit, showTutorial, setShowTutorial }: { state: GameStateUpdate; isPointerLocked: boolean; onExit?: () => void; showTutorial: boolean; setShowTutorial: (v: boolean) => void }) {
  const previousAmmoRef = React.useRef(state.ammo.current);
  const previousKillsRef = React.useRef(state.kills);
  const [shotPulse, setShotPulse] = React.useState(0);
  const [targetFlash, setTargetFlash] = React.useState(0);
  const [killNotif, setKillNotif] = React.useState<{ text: string; key: number } | null>(null);
  const [killAnimation, setKillAnimation] = React.useState(0);

  React.useEffect(() => {
    if (state.ammo.current < previousAmmoRef.current) {
      setShotPulse(1);
      const timer = window.setTimeout(() => setShotPulse(0), 110);
      previousAmmoRef.current = state.ammo.current;
      return () => window.clearTimeout(timer);
    }
    previousAmmoRef.current = state.ammo.current;
    return;
  }, [state.ammo.current]);

  React.useEffect(() => {
    const anyEnemyShooting = state.enemies.some((enemy) => enemy.isShooting);
    if (anyEnemyShooting) {
      setTargetFlash(1);
      const timer = window.setTimeout(() => setTargetFlash(0), 180);
      return () => window.clearTimeout(timer);
    }
    return;
  }, [state.enemies]);

  React.useEffect(() => {
    if (state.kills > previousKillsRef.current) {
      setKillNotif({ text: "TERMINATED", key: Math.random() });
      setKillAnimation(1);
      const timer = window.setTimeout(() => setKillNotif(null), 1400);
      previousKillsRef.current = state.kills;
      return () => window.clearTimeout(timer);
    }
    previousKillsRef.current = state.kills;
  }, [state.kills]);

  const closestEnemyDistance = React.useMemo(() => {
    let minDistance = Infinity;
    for (const enemy of state.enemies) {
      const dx = enemy.pos.x - state.playerPos.x;
      const dz = enemy.pos.z - state.playerPos.z;
      const d = Math.hypot(dx, dz);
      if (d < minDistance) minDistance = d;
    }
    return Number.isFinite(minDistance) ? Math.round(minDistance) : null;
  }, [state.enemies, state.playerPos.x, state.playerPos.z]);

  const enemiesByDistance = React.useMemo(() => {
    return state.enemies
      .map((enemy) => {
        const d = Math.hypot(enemy.pos.x - state.playerPos.x, enemy.pos.z - state.playerPos.z);
        return { enemy, distance: Math.round(d) };
      })
      .sort((a, b) => a.distance - b.distance)
      .slice(0, 3);
  }, [state.enemies, state.playerPos.x, state.playerPos.z]);

  
  return (
    <div style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
      {!isPointerLocked && (
        <div style={{ position: "absolute", top: "50%", left: "50%", transform: "translate(-50%, -50%)", color: "#00ffff", fontFamily: "'Share Tech Mono',monospace", fontSize: "clamp(12px,2vw,16px)", textAlign: "center", animation: "pulse 1s infinite" }}>
          CLICK TO LOCK CURSOR & PLAY
        </div>
      )}

      {isPointerLocked && (
        <>
          <div style={{ position: "absolute", top: "50%", left: "50%", transform: "translate(-50%, -50%)", width: 14 + shotPulse * 6, height: 14 + shotPulse * 6, border: `2px solid ${targetFlash ? "#ff4d4d" : "#f3fbff"}`, borderRadius: "50%", boxShadow: targetFlash ? "0 0 20px rgba(255,77,77,0.85)" : "0 0 16px rgba(255,255,255,0.6)", transition: "all 0.08s linear" }} />
          <div style={{ position: "absolute", top: "calc(50% - 1px)", left: "calc(50% - 18px)", width: 11 + shotPulse * 3, height: 2, background: targetFlash ? "#ff4d4d" : "#ffffff", boxShadow: "0 0 8px rgba(255,255,255,0.8)", transition: "all 0.08s linear" }} />
          <div style={{ position: "absolute", top: "calc(50% - 1px)", left: "calc(50% + 7px)", width: 11 + shotPulse * 3, height: 2, background: targetFlash ? "#ff4d4d" : "#ffffff", boxShadow: "0 0 8px rgba(255,255,255,0.8)", transition: "all 0.08s linear" }} />
          <div style={{ position: "absolute", top: "calc(50% - 18px)", left: "calc(50% - 1px)", width: 2, height: 11 + shotPulse * 3, background: targetFlash ? "#ff4d4d" : "#ffffff", boxShadow: "0 0 8px rgba(255,255,255,0.8)", transition: "all 0.08s linear" }} />
          <div style={{ position: "absolute", top: "calc(50% + 7px)", left: "calc(50% - 1px)", width: 2, height: 11 + shotPulse * 3, background: targetFlash ? "#ff4d4d" : "#ffffff", boxShadow: "0 0 8px rgba(255,255,255,0.8)", transition: "all 0.08s linear" }} />
          {closestEnemyDistance !== null && (
            <div style={{ position: "absolute", top: "calc(50% + 36px)", left: "50%", transform: "translateX(-50%)", fontFamily: "'Share Tech Mono', monospace", fontSize: 10, letterSpacing: "0.15em", color: targetFlash ? "#ff8080" : "rgba(220,240,255,0.85)", textShadow: "0 0 8px rgba(0,0,0,0.8)", padding: "2px 6px", background: "rgba(0,0,0,0.35)", border: "1px solid rgba(180,220,255,0.35)" }}>
              TARGET RANGE: {closestEnemyDistance}m
            </div>
          )}
        </>
      )}
      
      {/* Kill Notification - TERMINATED */}
      {killNotif && (
        <div
          key={killNotif.key}
          style={{
            position: "absolute",
            top: "38%",
            left: "50%",
            fontSize: "clamp(48px,12vw,96px)",
            fontFamily: "'Impact', 'Arial Black', sans-serif",
            fontWeight: 900,
            color: "#ff1111",
            textShadow: `0 0 8px #000000, 0 0 30px rgba(255,20,20,${Math.max(0, 1 - killAnimation * 1.1)}), 0 0 60px rgba(255,50,50,${Math.max(0, 1 - killAnimation * 1.1)}), inset 0 0 20px rgba(0,0,0,0.8), -2px -2px 0 #000, 2px 2px 0 #000, -2px 2px 0 #000, 2px -2px 0 #000`,
            letterSpacing: "0.15em",
            opacity: Math.max(0, 1 - killAnimation * 0.9),
            pointerEvents: "none",
            animation: `killPop 1.4s cubic-bezier(0.22, 1, 0.36, 1) forwards`,
            textTransform: "uppercase",
            lineHeight: 0.9,
            transform: `translate(-50%, -50%) rotate(${(1 - killAnimation) * 0.8}deg) scale(${1.25 - killAnimation * 0.2})`
          }}
        >
          {killNotif.text}
        </div>
      )}
      
      {/* Instructions Overlay */}
      {showTutorial && (
        <div style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.95)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000, pointerEvents: "all" }}>
          <div style={{ background: "rgba(0,20,40,0.9)", border: "2px solid #00ffff", padding: "clamp(20px,3vw,40px)", maxWidth: "600px", borderRadius: "4px", color: "#00ffff", fontFamily: "'Share Tech Mono',monospace", fontSize: "clamp(12px,1.5vw,14px)", lineHeight: "1.8" }}>
            <div style={{ fontSize: "clamp(18px,2.5vw,24px)", fontFamily: "'Orbitron',monospace", marginBottom: "16px", textAlign: "center", color: "#ffff00" }}>HOW TO PLAY</div>
            <div style={{ marginBottom: "12px" }}><strong>MOVEMENT:</strong> W/A/S/D or Arrow Keys</div>
            <div style={{ marginBottom: "12px" }}><strong>SHOOT:</strong> Left Mouse Click (aim with Right Click)</div>
            <div style={{ marginBottom: "12px" }}><strong>RELOAD:</strong> R Key</div>
            <div style={{ marginBottom: "12px" }}><strong>JUMP:</strong> Space Bar</div>
            <div style={{ marginBottom: "12px" }}><strong>CROUCH:</strong> Ctrl or C</div>
            <div style={{ marginBottom: "12px" }}><strong>SPRINT:</strong> Shift + Movement</div>
            <div style={{ marginBottom: "12px" }}><strong>SHIELD:</strong> Q Key (toggle energy shield)</div>
            <div style={{ marginBottom: "12px" }}><strong>SWITCH WEAPON:</strong> Number Keys (1-9) or Mouse Wheel</div>
            <div style={{ marginBottom: "12px" }}><strong>PICKUP LOOT:</strong> F Key</div>
            <div style={{ marginBottom: "20px" }}><strong>OBJECTIVE:</strong> Be the last player standing! Avoid the shrinking zone and eliminate enemies.</div>
            <button onClick={() => setShowTutorial(false)} style={{ width: "100%", padding: "10px", background: "rgba(0,255,136,0.2)", border: "1px solid #00ff88", color: "#00ff88", fontFamily: "'Orbitron',monospace", cursor: "pointer", pointerEvents: "all" }}>CLOSE [ESC]</button>
          </div>
        </div>
      )}

      {/* Top HUD */}
      <div style={{ position: "absolute", top: 0, left: 0, right: 0, padding: "clamp(6px,1.2vw,12px)", display: "flex", justifyContent: "space-between", gap: "clamp(6px,1vw,14px)", flexWrap: "wrap" }}>
        <div style={{ minWidth: "clamp(60px,12vw,90px)" }}>
          <div style={{ fontSize: "clamp(8px,0.9vw,10px)", color: "rgba(0,255,255,0.5)", letterSpacing: "0.15em" }}>KILLS</div>
          <div style={{ fontSize: "clamp(16px,2.6vw,26px)", color: "#00ffff", fontFamily: "'Orbitron',monospace", fontWeight: 700 }}>{state.kills}</div>
        </div>
        <div style={{ textAlign: "center", flex: 1, minWidth: "clamp(100px, 20vw, 200px)" }}>
          <div style={{ fontSize: "clamp(8px,0.9vw,10px)", color: "rgba(0,255,255,0.5)", letterSpacing: "0.12em" }}>LV {state.level} · ZONE {state.zonePhase}</div>
          <div style={{ fontSize: "clamp(14px,2.2vw,20px)", color: "#00ffff", fontFamily: "'Orbitron',monospace" }}>{state.zoneTimeLeft}s</div>
          {!state.isInZone && (
            <div style={{ marginTop: 2, display: "inline-block", padding: "clamp(3px, 0.5vh, 4px) clamp(6px, 1vw, 8px)", border: "1px solid rgba(255,68,68,0.9)", background: "rgba(70,0,0,0.55)", color: "#ff5f5f", fontFamily: "'Orbitron',monospace", fontSize: "clamp(9px, 1.1vw, 11px)", letterSpacing: "0.06em", boxShadow: "0 0 12px rgba(255,60,60,0.45)" }}>
              RETURN: {Math.ceil(state.outOfZoneTimeLeft)}s
            </div>
          )}
        </div>
        <div style={{ textAlign: "right", minWidth: "clamp(60px,12vw,90px)" }}>
          <div style={{ fontSize: "clamp(8px,0.9vw,10px)", color: "rgba(0,255,255,0.5)", letterSpacing: "0.15em" }}>ALIVE</div>
          <div style={{ fontSize: "clamp(16px,2.6vw,26px)", color: "#ff4444", fontFamily: "'Orbitron',monospace", fontWeight: 700 }}>{state.aliveCount}</div>
        </div>
      </div>

      {/* Bottom HUD */}
      <div style={{ position: "absolute", bottom: 0, left: 0, right: 0, padding: "clamp(8px,1.5vw,14px)", background: "linear-gradient(to top, rgba(0,0,0,0.9) 0%, transparent 100%)", display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: "clamp(8px,1.2vw,16px)", flexWrap: "wrap" }}>
        <div style={{ display: "flex", flexDirection: "column", gap: "clamp(4px, 0.6vh, 6px)", minWidth: "clamp(100px, 15vw, 180px)" }}>
          <BarIndicator label="HP" value={state.health} max={100} color={state.health > 60 ? "#00ff44" : state.health > 30 ? "#ffaa00" : "#ff2200"} />
          <BarIndicator label="AR" value={state.armor} max={100} color="#4488ff" />
          <BarIndicator label="SHD" value={state.shield} max={Math.max(1, state.maxShield)} color={state.shieldActive ? "#00f6ff" : "#00a2ff"} />
          <div style={{ fontSize: "clamp(7px,0.85vw,10px)", color: state.shieldActive ? "#00f6ff" : "rgba(180,220,255,0.75)", letterSpacing: "0.1em" }}>
            SHIELD {state.shieldActive ? "ACTIVE" : state.shieldCooldown > 0 ? `COOL ${state.shieldCooldown.toFixed(1)}s` : "READY [Q]"}
          </div>
        </div>
        <div style={{ textAlign: "center", minWidth: "clamp(80px, 12vw, 140px)" }}>
          <div style={{ fontSize: "clamp(8px,0.9vw,10px)", color: "rgba(0,255,255,0.5)", letterSpacing: "0.15em" }}>WEAPON</div>
          <div style={{ fontSize: "clamp(11px,1.7vw,15px)", color: "#ffffff", fontFamily: "'Orbitron',monospace", fontWeight: 700 }}>{state.weaponName}</div>
          <div style={{ fontSize: "clamp(11px,1.7vw,15px)", color: "#ffffff", fontFamily: "'Orbitron',monospace" }}>{state.ammo.current} / {state.ammo.reserve}</div>
        </div>
        <Minimap state={state} />
      </div>

      {/* Score display */}
      <div style={{ position: "absolute", bottom: "clamp(120px, 18vh, 180px)", right: "clamp(8px,1.5vw,14px)", textAlign: "right" }}>
        <div style={{ fontSize: "clamp(9px,1.1vw,11px)", color: "rgba(0,255,255,0.5)", letterSpacing: "0.15em" }}>SCORE</div>
        <div style={{ fontSize: "clamp(18px,2.8vw,26px)", color: "#ffcc00", fontFamily: "'Orbitron',monospace", fontWeight: 700 }}>{state.score}</div>
      </div>

      <div style={{ position: "absolute", top: "clamp(68px,9.5vh,100px)", right: "clamp(8px,1.5vw,14px)", width: "clamp(160px,22vw,240px)", background: "rgba(0,0,0,0.65)", border: "1px solid rgba(255,80,80,0.55)", padding: "clamp(6px, 1vw, 8px)", pointerEvents: "none" }}>
        <div style={{ fontSize: "clamp(8px, 0.95vw, 10px)", letterSpacing: "0.12em", color: "#ff9d9d", marginBottom: 5 }}>ENEMY LIFELINES</div>
        {enemiesByDistance.length === 0 && <div style={{ fontSize: "10px", color: "rgba(255,255,255,0.55)" }}>No enemy in range</div>}
        {enemiesByDistance.map(({ enemy, distance }) => {
          const pct = Math.max(0, Math.min(100, (enemy.health / enemy.maxHealth) * 100));
          return (
            <div key={enemy.id} style={{ marginBottom: 6 }}>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: "10px", color: "#ffd4d4" }}>
                <span>{enemy.name}</span>
                <span>{distance}m</span>
              </div>
              <div style={{ height: 7, background: "rgba(255,255,255,0.14)", borderRadius: 3, overflow: "hidden" }}>
                <div style={{ width: `${pct}%`, height: "100%", background: enemy.isShooting ? "linear-gradient(90deg,#ff9b3d,#ffec8a)" : "linear-gradient(90deg,#ff3333,#ff8080)", transition: "width 0.08s linear" }} />
              </div>
            </div>
          );
        })}
      </div>
      
      {/* Control Buttons - Top Right */}
      <div style={{ position: "absolute", top: "clamp(6px,1.2vw,12px)", right: "clamp(6px,1.2vw,12px)", display: "flex", gap: "clamp(5px, 0.8vw, 8px)", pointerEvents: "all", zIndex: 100, flexWrap: "wrap", justifyContent: "flex-end", maxWidth: "60vw" }}>
        <button onClick={() => setShowTutorial(!showTutorial)} style={{ padding: "clamp(6px,0.9vw,8px) clamp(8px,1.4vw,10px)", background: "rgba(0,150,255,0.2)", border: "1px solid #00ccff", color: "#00ccff", fontFamily: "'Orbitron',monospace", fontSize: "clamp(9px, 0.9vw, 11px)", cursor: "pointer", borderRadius: "2px" }}>[ ? ]</button>
        {onExit && <button onClick={onExit} style={{ padding: "clamp(6px,0.9vw,8px) clamp(8px,1.4vw,10px)", background: "rgba(255,50,50,0.2)", border: "1px solid #ff3333", color: "#ff3333", fontFamily: "'Orbitron',monospace", fontSize: "clamp(9px, 0.9vw, 11px)", cursor: "pointer", borderRadius: "2px" }}>[ X ]</button>}
      </div>
    </div>
  );
}

function Minimap({ state }: { state: GameStateUpdate }) {
  const mapSize = 150;
  const worldSize = 1000; // World bounds are ±500, so total 1000 units
  const mapScale = worldSize / mapSize; // Scale factor: world units per pixel
  
  // Convert world coordinates to map coordinates (world ±500 → map 0-150)
  const playerX = ((state.playerPos.x + 500) / worldSize) * mapSize;
  const playerZ = ((state.playerPos.z + 500) / worldSize) * mapSize;
  const zoneX = ((state.zoneCenter.x + 500) / worldSize) * mapSize;
  const zoneZ = ((state.zoneCenter.z + 500) / worldSize) * mapSize;
  const zoneRadiusPx = (state.zoneRadius / worldSize) * mapSize;

  return (
    <div style={{ width: "clamp(90px,14vw,140px)", height: "clamp(90px,14vw,140px)", border: "2px solid rgba(0,255,255,0.5)", background: "rgba(0,0,0,0.9)", position: "relative", overflow: "hidden" }}>
      <div style={{ fontSize: "clamp(7px, 0.95vw, 10px)", color: "rgba(0,255,255,0.6)", position: "absolute", top: "clamp(2px, 0.5vh, 4px)", left: "clamp(2px, 0.5vw, 4px)", zIndex: 10 }}>MAP</div>
      
      {/* Zone circle */}
      <svg style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" }}>
        <circle cx={zoneX} cy={zoneZ} r={zoneRadiusPx} fill="none" stroke="#00ddff" strokeWidth="2" opacity="0.8" />
        <circle cx={zoneX} cy={zoneZ} r={zoneRadiusPx} fill="none" stroke="#0088ff" strokeWidth="1" opacity="0.4" />
      </svg>
      
      {/* Enemy markers */}
      {state.enemies.map((enemy, i) => {
        const ex = ((enemy.pos.x + 500) / worldSize) * mapSize;
        const ez = ((enemy.pos.z + 500) / worldSize) * mapSize;
        const color = enemy.isShooting ? "#ffcc55" : "#ff2222";
        const roleNames: Record<string, string> = { assault: "A", medic: "M", scout: "S", tank: "T", sniper: "N", hacker: "H" };
        return (
          <div
            key={i}
            style={{
              position: "absolute",
              left: `${ex}px`,
              top: `${ez}px`,
              width: 12,
              height: 12,
              background: color,
              border: enemy.isShooting ? "2px solid #ffe6a0" : "2px solid #ffffff",
              borderRadius: "50%",
              transform: "translate(-50%, -50%)",
              boxShadow: enemy.isShooting ? `0 0 20px ${color}, 0 0 30px rgba(255,160,0,0.8), inset 0 0 4px ${color}` : `0 0 12px ${color}, inset 0 0 4px ${color}`,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: "8px",
              fontWeight: "bold",
              color: "#000000",
              fontFamily: "monospace",
            }}
            title={`${enemy.name} (${enemy.operatorClass})`}
          >
            {roleNames[enemy.operatorClass] || "?"}
          </div>
        );
      })}
      
      {/* Player marker */}
      <div
        style={{
          position: "absolute",
          left: `${playerX}px`,
          top: `${playerZ}px`,
          width: 6,
          height: 6,
          background: "#00ffff",
          border: "2px solid #00ffff",
          borderRadius: "50%",
          transform: "translate(-50%, -50%)",
          boxShadow: "0 0 10px #00ffff",
        }}
      />
    </div>
  );
}

function BarIndicator({ label, value, max, color }: { label: string; value: number; max: number; color: string }) {
  const percent = (value / max) * 100;
  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: "clamp(8px,0.95vw,10px)", color: "rgba(220,245,255,0.88)", letterSpacing: "0.08em", marginBottom: "clamp(1px, 0.3vh, 3px)" }}>
        <span>{label}</span>
        <span style={{ color: "#ffffff", fontWeight: 700 }}>{Math.round(value)}</span>
      </div>
      <div style={{ width: "clamp(100px, 16vw, 160px)", height: "clamp(8px, 1.2vh, 10px)", background: "rgba(0,0,0,0.85)", border: "1px solid rgba(255,255,255,0.25)", overflow: "hidden", borderRadius: 2, boxShadow: "inset 0 0 4px rgba(0,0,0,0.7)" }}>
        <div style={{ width: `${percent}%`, height: "100%", background: `linear-gradient(90deg, ${color}, #ffffff)`, transition: "width 0.12s linear" }} />
      </div>
    </div>
  );
}

function ResultsScreen({ state, selectedLevel, bestLevelScore, onRestart }: { state: GameStateUpdate; selectedLevel: number; bestLevelScore: number; onRestart: () => void }) {
  const mins = Math.floor(state.matchTime / 60);
  const secs = state.matchTime % 60;

  return (
    <div style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.95)", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: "clamp(16px,3vh,24px)", ...SCANLINE_STYLE }}>
      <div style={{ fontFamily: "'Orbitron',monospace", fontSize: "clamp(28px,6vw,56px)", color: state.placement === 1 ? "#ffcc00" : "#ff2200", fontWeight: 900, letterSpacing: "0.1em" }}>
        {state.placement === 1 ? "VICTORY" : "YOU LOSE"}
      </div>
      <div style={{ fontSize: "clamp(11px,1.4vw,14px)", color: "rgba(255,255,255,0.82)", letterSpacing: "0.16em" }}>
        LEVEL REACHED: {state.level} {state.phase === "won" ? "(CLEARED)" : "(FAILED)"}
      </div>

      <div style={{ display: "flex", gap: "clamp(16px,3vw,32px)", flexWrap: "wrap", justifyContent: "center" }}>
        {[["STAGE", `L${selectedLevel}`], ["PLACEMENT", `#${state.placement}`], ["KILLS", state.kills], ["SURVIVED", `${mins}:${String(secs).padStart(2, "0")}`], ["SCORE", state.score], ["BEST L-SCORE", bestLevelScore]].map(([l, v]) => (
          <div key={l} style={{ textAlign: "center", border: "1px solid rgba(0,255,255,0.2)", padding: "clamp(10px,2vw,16px) clamp(16px,3vw,24px)" }}>
            <div style={{ fontSize: "clamp(10px,1.2vw,12px)", color: "rgba(0,255,255,0.4)", letterSpacing: "0.2em" }}>{l}</div>
            <div style={{ fontSize: "clamp(18px,3vw,28px)", color: "#00ffff", fontFamily: "'Orbitron',monospace", fontWeight: 700 }}>{v}</div>
          </div>
        ))}
      </div>

      <button
        onClick={onRestart}
        style={{
          marginTop: 12,
          padding: "clamp(12px,2vh,16px) clamp(28px,4vw,44px)",
          background: "rgba(0,255,136,0.1)",
          border: "1px solid rgba(0,255,136,0.5)",
          color: "#00ff88",
          fontFamily: "'Share Tech Mono',monospace",
          fontSize: "clamp(12px,1.5vw,15px)",
          letterSpacing: "0.3em",
          cursor: "pointer",
          transition: "all 0.15s",
        }}
        onMouseEnter={(e) => {
          (e.target as HTMLElement).style.background = "rgba(0,255,136,0.2)";
          (e.target as HTMLElement).style.borderColor = "rgba(0,255,136,0.9)";
        }}
        onMouseLeave={(e) => {
          (e.target as HTMLElement).style.background = "rgba(0,255,136,0.1)";
          (e.target as HTMLElement).style.borderColor = "rgba(0,255,136,0.5)";
        }}
      >
        [ RETURN TO BASE ]
      </button>
    </div>
  );
}
