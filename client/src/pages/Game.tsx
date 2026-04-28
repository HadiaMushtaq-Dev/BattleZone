import { useEffect, useRef, useState, useCallback } from "react";
import { BattleGame, GameStateUpdate, KillEntry } from "../game/BattleGame";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { getLoginUrl } from "@/const";

// ─── Scanline + Chromatic overlay CSS ────────────────────────────────────────
const SCANLINE_STYLE: React.CSSProperties = {
  backgroundImage: "repeating-linear-gradient(0deg, transparent, transparent 2px, rgba(0,0,0,0.08) 2px, rgba(0,0,0,0.08) 4px)",
  backgroundSize: "100% 4px",
};

// ─── Main Game Component ──────────────────────────────────────────────────────
export default function Game() {
  const { user, loading } = useAuth();
  const [screen, setScreen] = useState<"menu" | "playing" | "dead" | "won" | "instructions">("menu");
  const [gameState, setGameState] = useState<GameStateUpdate | null>(null);
  const [showInstructions, setShowInstructions] = useState(false);
  const [killNotif, setKillNotif] = useState<string | null>(null);
  const [damageDir, setDamageDir] = useState<number | null>(null);
  const [showInventory, setShowInventory] = useState(false);
  const [tacticalTip, setTacticalTip] = useState<string>("");
  const [tipTimer, setTipTimer] = useState(0);
  const [isPointerLocked, setIsPointerLocked] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<BattleGame | null>(null);
  const tipIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const statsQuery = trpc.player.getStats.useQuery(undefined, { enabled: !!user });
  const getTip = trpc.assistant.getTacticalTip.useMutation();

  // Start game
  const startGame = useCallback(() => {
    setScreen("playing");
  }, []);

  // Initialize game engine when canvas is ready
  useEffect(() => {
    if (screen !== "playing" || !canvasRef.current) return;
    if (gameRef.current) {
      gameRef.current.dispose();
      gameRef.current = null;
    }

    const canvas = canvasRef.current;
    const game = new BattleGame(canvas);
    gameRef.current = game;

    game.onUpdate((state) => {
      setGameState(state);
      if (state.phase === "dead") setScreen("dead");
      if (state.phase === "won") setScreen("won");
    });

    game.onKillEvent((entry: KillEntry) => {
      const msg = entry.headshot ? `💀 HEADSHOT! ${entry.victim}` : `✓ ELIMINATED ${entry.victim}`;
      setKillNotif(msg);
      setTimeout(() => setKillNotif(null), 2500);
    });

    game.onPointerLockEvent((locked) => {
      setIsPointerLocked(locked);
    });

    game.onDamageEvent(() => {
      setDamageDir(Math.random() * 360);
      setTimeout(() => setDamageDir(null), 500);
    });

    // Lock pointer on click
    canvas.addEventListener("click", () => {
      if (screen === "playing") canvas.requestPointerLock();
    });

    return () => {
      game.dispose();
      gameRef.current = null;
    };
  }, [screen]);

  // LLM tactical tips every 30 seconds
  useEffect(() => {
    if (screen !== "playing" || !user) return;
    tipIntervalRef.current = setInterval(async () => {
      if (!gameState) return;
      try {
        const result = await getTip.mutateAsync({
          matchContext: {
            health: gameState.health,
            armor: gameState.armor,
            kills: gameState.kills,
            aliveCount: gameState.aliveCount,
            zonePhase: gameState.zonePhase,
            equippedWeapon: gameState.weaponName,
            ammo: gameState.ammo.current,
          },
        });
        setTacticalTip(String(result.tip));
        setTipTimer(8);
      } catch {}
    }, 30000);
    return () => { if (tipIntervalRef.current) clearInterval(tipIntervalRef.current); };
  }, [screen, user]);

  // Tip timer countdown
  useEffect(() => {
    if (tipTimer <= 0) return;
    const t = setTimeout(() => setTipTimer(t => Math.max(0, t - 1)), 1000);
    return () => clearTimeout(t);
  }, [tipTimer]);

  // Keyboard: I for inventory, H for instructions
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === "KeyI") setShowInventory(v => !v);
      if (e.code === "KeyH") setShowInstructions(v => !v);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (loading) return <LoadingScreen />;

  return (
    <div style={{ width: "100vw", height: "100dvh", minHeight: "100vh", overflow: "hidden", background: "#000005", position: "relative", ...SCANLINE_STYLE }}>
      {/* ── MAIN MENU ── */}
      {screen === "menu" && (
        <MainMenu
          user={user}
          stats={statsQuery.data}
          onPlay={startGame}
          onInstructions={() => setShowInstructions(true)}
        />
      )}

      {/* ── GAME CANVAS ── */}
      {screen === "playing" && (
        <>
          <canvas
            ref={canvasRef}
            style={{ position: "absolute", top: 0, left: 0, width: "100%", height: "100%", display: "block", cursor: isPointerLocked ? "none" : "crosshair" }}
          />
          {gameState && (
            <GameHUD
              state={gameState}
              killNotif={killNotif}
              damageDir={damageDir}
              showInventory={showInventory}
              tacticalTip={tipTimer > 0 ? tacticalTip : ""}
              onToggleInventory={() => setShowInventory(v => !v)}
            />
          )}
          {/* Click to lock prompt */}
          {!isPointerLocked && (
            <div style={{
              position: "absolute", top: "50%", left: "50%", transform: "translate(-50%,-50%)",
              color: "rgba(0,255,255,0.8)", fontFamily: "'Share Tech Mono',monospace",
              fontSize: "clamp(12px,2vw,16px)", textAlign: "center", pointerEvents: "none",
              textShadow: "2px 0 0 rgba(255,0,255,0.5), -2px 0 0 rgba(0,255,255,0.5)",
            }}>
              [ CLICK TO LOCK CURSOR & PLAY ]<br />
              <span style={{ fontSize: "0.8em", opacity: 0.6 }}>Press H for controls</span>
            </div>
          )}
        </>
      )}

      {/* ── DEAD SCREEN ── */}
      {screen === "dead" && gameState && (
        <DeadScreen
          state={gameState}
          onRestart={() => { setGameState(null); setScreen("menu"); }}
        />
      )}

      {/* ── INSTRUCTIONS OVERLAY ── */}
      {showInstructions && (
        <InstructionsOverlay onClose={() => setShowInstructions(false)} />
      )}
    </div>
  );
}

