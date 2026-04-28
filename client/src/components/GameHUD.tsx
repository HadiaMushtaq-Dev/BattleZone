import React, { useEffect, useRef, useState } from "react";
import { GameState } from "../game/GameManager";
import { WEAPON_CONFIGS } from "../game/WeaponSystem";

interface GameHUDProps {
  gameState: GameState;
  onPickup?: () => void;
}

export default function GameHUD({ gameState, onPickup }: GameHUDProps) {
  const minimapCanvasRef = useRef<HTMLCanvasElement>(null);
  const [showInventory, setShowInventory] = useState(false);

  // Draw minimap
  useEffect(() => {
    const canvas = minimapCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const size = canvas.width;
    const mapSize = 1000;
    const scale = size / mapSize;

    ctx.clearRect(0, 0, size, size);

    // Background
    ctx.fillStyle = "rgba(0,0,0,0.85)";
    ctx.fillRect(0, 0, size, size);

    // Scanlines
    for (let y = 0; y < size; y += 3) {
      ctx.fillStyle = "rgba(0,0,0,0.15)";
      ctx.fillRect(0, y, size, 1);
    }

    // Safe zone
    if (gameState.safeZone) {
      const zx = (gameState.safeZone.centerX + mapSize / 2) * scale;
      const zy = (gameState.safeZone.centerZ + mapSize / 2) * scale;
      const zr = gameState.safeZone.radius * scale;

      ctx.beginPath();
      ctx.arc(zx, zy, zr, 0, Math.PI * 2);
      ctx.strokeStyle = "#0088ff";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = "rgba(0,136,255,0.05)";
      ctx.fill();
    }

    // Grid lines
    ctx.strokeStyle = "rgba(0,255,255,0.1)";
    ctx.lineWidth = 0.5;
    for (let i = 0; i <= 10; i++) {
      ctx.beginPath();
      ctx.moveTo(i * size / 10, 0);
      ctx.lineTo(i * size / 10, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i * size / 10);
      ctx.lineTo(size, i * size / 10);
      ctx.stroke();
    }

    // Player dot (center)
    const px = size / 2;
    const py = size / 2;
    ctx.beginPath();
    ctx.arc(px, py, 4, 0, Math.PI * 2);
    ctx.fillStyle = "#00ffff";
    ctx.fill();

    // Direction indicator
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px, py - 10);
    ctx.strokeStyle = "#00ffff";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Border
    ctx.strokeStyle = "#00ffff";
    ctx.lineWidth = 1;
    ctx.strokeRect(0, 0, size, size);

    // Corner brackets
    const b = 8;
    ctx.strokeStyle = "#00ffff";
    ctx.lineWidth = 2;
    [[0, 0], [size - b, 0], [0, size - b], [size - b, size - b]].forEach(([x, y]) => {
      ctx.beginPath();
      ctx.moveTo(x, y + b);
      ctx.lineTo(x, y);
      ctx.lineTo(x + b, y);
      ctx.stroke();
    });
  }, [gameState.safeZone]);

  const weaponConfig = gameState.equippedWeapon ? WEAPON_CONFIGS[gameState.equippedWeapon] : null;
  const healthPct = Math.max(0, Math.min(100, gameState.health));
  const armorPct = Math.max(0, Math.min(100, gameState.armor));
  const healthColor = healthPct > 60 ? "#00ff88" : healthPct > 30 ? "#ffaa00" : "#ff2244";

  return (
    <div className="hud-root" style={{ position: "absolute", inset: 0, pointerEvents: "none", fontFamily: "monospace" }}>

      {/* Scanline overlay */}
      <div style={{
        position: "absolute", inset: 0,
        backgroundImage: "repeating-linear-gradient(0deg, transparent, transparent 2px, rgba(0,0,0,0.08) 2px, rgba(0,0,0,0.08) 4px)",
        pointerEvents: "none", zIndex: 1,
      }} />

      {/* Damage flash */}
      {gameState.damageFlash > 0 && (
        <div style={{
          position: "absolute", inset: 0,
          background: `radial-gradient(ellipse at center, transparent 40%, rgba(255,0,0,${gameState.damageFlash * 0.6}) 100%)`,
          pointerEvents: "none", zIndex: 2,
        }} />
      )}

      {/* Zone warning */}
      {gameState.zoneWarning && (
        <div style={{
          position: "absolute", inset: 0,
          background: "radial-gradient(ellipse at center, transparent 50%, rgba(0,100,255,0.3) 100%)",
          animation: "pulse 1s infinite",
          pointerEvents: "none", zIndex: 2,
        }} />
      )}

      {/* Crosshair */}
      {gameState.phase === "playing" && (
        <div style={{ position: "absolute", top: "50%", left: "50%", transform: "translate(-50%,-50%)", zIndex: 10 }}>
          <svg width="32" height="32" viewBox="0 0 32 32">
            <line x1="16" y1="2" x2="16" y2="12" stroke="#00ffff" strokeWidth="1.5" opacity="0.9"/>
            <line x1="16" y1="20" x2="16" y2="30" stroke="#00ffff" strokeWidth="1.5" opacity="0.9"/>
            <line x1="2" y1="16" x2="12" y2="16" stroke="#00ffff" strokeWidth="1.5" opacity="0.9"/>
            <line x1="20" y1="16" x2="30" y2="16" stroke="#00ffff" strokeWidth="1.5" opacity="0.9"/>
            <circle cx="16" cy="16" r="1.5" fill="#00ffff" opacity="0.9"/>
          </svg>
        </div>
      )}

      {/* Bottom HUD */}
      <div style={{
        position: "absolute", bottom: 0, left: 0, right: 0,
        padding: "0 24px 20px",
        display: "flex", alignItems: "flex-end", justifyContent: "space-between",
        zIndex: 10,
      }}>
        {/* Health & Armor */}
        <div style={{ width: 280 }}>
          {/* Health */}
          <div style={{ marginBottom: 8 }}>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
              <span style={{ color: "#00ffff", fontSize: 11, letterSpacing: 2 }}>HEALTH</span>
              <span style={{ color: healthColor, fontSize: 14, fontWeight: "bold", letterSpacing: 1 }}>
                {Math.round(healthPct)}
              </span>
            </div>
            <div style={{ height: 6, background: "rgba(0,0,0,0.6)", border: "1px solid rgba(0,255,255,0.3)", position: "relative", overflow: "hidden" }}>
              <div style={{
                height: "100%", width: `${healthPct}%`,
                background: `linear-gradient(90deg, ${healthColor}, ${healthColor}aa)`,
                transition: "width 0.3s ease",
                boxShadow: `0 0 8px ${healthColor}`,
              }} />
              {/* Scanlines on bar */}
              <div style={{ position: "absolute", inset: 0, backgroundImage: "repeating-linear-gradient(90deg, transparent, transparent 4px, rgba(0,0,0,0.2) 4px, rgba(0,0,0,0.2) 5px)" }} />
            </div>
          </div>

          {/* Armor */}
          <div>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
              <span style={{ color: "#8888ff", fontSize: 11, letterSpacing: 2 }}>ARMOR</span>
              <span style={{ color: "#8888ff", fontSize: 14, fontWeight: "bold", letterSpacing: 1 }}>
                {Math.round(armorPct)}
              </span>
            </div>
            <div style={{ height: 4, background: "rgba(0,0,0,0.6)", border: "1px solid rgba(136,136,255,0.3)", overflow: "hidden" }}>
              <div style={{
                height: "100%", width: `${armorPct}%`,
                background: "linear-gradient(90deg, #8888ff, #8888ffaa)",
                transition: "width 0.3s ease",
                boxShadow: "0 0 6px #8888ff",
              }} />
            </div>
          </div>
        </div>

        {/* Center - Zone info */}
        <div style={{ textAlign: "center" }}>
          {gameState.zoneWarning && (
            <div style={{
              color: "#0088ff", fontSize: 12, letterSpacing: 3,
              animation: "blink 0.5s infinite",
              textShadow: "0 0 10px #0088ff",
            }}>
              ⚠ OUTSIDE SAFE ZONE ⚠
            </div>
          )}
          {gameState.safeZone && (
            <div style={{ color: "rgba(0,136,255,0.7)", fontSize: 10, letterSpacing: 2, marginTop: 4 }}>
              ZONE PHASE {gameState.zonePhase + 1}/7 · R:{Math.round(gameState.safeZone.radius)}m
            </div>
          )}
        </div>

        {/* Weapon & Ammo */}
        <div style={{ textAlign: "right", width: 280 }}>
          {weaponConfig && (
            <>
              <div style={{ color: "#00ffff", fontSize: 11, letterSpacing: 3, marginBottom: 4 }}>
                {weaponConfig.name}
                <span style={{ color: "rgba(0,255,255,0.5)", fontSize: 9, marginLeft: 8 }}>
                  [{weaponConfig.type}]
                </span>
              </div>
              <div style={{ display: "flex", alignItems: "baseline", justifyContent: "flex-end", gap: 4 }}>
                <span style={{
                  color: gameState.ammo.isReloading ? "#ffaa00" : "white",
                  fontSize: 32, fontWeight: "bold",
                  textShadow: gameState.ammo.isReloading ? "0 0 15px #ffaa00" : "0 0 10px rgba(255,255,255,0.5)",
                }}>
                  {gameState.ammo.isReloading ? "RELOAD" : gameState.ammo.current}
                </span>
                {!gameState.ammo.isReloading && (
                  <span style={{ color: "rgba(255,255,255,0.5)", fontSize: 18 }}>
                    / {gameState.ammo.reserve}
                  </span>
                )}
              </div>
              {/* Ammo dots */}
              <div style={{ display: "flex", justifyContent: "flex-end", gap: 2, marginTop: 4, flexWrap: "wrap", maxWidth: 200 }}>
                {Array.from({ length: Math.min(weaponConfig.magazineSize, 30) }).map((_, i) => (
                  <div key={i} style={{
                    width: 4, height: 10,
                    background: i < gameState.ammo.current ? "#00ffff" : "rgba(0,255,255,0.2)",
                    boxShadow: i < gameState.ammo.current ? "0 0 4px #00ffff" : "none",
                  }} />
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Top HUD - Player count & kills */}
      <div style={{
        position: "absolute", top: 0, left: 0, right: 0,
        padding: "16px 24px",
        display: "flex", alignItems: "flex-start", justifyContent: "space-between",
        zIndex: 10,
      }}>
        {/* Alive count */}
        <div style={{
          background: "rgba(0,0,0,0.7)", border: "1px solid rgba(0,255,255,0.3)",
          padding: "8px 16px", position: "relative",
        }}>
          <div style={{ color: "rgba(0,255,255,0.6)", fontSize: 9, letterSpacing: 3, marginBottom: 2 }}>PLAYERS ALIVE</div>
          <div style={{ color: "#00ffff", fontSize: 28, fontWeight: "bold", lineHeight: 1, textShadow: "0 0 15px #00ffff" }}>
            {gameState.aliveCount}
          </div>
          {/* Corner brackets */}
          <div style={{ position: "absolute", top: 0, left: 0, width: 8, height: 8, borderTop: "2px solid #00ffff", borderLeft: "2px solid #00ffff" }} />
          <div style={{ position: "absolute", top: 0, right: 0, width: 8, height: 8, borderTop: "2px solid #00ffff", borderRight: "2px solid #00ffff" }} />
          <div style={{ position: "absolute", bottom: 0, left: 0, width: 8, height: 8, borderBottom: "2px solid #00ffff", borderLeft: "2px solid #00ffff" }} />
          <div style={{ position: "absolute", bottom: 0, right: 0, width: 8, height: 8, borderBottom: "2px solid #00ffff", borderRight: "2px solid #00ffff" }} />
        </div>

        {/* Kill feed */}
        <div style={{ display: "flex", flexDirection: "column", gap: 4, alignItems: "flex-end" }}>
          {gameState.killFeed.map((entry, i) => (
            <div key={i} style={{
              background: "rgba(0,0,0,0.75)", border: "1px solid rgba(255,255,255,0.1)",
              padding: "4px 10px", fontSize: 11, letterSpacing: 1,
              opacity: 1 - i * 0.2,
              animation: i === 0 ? "slideIn 0.3s ease" : "none",
            }}>
              <span style={{ color: "#ff4444" }}>{entry.killerName}</span>
              <span style={{ color: "rgba(255,255,255,0.5)", margin: "0 6px" }}>
                {entry.isHeadshot ? "🎯" : "✕"}
              </span>
              <span style={{ color: "rgba(255,255,255,0.8)" }}>{entry.victimName}</span>
              {entry.isHeadshot && (
                <span style={{ color: "#ff00ff", marginLeft: 6, fontSize: 9, letterSpacing: 2 }}>HEADSHOT</span>
              )}
            </div>
          ))}
        </div>

        {/* Kills */}
        <div style={{
          background: "rgba(0,0,0,0.7)", border: "1px solid rgba(255,0,255,0.3)",
          padding: "8px 16px", textAlign: "right", position: "relative",
        }}>
          <div style={{ color: "rgba(255,0,255,0.6)", fontSize: 9, letterSpacing: 3, marginBottom: 2 }}>KILLS</div>
          <div style={{ color: "#ff00ff", fontSize: 28, fontWeight: "bold", lineHeight: 1, textShadow: "0 0 15px #ff00ff" }}>
            {gameState.kills}
          </div>
          <div style={{ position: "absolute", top: 0, left: 0, width: 8, height: 8, borderTop: "2px solid #ff00ff", borderLeft: "2px solid #ff00ff" }} />
          <div style={{ position: "absolute", top: 0, right: 0, width: 8, height: 8, borderTop: "2px solid #ff00ff", borderRight: "2px solid #ff00ff" }} />
          <div style={{ position: "absolute", bottom: 0, left: 0, width: 8, height: 8, borderBottom: "2px solid #ff00ff", borderLeft: "2px solid #ff00ff" }} />
          <div style={{ position: "absolute", bottom: 0, right: 0, width: 8, height: 8, borderBottom: "2px solid #ff00ff", borderRight: "2px solid #ff00ff" }} />
        </div>
      </div>

      {/* Minimap */}
      <div style={{
        position: "absolute", bottom: 80, right: 24,
        zIndex: 10,
      }}>
        <canvas
          ref={minimapCanvasRef}
          width={160}
          height={160}
          style={{ display: "block", imageRendering: "pixelated" }}
        />
        <div style={{
          position: "absolute", top: -16, left: 0, right: 0,
          textAlign: "center", color: "rgba(0,255,255,0.6)", fontSize: 9, letterSpacing: 3,
        }}>TACTICAL MAP</div>
      </div>

      {/* Nearby loot prompt */}
      {gameState.nearbyLoot.length > 0 && gameState.phase === "playing" && (
        <div style={{
          position: "absolute", bottom: 180, left: "50%", transform: "translateX(-50%)",
          background: "rgba(0,0,0,0.8)", border: "1px solid rgba(0,255,255,0.5)",
          padding: "8px 20px", zIndex: 10,
        }}>
          <div style={{ color: "#00ffff", fontSize: 11, letterSpacing: 2, textAlign: "center" }}>
            [F] PICK UP: {gameState.nearbyLoot[0].name}
          </div>
        </div>
      )}

      {/* Voice text overlay */}
      {gameState.voiceTexts.length > 0 && (
        <div style={{
          position: "absolute", bottom: 220, left: 24,
          display: "flex", flexDirection: "column", gap: 4,
          zIndex: 10,
        }}>
          {gameState.voiceTexts.slice(0, 3).map((vt, i) => (
            <div key={i} style={{
              background: "rgba(0,0,0,0.75)", border: "1px solid rgba(0,255,255,0.2)",
              padding: "4px 12px", fontSize: 11, opacity: 1 - i * 0.3,
            }}>
              <span style={{ color: "#00ffff" }}>{vt.playerName}: </span>
              <span style={{ color: "white" }}>{vt.text}</span>
            </div>
          ))}
        </div>
      )}

      {/* Parachute indicator */}
      {gameState.phase === "parachute" && (
        <div style={{
          position: "absolute", top: "50%", left: "50%", transform: "translate(-50%,-50%)",
          textAlign: "center", zIndex: 10,
        }}>
          <div style={{ fontSize: 48, marginBottom: 8 }}>🪂</div>
          <div style={{ color: "#00ffff", fontSize: 14, letterSpacing: 4 }}>DEPLOYING</div>
          <div style={{ color: "rgba(0,255,255,0.5)", fontSize: 11, letterSpacing: 2, marginTop: 4 }}>
            PRESS [SPACE] TO DEPLOY PARACHUTE EARLY
          </div>
        </div>
      )}

      <style>{`
        @keyframes blink {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.3; }
        }
        @keyframes slideIn {
          from { opacity: 0; transform: translateX(20px); }
          to { opacity: 1; transform: translateX(0); }
        }
        @keyframes pulse {
          0%, 100% { opacity: 0.3; }
          50% { opacity: 0.7; }
        }
      `}</style>
    </div>
  );
}