// ─── Loading Screen ───────────────────────────────────────────────────────────
function LoadingScreen() {
  return (
    <div style={{ width: "100vw", height: "100vh", background: "#000005", display: "flex", alignItems: "center", justifyContent: "center", flexDirection: "column", ...SCANLINE_STYLE }}>
      <div style={{ fontFamily: "'Orbitron',monospace", fontSize: "clamp(20px,4vw,36px)", color: "#00ffff", textShadow: "3px 0 0 rgba(255,0,255,0.8), -3px 0 0 rgba(0,255,255,0.8)", letterSpacing: "0.2em" }}>BATTLEZONE</div>
      <div style={{ marginTop: 16, color: "rgba(0,255,255,0.5)", fontFamily: "'Share Tech Mono',monospace", fontSize: "clamp(10px,1.5vw,13px)", letterSpacing: "0.3em", animation: "pulse 1s infinite" }}>INITIALIZING...</div>
    </div>
  );
}

// ─── Boot sequence lines (outside component to avoid stale closure) ────────────
const BOOT_SEQUENCE = [
  "SYS://BATTLE_ROYALE_v2.0.77",
  "ERROR_CODE: 0xDEAD",
  "LOADING TERRAIN DATA..........OK",
  "SPAWNING HOSTILE UNITS........OK",
  "INITIALIZING WEAPONS..........OK",
  "CALIBRATING SAFE ZONE.........OK",
  "NETWORK PROTOCOL..............OK",
  "ALL SYSTEMS NOMINAL",
  ">>> READY FOR DEPLOYMENT <<<",
];

// ─── Main Menu ────────────────────────────────────────────────────────────────
function MainMenu({ user, stats, onPlay, onInstructions }: { user: any; stats: any; onPlay: () => void; onInstructions: () => void }) {
  const [bootDone, setBootDone] = useState(false);
  const [bootLines, setBootLines] = useState<string[]>([]);

  useEffect(() => {
    let i = 0;
    const interval = setInterval(() => {
      if (i < BOOT_SEQUENCE.length) {
        setBootLines(prev => [...prev, BOOT_SEQUENCE[i]]);
        i++;
      } else {
        clearInterval(interval);
        setTimeout(() => setBootDone(true), 400);
      }
    }, 200);
    return () => clearInterval(interval);
  }, []);

  const rank = stats ? getRank(stats.level ?? 1) : "Bronze";
  const kills = stats?.totalKills ?? 0;
  const wins = stats?.totalWins ?? 0;
  const level = stats?.level ?? 1;

  return (
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "clamp(12px,3vw,40px)", boxSizing: "border-box", ...SCANLINE_STYLE }}>
      {/* Boot sequence */}
      {!bootDone && (
        <div style={{ position: "absolute", inset: 0, background: "#000005", display: "flex", flexDirection: "column", justifyContent: "center", padding: "clamp(20px,5vw,60px)", fontFamily: "'Share Tech Mono',monospace", fontSize: "clamp(9px,1.2vw,13px)", color: "rgba(0,255,255,0.7)", lineHeight: 1.8 }}>
          {bootLines.map((line, i) => (
            <div key={i} style={{ animation: "fadeInUp 0.3s ease" }}>
              {(line ?? "").startsWith("ERROR") ? <span style={{ color: "#ff4444" }}>{line}</span> : (line ?? "").startsWith(">>>") ? <span style={{ color: "#00ff88", fontWeight: "bold" }}>{line}</span> : line}
            </div>
          ))}
          <div style={{ marginTop: 8, animation: "blink 0.8s infinite" }}>█</div>
        </div>
      )}

      {bootDone && (
        <div style={{ width: "100%", maxWidth: 600, display: "flex", flexDirection: "column", alignItems: "center", gap: "clamp(12px,2vh,24px)", animation: "fadeInUp 0.5s ease" }}>
          {/* Error code header */}
          <div style={{ fontFamily: "'Share Tech Mono',monospace", fontSize: "clamp(8px,1vw,11px)", color: "rgba(0,255,255,0.4)", letterSpacing: "0.3em", textAlign: "center" }}>
            SYS://BATTLE_ROYALE_v2.0.77 · ERROR_CODE: 0xDEAD
          </div>

          {/* Title */}
          <div style={{ textAlign: "center" }}>
            <h1 style={{
              fontFamily: "'Orbitron',monospace", fontSize: "clamp(32px,7vw,80px)", fontWeight: 900,
              color: "#ffffff", margin: 0, letterSpacing: "0.1em",
              textShadow: "3px 0 0 rgba(255,0,255,0.8), -3px 0 0 rgba(0,255,255,0.8), 0 0 40px rgba(255,255,255,0.2)",
            }}>BATTLEZONE</h1>
            <div style={{ fontFamily: "'Share Tech Mono',monospace", fontSize: "clamp(10px,1.5vw,14px)", color: "rgba(0,255,255,0.6)", letterSpacing: "0.5em", marginTop: 4 }}>
              L A S T &nbsp; S I G N A L &nbsp; P R O T O C O L
            </div>
          </div>

          {/* Divider */}
          <div style={{ width: "100%", height: 1, background: "linear-gradient(90deg, transparent, rgba(0,255,255,0.4), transparent)" }} />

          {/* Stats row */}
          {user && (
            <div style={{ display: "flex", gap: "clamp(8px,2vw,20px)", flexWrap: "wrap", justifyContent: "center" }}>
              {[["RANK", rank], ["KILLS", kills], ["WINS", wins], ["LEVEL", level]].map(([label, val]) => (
                <div key={label} style={{
                  border: "1px solid rgba(0,255,255,0.2)", padding: "clamp(6px,1.5vw,12px) clamp(10px,2vw,20px)",
                  textAlign: "center", minWidth: "clamp(60px,10vw,100px)",
                  position: "relative",
                }}>
                  <div style={{ fontFamily: "'Share Tech Mono',monospace", fontSize: "clamp(8px,1vw,10px)", color: "rgba(0,255,255,0.5)", letterSpacing: "0.2em" }}>{label}</div>
                  <div style={{ fontFamily: "'Orbitron',monospace", fontSize: "clamp(14px,2.5vw,22px)", color: "#00ffff", fontWeight: 700, marginTop: 2 }}>{val}</div>
                  {/* Corner brackets */}
                  <div style={{ position: "absolute", top: -1, left: -1, width: 6, height: 6, borderTop: "2px solid #00ffff", borderLeft: "2px solid #00ffff" }} />
                  <div style={{ position: "absolute", bottom: -1, right: -1, width: 6, height: 6, borderBottom: "2px solid #00ffff", borderRight: "2px solid #00ffff" }} />
                </div>
              ))}
            </div>
          )}

          {/* Buttons */}
          <div style={{ display: "flex", flexDirection: "column", gap: "clamp(8px,1.5vh,14px)", width: "100%", maxWidth: 320 }}>
            <MenuButton onClick={onPlay} primary>[ DEPLOY ]</MenuButton>
            <MenuButton onClick={onInstructions}>[ HOW TO PLAY ]</MenuButton>
            {!user && (
              <MenuButton onClick={() => window.location.href = getLoginUrl()}>[ LOGIN / REGISTER ]</MenuButton>
            )}
          </div>

          {/* Footer */}
          <div style={{ display: "flex", gap: "clamp(12px,3vw,30px)", flexWrap: "wrap", justifyContent: "center", fontFamily: "'Share Tech Mono',monospace", fontSize: "clamp(8px,0.9vw,10px)", color: "rgba(0,255,255,0.3)", letterSpacing: "0.2em" }}>
            {["SYS_STATUS: ONLINE", "NETWORK: STABLE", `PLAYERS: ${Math.floor(Math.random() * 50) + 10}`, "BUILD: #077.23.23"].map(t => (
              <span key={t}>{t}</span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function MenuButton({ children, onClick, primary }: { children: React.ReactNode; onClick: () => void; primary?: boolean }) {
  const [hovered, setHovered] = useState(false);
  return (
    <button
      onClick={onClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        width: "100%", padding: "clamp(10px,1.5vh,16px)",
        background: primary ? (hovered ? "rgba(0,255,255,0.15)" : "rgba(0,255,255,0.08)") : (hovered ? "rgba(255,255,255,0.05)" : "transparent"),
        border: `1px solid ${primary ? (hovered ? "rgba(0,255,255,0.9)" : "rgba(0,255,255,0.5)") : (hovered ? "rgba(255,255,255,0.4)" : "rgba(255,255,255,0.15)")}`,
        color: primary ? (hovered ? "#00ffff" : "rgba(0,255,255,0.8)") : (hovered ? "#ffffff" : "rgba(255,255,255,0.6)"),
        fontFamily: "'Share Tech Mono',monospace",
        fontSize: "clamp(11px,1.5vw,15px)", letterSpacing: "0.3em",
        cursor: "pointer", transition: "all 0.15s ease",
        boxShadow: hovered ? `0 0 20px ${primary ? "rgba(0,255,255,0.2)" : "rgba(255,255,255,0.05)"}` : "none",
        textShadow: hovered && primary ? "2px 0 0 rgba(255,0,255,0.5), -2px 0 0 rgba(0,255,255,0.5)" : "none",
      }}
    >
      {children}
    </button>
  );
}

// ─── Game HUD ─────────────────────────────────────────────────────────────────
function GameHUD({ state, killNotif, damageDir, showInventory, tacticalTip, onToggleInventory }: {
  state: GameStateUpdate;
  killNotif: string | null;
  damageDir: number | null;
  showInventory: boolean;
  tacticalTip: string;
  onToggleInventory: () => void;
}) {
  const isOutsideZone = !state.isInZone;

  return (
    <div style={{ position: "absolute", inset: 0, pointerEvents: "none", fontFamily: "'Share Tech Mono',monospace" }}>

      {/* ── DAMAGE FLASH ── */}
      {state.damageFlash > 0 && (
        <div style={{
          position: "absolute", inset: 0,
          background: `rgba(255,0,0,${state.damageFlash * 0.35})`,
          pointerEvents: "none", zIndex: 10,
          boxShadow: `inset 0 0 ${state.damageFlash * 80}px rgba(255,0,0,0.5)`,
        }} />
      )}

      {/* ── ZONE DAMAGE OVERLAY ── */}
      {isOutsideZone && (
        <div style={{
          position: "absolute", inset: 0,
          boxShadow: "inset 0 0 60px rgba(0,136,255,0.4)",
          border: "3px solid rgba(0,136,255,0.6)",
          animation: "zoneWarn 1s infinite",
          pointerEvents: "none", zIndex: 9,
        }} />
      )}

      {/* ── CROSSHAIR ── */}
      <div style={{ position: "absolute", top: "50%", left: "50%", transform: "translate(-50%,-50%)", zIndex: 5 }}>
        <svg width="24" height="24" viewBox="0 0 24 24" style={{ filter: "drop-shadow(0 0 3px rgba(0,255,255,0.8))" }}>
          <line x1="12" y1="2" x2="12" y2="8" stroke="#00ffff" strokeWidth="1.5" />
          <line x1="12" y1="16" x2="12" y2="22" stroke="#00ffff" strokeWidth="1.5" />
          <line x1="2" y1="12" x2="8" y2="12" stroke="#00ffff" strokeWidth="1.5" />
          <line x1="16" y1="12" x2="22" y2="12" stroke="#00ffff" strokeWidth="1.5" />
          <circle cx="12" cy="12" r="1.5" fill="#00ffff" />
        </svg>
      </div>

      {/* ── BOTTOM HUD ── */}
      <div style={{
        position: "absolute", bottom: 0, left: 0, right: 0,
        padding: "clamp(8px,1.5vw,16px)",
        paddingBottom: "max(clamp(8px,1.5vw,16px), env(safe-area-inset-bottom, 0px))",
        background: "linear-gradient(to top, rgba(0,0,0,0.9) 0%, transparent 100%)",
        display: "flex", alignItems: "flex-end", justifyContent: "space-between",
        gap: "clamp(8px,2vw,20px)", flexWrap: "wrap",
        boxSizing: "border-box",
      }}>
        {/* Health + Armor */}
        <div style={{ display: "flex", flexDirection: "column", gap: 6, minWidth: "clamp(140px,20vw,220px)" }}>
          <BarIndicator label="HP" value={state.health} max={100} color={state.health > 60 ? "#00ff44" : state.health > 30 ? "#ffaa00" : "#ff2200"} />
          <BarIndicator label="AR" value={state.armor} max={100} color="#4488ff" />
        </div>

        {/* Weapon + Ammo */}
        <div style={{ textAlign: "center" }}>
          <div style={{ fontSize: "clamp(8px,1vw,11px)", color: "rgba(0,255,255,0.5)", letterSpacing: "0.3em" }}>WEAPON</div>
          <div style={{ fontSize: "clamp(14px,2.5vw,22px)", color: "#ffffff", fontFamily: "'Orbitron',monospace", fontWeight: 700, textShadow: "2px 0 0 rgba(255,0,255,0.6), -2px 0 0 rgba(0,255,255,0.6)" }}>
            {state.weaponName}
          </div>
          <div style={{ fontSize: "clamp(16px,3vw,28px)", color: state.ammo.isReloading ? "#ffaa00" : "#ffffff", fontFamily: "'Orbitron',monospace" }}>
            {state.ammo.isReloading ? "RELOADING..." : `${state.ammo.current} / ${state.ammo.reserve}`}
          </div>
        </div>

        {/* Minimap */}
        <Minimap state={state} />
      </div>

      {/* ── TOP HUD ── */}
      <div style={{
        position: "absolute", top: 0, left: 0, right: 0,
        padding: "clamp(6px,1vw,12px) clamp(8px,1.5vw,16px)",
        background: "linear-gradient(to bottom, rgba(0,0,0,0.8) 0%, transparent 100%)",
        display: "flex", alignItems: "flex-start", justifyContent: "space-between",
        gap: 8,
      }}>
        {/* Kills */}
        <div style={{ textAlign: "left" }}>
          <div style={{ fontSize: "clamp(8px,0.9vw,10px)", color: "rgba(0,255,255,0.5)", letterSpacing: "0.2em" }}>KILLS</div>
          <div style={{ fontSize: "clamp(18px,3vw,32px)", color: "#00ffff", fontFamily: "'Orbitron',monospace", fontWeight: 700 }}>{state.kills}</div>
        </div>

        {/* Zone info */}
        <div style={{ textAlign: "center", flex: 1 }}>
          <div style={{ fontSize: "clamp(8px,0.9vw,10px)", color: isOutsideZone ? "#4488ff" : "rgba(0,255,255,0.4)", letterSpacing: "0.2em", animation: isOutsideZone ? "pulse 0.5s infinite" : "none" }}>
            {isOutsideZone ? "⚠ OUTSIDE SAFE ZONE — TAKING DAMAGE" : `ZONE ${state.zonePhase} · ${state.zoneTimeLeft}s`}
          </div>
          <div style={{ width: "100%", maxWidth: 200, margin: "4px auto 0", height: 3, background: "rgba(0,136,255,0.2)", borderRadius: 2 }}>
            <div style={{ height: "100%", background: "#0088ff", width: `${(state.zoneTimeLeft / 90) * 100}%`, transition: "width 1s linear", borderRadius: 2 }} />
          </div>
        </div>

        {/* Alive count */}
        <div style={{ textAlign: "right" }}>
          <div style={{ fontSize: "clamp(8px,0.9vw,10px)", color: "rgba(0,255,255,0.5)", letterSpacing: "0.2em" }}>ALIVE</div>
          <div style={{ fontSize: "clamp(18px,3vw,32px)", color: "#ff4444", fontFamily: "'Orbitron',monospace", fontWeight: 700 }}>{state.aliveCount}</div>
        </div>
      </div>

      {/* ── KILL FEED ── */}
      <div style={{ position: "absolute", top: "clamp(50px,8vh,80px)", right: "clamp(8px,1.5vw,16px)", display: "flex", flexDirection: "column", gap: 4 }}>
        {state.killFeed.map((entry, i) => (
          <div key={i} style={{
            background: "rgba(0,0,0,0.75)", border: "1px solid rgba(255,68,68,0.3)",
            padding: "4px 10px", fontSize: "clamp(9px,1vw,12px)", color: "#ff8888",
            animation: "slideIn 0.3s ease", whiteSpace: "nowrap",
            textShadow: "1px 0 0 rgba(255,0,0,0.5)",
          }}>
            <span style={{ color: "#ff4444" }}>{entry.killer}</span>
            <span style={{ color: "rgba(255,255,255,0.4)", margin: "0 6px" }}>{entry.headshot ? "☠ HEADSHOT" : "✕"}</span>
            <span style={{ color: "rgba(255,255,255,0.7)" }}>{entry.victim}</span>
          </div>
        ))}
      </div>

      {/* ── KILL NOTIFICATION ── */}
      {killNotif && (
        <div style={{
          position: "absolute", top: "35%", left: "50%", transform: "translateX(-50%)",
          background: "rgba(0,0,0,0.85)", border: "1px solid rgba(0,255,136,0.5)",
          padding: "clamp(8px,1.5vw,14px) clamp(16px,3vw,28px)",
          color: "#00ff88", fontFamily: "'Orbitron',monospace",
          fontSize: "clamp(12px,2vw,18px)", letterSpacing: "0.2em",
          animation: "fadeInUp 0.3s ease",
          textShadow: "2px 0 0 rgba(255,0,255,0.5), -2px 0 0 rgba(0,255,255,0.5)",
        }}>
          {killNotif}
        </div>
      )}

      {/* ── DAMAGE DIRECTION INDICATOR ── */}
      {damageDir !== null && (
        <div style={{
          position: "absolute", top: "50%", left: "50%",
          width: 120, height: 120,
          transform: "translate(-50%,-50%)",
          pointerEvents: "none",
        }}>
          <div style={{
            position: "absolute", top: 0, left: "50%", transform: `translateX(-50%) rotate(${damageDir}deg)`,
            transformOrigin: "bottom center", width: 4, height: 60,
            background: "linear-gradient(to top, rgba(255,0,0,0.8), transparent)",
            borderRadius: 2,
          }} />
        </div>
      )}

      {/* ── NEARBY LOOT ── */}
      {state.nearbyLoot.length > 0 && (
        <div style={{
          position: "absolute", bottom: "clamp(80px,12vh,120px)", left: "50%", transform: "translateX(-50%)",
          display: "flex", flexDirection: "column", alignItems: "center", gap: 4,
        }}>
          {state.nearbyLoot.slice(0, 3).map(loot => (
            <div key={loot.id} style={{
              background: "rgba(0,0,0,0.8)", border: "1px solid rgba(0,255,255,0.4)",
              padding: "4px 14px", fontSize: "clamp(9px,1vw,12px)", color: "#00ffff",
              letterSpacing: "0.15em",
            }}>
              [F] PICK UP {loot.name.toUpperCase()} ({loot.distance}m)
            </div>
          ))}
        </div>
      )}

      {/* ── ZONE WARNING ── */}
      {isOutsideZone && (
        <div style={{
          position: "absolute", top: "clamp(50px,8vh,80px)", left: "50%", transform: "translateX(-50%)",
          background: "rgba(0,0,0,0.85)", border: "1px solid rgba(0,136,255,0.6)",
          padding: "6px 20px", color: "#4488ff",
          fontSize: "clamp(10px,1.2vw,13px)", letterSpacing: "0.2em",
          animation: "pulse 0.8s infinite",
        }}>
          ⚠ GET TO SAFE ZONE — TAKING DAMAGE
        </div>
      )}

      {/* ── TACTICAL TIP ── */}
      {tacticalTip && (
        <div style={{
          position: "absolute", bottom: "clamp(100px,15vh,140px)", left: "clamp(8px,2vw,20px)",
          maxWidth: "clamp(200px,30vw,320px)",
          background: "rgba(0,0,0,0.85)", border: "1px solid rgba(0,255,255,0.3)",
          padding: "clamp(8px,1.5vw,12px)",
          animation: "fadeInUp 0.4s ease",
        }}>
          <div style={{ fontSize: "clamp(8px,0.9vw,10px)", color: "rgba(0,255,255,0.5)", letterSpacing: "0.3em", marginBottom: 4 }}>AI TACTICAL TIP</div>
          <div style={{ fontSize: "clamp(10px,1.1vw,12px)", color: "rgba(255,255,255,0.8)", lineHeight: 1.5 }}>{tacticalTip}</div>
        </div>
      )}

      {/* ── CONTROLS HINT ── */}
      <div style={{
        position: "absolute", bottom: "clamp(8px,1.5vw,16px)", left: "50%", transform: "translateX(-50%)",
        fontSize: "clamp(8px,0.9vw,10px)", color: "rgba(0,255,255,0.25)", letterSpacing: "0.2em",
        whiteSpace: "nowrap",
      }}>
        WASD:MOVE · MOUSE:AIM · LMB:SHOOT · R:RELOAD · F:LOOT · H:HELP · ESC:UNLOCK
      </div>

      {/* ── INVENTORY ── */}
      {showInventory && (
        <div style={{
          position: "absolute", top: "50%", left: "50%", transform: "translate(-50%,-50%)",
          background: "rgba(0,0,0,0.92)", border: "1px solid rgba(0,255,255,0.3)",
          padding: "clamp(16px,3vw,28px)", minWidth: "clamp(260px,40vw,400px)",
          pointerEvents: "all",
        }}>
          <div style={{ fontFamily: "'Orbitron',monospace", fontSize: "clamp(12px,2vw,18px)", color: "#00ffff", marginBottom: 16, textShadow: "2px 0 0 rgba(255,0,255,0.5)" }}>
            INVENTORY [I]
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            {[
              { label: "PRIMARY", value: state.weaponName, color: "#00ffff" },
              { label: "AMMO", value: `${state.ammo.current} + ${state.ammo.reserve}`, color: "#ffcc00" },
              { label: "HEALTH", value: `${state.health}/100`, color: "#00ff44" },
              { label: "ARMOR", value: `${state.armor}/100`, color: "#4488ff" },
              { label: "KILLS", value: String(state.kills), color: "#ff4444" },
              { label: "ALIVE", value: String(state.aliveCount), color: "#ff8800" },
            ].map(item => (
              <div key={item.label} style={{ border: "1px solid rgba(0,255,255,0.15)", padding: "8px 12px" }}>
                <div style={{ fontSize: "clamp(8px,0.9vw,10px)", color: "rgba(0,255,255,0.4)", letterSpacing: "0.2em" }}>{item.label}</div>
                <div style={{ fontSize: "clamp(13px,1.8vw,16px)", color: item.color, fontFamily: "'Orbitron',monospace", marginTop: 2 }}>{item.value}</div>
              </div>
            ))}
          </div>
          <div style={{ marginTop: 12, fontSize: "clamp(9px,1vw,11px)", color: "rgba(0,255,255,0.3)", textAlign: "center" }}>Press I to close</div>
        </div>
      )}
    </div>
  );
}

// ─── Bar Indicator ────────────────────────────────────────────────────────────
function BarIndicator({ label, value, max, color }: { label: string; value: number; max: number; color: string }) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 2 }}>
        <span style={{ fontSize: "clamp(8px,0.9vw,10px)", color: "rgba(0,255,255,0.5)", letterSpacing: "0.2em" }}>{label}</span>
        <span style={{ fontSize: "clamp(10px,1.1vw,12px)", color, fontFamily: "'Orbitron',monospace" }}>{value}</span>
      </div>
      <div style={{ height: "clamp(4px,0.6vw,6px)", background: "rgba(255,255,255,0.1)", borderRadius: 1, overflow: "hidden" }}>
        <div style={{ height: "100%", width: `${pct}%`, background: color, transition: "width 0.2s ease, background 0.3s ease", boxShadow: `0 0 6px ${color}` }} />
      </div>
    </div>
  );
}

// ─── Minimap ──────────────────────────────────────────────────────────────────
function Minimap({ state }: { state: GameStateUpdate }) {
  const size = 120;
  const mapScale = size / 1000;
  const cx = size / 2 + state.playerPos.x * mapScale;
  const cz = size / 2 + state.playerPos.z * mapScale;
  const zoneCx = size / 2 + state.zoneCenter.x * mapScale;
  const zoneCz = size / 2 + state.zoneCenter.z * mapScale;
  const zoneR = state.zoneRadius * mapScale;

  return (
    <div style={{ position: "relative", width: size, height: size, flexShrink: 0 }}>
      <svg width={size} height={size} style={{ border: "1px solid rgba(0,255,255,0.3)", background: "rgba(0,0,0,0.7)", display: "block" }}>
        {/* Zone circle */}
        <circle cx={zoneCx} cy={zoneCz} r={Math.max(1, zoneR)} fill="none" stroke="rgba(0,136,255,0.5)" strokeWidth="1.5" />
        <circle cx={zoneCx} cy={zoneCz} r={Math.max(1, zoneR)} fill="rgba(0,136,255,0.05)" />
        {/* Enemies */}
        {state.enemies.slice(0, 20).map(e => {
          const ex = size / 2 + e.pos.x * mapScale;
          const ez = size / 2 + e.pos.z * mapScale;
          return <circle key={e.id} cx={ex} cy={ez} r={2.5} fill={e.isShooting ? "#ff8800" : "#ff3333"} />;
        })}
        {/* Player */}
        <circle cx={cx} cy={cz} r={4} fill="#00ffff" />
        <circle cx={cx} cy={cz} r={4} fill="none" stroke="#00ffff" strokeWidth="1" opacity={0.5} />
      </svg>
      <div style={{ position: "absolute", top: 2, left: 4, fontSize: 8, color: "rgba(0,255,255,0.4)", fontFamily: "'Share Tech Mono',monospace", letterSpacing: "0.1em" }}>MAP</div>
    </div>
  );
}

// ─── Dead Screen ──────────────────────────────────────────────────────────────
function DeadScreen({ state, onRestart }: { state: GameStateUpdate; onRestart: () => void }) {
  const mins = Math.floor(state.matchTime / 60);
  const secs = state.matchTime % 60;
  return (
    <div style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.92)", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: "clamp(12px,2vh,20px)", ...SCANLINE_STYLE }}>
      <div style={{ fontFamily: "'Orbitron',monospace", fontSize: "clamp(28px,6vw,64px)", color: "#ff2200", fontWeight: 900, textShadow: "3px 0 0 rgba(255,0,255,0.8), -3px 0 0 rgba(0,255,255,0.8)", letterSpacing: "0.1em" }}>
        YOU DIED
      </div>
      <div style={{ fontFamily: "'Share Tech Mono',monospace", fontSize: "clamp(9px,1.2vw,13px)", color: "rgba(0,255,255,0.5)", letterSpacing: "0.3em" }}>
        SIGNAL LOST — OPERATOR DOWN
      </div>
      <div style={{ display: "flex", gap: "clamp(12px,3vw,30px)", flexWrap: "wrap", justifyContent: "center", marginTop: 8 }}>
        {[["KILLS", state.kills], ["SURVIVED", `${mins}:${String(secs).padStart(2,"0")}`], ["PLACEMENT", `#${state.placement}`]].map(([l, v]) => (
          <div key={l} style={{ textAlign: "center", border: "1px solid rgba(0,255,255,0.2)", padding: "clamp(8px,1.5vw,14px) clamp(14px,2.5vw,24px)" }}>
            <div style={{ fontSize: "clamp(8px,0.9vw,10px)", color: "rgba(0,255,255,0.4)", letterSpacing: "0.2em" }}>{l}</div>
            <div style={{ fontSize: "clamp(18px,3vw,28px)", color: "#00ffff", fontFamily: "'Orbitron',monospace", fontWeight: 700 }}>{v}</div>
          </div>
        ))}
      </div>
      <button
        onClick={onRestart}
        style={{
          marginTop: 12, padding: "clamp(10px,1.5vh,14px) clamp(24px,4vw,40px)",
          background: "rgba(255,34,0,0.1)", border: "1px solid rgba(255,34,0,0.5)",
          color: "#ff4444", fontFamily: "'Share Tech Mono',monospace",
          fontSize: "clamp(11px,1.5vw,15px)", letterSpacing: "0.3em", cursor: "pointer",
          transition: "all 0.15s",
        }}
        onMouseEnter={e => { (e.target as HTMLElement).style.background = "rgba(255,34,0,0.2)"; (e.target as HTMLElement).style.borderColor = "rgba(255,34,0,0.9)"; }}
        onMouseLeave={e => { (e.target as HTMLElement).style.background = "rgba(255,34,0,0.1)"; (e.target as HTMLElement).style.borderColor = "rgba(255,34,0,0.5)"; }}
      >
        [ RETURN TO BASE ]
      </button>
    </div>
  );
}

// ─── Instructions Overlay ─────────────────────────────────────────────────────
function InstructionsOverlay({ onClose }: { onClose: () => void }) {
  const sections = [
    {
      title: "MOVEMENT",
      items: [
        ["W / A / S / D", "Move forward / left / backward / right"],
        ["SHIFT + W", "Sprint (faster movement)"],
        ["CTRL or C", "Crouch (lower profile, quieter)"],
        ["SPACE", "Jump"],
        ["MOUSE", "Look around / aim"],
      ],
    },
    {
      title: "COMBAT",
      items: [
        ["LEFT CLICK", "Shoot (click canvas first to lock cursor)"],
        ["RIGHT CLICK", "Aim down sights (zoom in)"],
        ["R", "Reload weapon"],
        ["1–6", "Switch weapons (M416, AKM, UMP45, S686, AWM, Pistol)"],
        ["SCROLL WHEEL", "Cycle weapons"],
      ],
    },
    {
      title: "INTERACTION",
      items: [
        ["F", "Pick up nearby loot (ammo, health, armor, weapons)"],
        ["I", "Toggle inventory panel"],
        ["H", "Toggle this help screen"],
        ["ESC", "Unlock cursor / pause"],
      ],
    },
    {
      title: "GAME MECHANICS",
      items: [
        ["SAFE ZONE", "Blue circle shrinks over time — stay inside or take damage"],
        ["HEALTH", "Drops when hit by enemies or zone. Pick up Med Kits to heal"],
        ["ARMOR", "Absorbs 40% of incoming damage. Pick up vests/helmets"],
        ["LOOT", "Rotating glowing boxes on the ground — walk near and press F"],
        ["ENEMIES", "15 AI bots spawn around the map — they patrol, chase, and shoot"],
        ["WIN CONDITION", "Be the last player/bot standing"],
      ],
    },
    {
      title: "HUD GUIDE",
      items: [
        ["TOP LEFT", "Kill count"],
        ["TOP CENTER", "Zone phase and timer"],
        ["TOP RIGHT", "Players alive"],
        ["BOTTOM LEFT", "Health (green) and Armor (blue) bars"],
        ["BOTTOM CENTER", "Current weapon and ammo"],
        ["BOTTOM RIGHT", "Minimap — cyan dot = you, red dots = enemies, blue circle = safe zone"],
        ["RIGHT SIDE", "Kill feed — recent eliminations"],
        ["CENTER", "Kill confirmation popup on enemy eliminated"],
        ["BLUE BORDER", "You are outside the safe zone — move in immediately"],
        ["RED FLASH", "You took damage — check health bar"],
      ],
    },
  ];

  return (
    <div style={{
      position: "fixed", inset: 0, background: "rgba(0,0,0,0.95)", zIndex: 1000,
      overflowY: "auto", padding: "clamp(16px,3vw,40px)", boxSizing: "border-box",
      ...SCANLINE_STYLE,
    }}
    onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div style={{ maxWidth: 800, margin: "0 auto" }}>
        {/* Header */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "clamp(16px,3vh,28px)" }}>
          <div>
            <h1 style={{ fontFamily: "'Orbitron',monospace", fontSize: "clamp(18px,3.5vw,32px)", color: "#00ffff", margin: 0, textShadow: "2px 0 0 rgba(255,0,255,0.7), -2px 0 0 rgba(0,255,255,0.7)" }}>
              OPERATOR MANUAL
            </h1>
            <div style={{ fontSize: "clamp(9px,1vw,11px)", color: "rgba(0,255,255,0.4)", letterSpacing: "0.3em", marginTop: 4 }}>BATTLEZONE — LAST SIGNAL PROTOCOL</div>
          </div>
          <button
            onClick={onClose}
            style={{ background: "transparent", border: "1px solid rgba(0,255,255,0.3)", color: "#00ffff", padding: "8px 16px", fontFamily: "'Share Tech Mono',monospace", fontSize: "clamp(10px,1.2vw,13px)", cursor: "pointer", letterSpacing: "0.2em" }}
          >
            [CLOSE]
          </button>
        </div>

        {/* Quick start */}
        <div style={{ background: "rgba(0,255,136,0.05)", border: "1px solid rgba(0,255,136,0.3)", padding: "clamp(10px,2vw,16px)", marginBottom: "clamp(14px,2.5vh,24px)" }}>
          <div style={{ fontSize: "clamp(9px,1vw,11px)", color: "#00ff88", letterSpacing: "0.3em", marginBottom: 8 }}>QUICK START</div>
          <div style={{ fontSize: "clamp(10px,1.2vw,13px)", color: "rgba(255,255,255,0.8)", lineHeight: 1.7 }}>
            1. Click <strong style={{ color: "#00ffff" }}>[ DEPLOY ]</strong> on the main menu to enter the battlefield.<br />
            2. <strong style={{ color: "#00ffff" }}>Click the game screen</strong> to lock your cursor and enable mouse aiming.<br />
            3. Use <strong style={{ color: "#00ffff" }}>WASD</strong> to move and <strong style={{ color: "#00ffff" }}>mouse</strong> to look around.<br />
            4. <strong style={{ color: "#00ffff" }}>Left-click</strong> to shoot enemies (red outlines with health bars).<br />
            5. Stay inside the <strong style={{ color: "#4488ff" }}>blue zone circle</strong> — it shrinks over time.<br />
            6. Pick up <strong style={{ color: "#ffcc00" }}>glowing loot boxes</strong> with <strong style={{ color: "#00ffff" }}>F</strong> for ammo, health, and armor.<br />
            7. Eliminate all 15 enemy bots to win. Press <strong style={{ color: "#00ffff" }}>ESC</strong> to unlock cursor anytime.
          </div>
        </div>

        {/* Sections */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(clamp(240px,40%,360px), 1fr))", gap: "clamp(12px,2vw,20px)" }}>
          {sections.map(section => (
            <div key={section.title} style={{ border: "1px solid rgba(0,255,255,0.15)", padding: "clamp(10px,1.5vw,16px)" }}>
              <div style={{ fontFamily: "'Orbitron',monospace", fontSize: "clamp(10px,1.2vw,13px)", color: "#00ffff", letterSpacing: "0.3em", marginBottom: 10, borderBottom: "1px solid rgba(0,255,255,0.15)", paddingBottom: 6 }}>
                {section.title}
              </div>
              <table style={{ width: "100%", borderCollapse: "collapse" }}>
                <tbody>
                  {section.items.map(([key, desc]) => (
                    <tr key={key}>
                      <td style={{ padding: "3px 8px 3px 0", fontSize: "clamp(9px,1vw,11px)", color: "#ffcc00", fontFamily: "'Share Tech Mono',monospace", whiteSpace: "nowrap", verticalAlign: "top" }}>
                        {key}
                      </td>
                      <td style={{ padding: "3px 0", fontSize: "clamp(9px,1vw,11px)", color: "rgba(255,255,255,0.65)", lineHeight: 1.5 }}>
                        {desc}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
        </div>

        {/* Footer */}
        <div style={{ marginTop: "clamp(16px,3vh,24px)", textAlign: "center", fontSize: "clamp(9px,1vw,11px)", color: "rgba(0,255,255,0.25)", letterSpacing: "0.2em" }}>
          PRESS H OR CLICK [CLOSE] TO RETURN · ERROR_CODE: 0xDEAD · BUILD #077.23.23
        </div>
      </div>
    </div>
  );
}

// ─── Helpers ──────────────────────────────────────────────────────────────────
function getRank(level: number): string {
  if (level >= 90) return "Legend";
  if (level >= 70) return "Master";
  if (level >= 50) return "Diamond";
  if (level >= 35) return "Platinum";
  if (level >= 20) return "Gold";
  if (level >= 10) return "Silver";
  return "Bronze";
}
