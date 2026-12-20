/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useRef, useState } from 'react';
import {
  Anchor,
  ArrowRight,
  Fish as FishIcon,
  Heart,
  Home,
  Magnet,
  Pause,
  Play,
  RotateCcw,
  Shield,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { SharkGameEngine } from './game/engine';
import { DEATH_COPY, HudSnapshot } from './game/types';

const INITIAL_HUD: HudSnapshot = {
  phase: 'TITLE_MENU',
  score: 0,
  bestScore: 0,
  distance: 0,
  levelDistance: 0,
  levelGoal: 220,
  homeProgress: 0,
  fishEaten: 0,
  hearts: 3,
  maxHearts: 3,
  hunger: 100,
  combo: 0,
  round: 1,
  zoneName: 'Sunlit Reef',
  homeName: 'Coral Home',
  zoneIndex: 0,
  allLevelsComplete: false,
  dashReadyRatio: 1,
  turboRatio: 0,
  magnetRatio: 0,
  hasShield: false,
  muted: false,
  deathCause: null,
  newRecord: false,
  zoneBannerText: null,
};

function HookGlyph() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="w-5 h-5 text-rose-300 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="14" cy="4.5" r="2" />
      <path d="M14 6.5v8.5a4.5 4.5 0 0 1-9 0V12l2.6 2.6" />
    </svg>
  );
}

function WhaleGlyph() {
  return (
    <svg
      viewBox="0 0 28 20"
      className="w-6 h-5 text-sky-200 shrink-0"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M3 11.5C3 7 6.8 4 12.2 4c4.3 0 7.6 2 9.4 4.4l3.5-3.1c.6-.5 1.4 0 1.2.8l-.8 3.6.8 3.4c.2.8-.6 1.3-1.2.8l-3.5-2.8c-1.8 2.6-5.2 4.4-9.8 4.4C6.5 15.5 3 14 3 11.5Z" />
    </svg>
  );
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<SharkGameEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const engine = new SharkGameEngine(canvas, (snapshot) => {
      setHud(snapshot);
    });
    engineRef.current = engine;
    engine.start();

    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  const handleStart = () => engineRef.current?.startGame();
  const handleNextLevel = () => engineRef.current?.startNextLevel();
  const handleTogglePause = () => engineRef.current?.togglePause();
  const handleReturnTitle = () => engineRef.current?.returnToTitle();
  const handleToggleMute = () => engineRef.current?.toggleMute();
  const handleDash = () => engineRef.current?.triggerDash();

  const hungerLow = hud.hunger <= 28;
  const dashReady = hud.dashReadyRatio >= 0.99;
  const dashRingCircumference = 2 * Math.PI * 28;
  const dashRingOffset = dashRingCircumference * (1 - hud.dashReadyRatio);

  const deathInfo = hud.deathCause ? DEATH_COPY[hud.deathCause] : null;

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#032030] text-white">
      {/* Full-viewport live underwater canvas */}
      <canvas
        ref={canvasRef}
        className="block w-full h-full cursor-pointer"
        aria-label="Shark Rush underwater game canvas"
      />

      {/* ACTIVE PLAYING HUD — clean & tucked along the top sky band */}
      {hud.phase === 'PLAYING' && (
        <>
          <header className="pointer-events-none fixed inset-x-0 top-0 z-20 flex items-center justify-between gap-4 px-4 sm:px-6 pt-3 pb-2 bg-gradient-to-b from-[#031926]/55 via-[#031926]/20 to-transparent">
            {/* Left: Hearts + Survival Hunger Bar */}
            <div className="flex items-center gap-3 sm:gap-5 min-w-0">
              <div
                className="flex items-center gap-1 shrink-0"
                aria-label={`${hud.hearts} of ${hud.maxHearts} hearts remaining`}
              >
                {Array.from({ length: hud.maxHearts }).map((_, idx) => {
                  const full = idx < hud.hearts;
                  return (
                    <Heart
                      key={idx}
                      className={`w-5 h-5 sm:w-6 sm:h-6 transition-transform duration-150 ${
                        full
                          ? 'text-rose-400 fill-rose-500 drop-shadow-sm'
                          : 'text-white/30 fill-white/10 scale-90'
                      }`}
                    />
                  );
                })}
              </div>

              <div className="flex flex-col gap-1 min-w-[104px] sm:min-w-[152px]">
                <div className="flex items-baseline justify-between gap-2 text-[11px] sm:text-xs font-semibold tracking-wide text-white/95 drop-shadow">
                  <span className={hungerLow ? 'text-amber-300' : 'text-sky-100'}>
                    {hungerLow ? 'Low food' : 'Hunger'}
                  </span>
                  <span className="font-mono-num text-white">{hud.hunger}%</span>
                </div>
                <div className="h-2.5 w-full rounded-full bg-slate-950/55 overflow-hidden ring-1 ring-white/25">
                  <div
                    className={`h-full rounded-full transition-all duration-100 ${
                      hungerLow
                        ? 'bg-gradient-to-r from-red-500 to-amber-400'
                        : hud.hunger < 55
                        ? 'bg-gradient-to-r from-amber-400 to-yellow-300'
                        : 'bg-gradient-to-r from-emerald-400 to-cyan-300'
                    }`}
                    style={{ width: `${Math.max(0, Math.min(100, hud.hunger))}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Center: Score + Home Progress Bar toward Family Cave */}
            <div className="flex flex-col items-center gap-1 min-w-[126px] sm:min-w-[230px]">
              <div className="flex items-baseline gap-2.5 text-white drop-shadow-md">
                <span className="font-display font-extrabold text-xl sm:text-2xl leading-none font-mono-num">
                  {hud.score.toLocaleString()}
                </span>
                {hud.combo > 1 && (
                  <span className="text-sm font-extrabold text-amber-300 font-mono-num">
                    x{hud.combo}
                  </span>
                )}
                <span className="hidden sm:inline text-xs font-medium text-sky-100/90 font-mono-num">
                  {hud.levelDistance}/{hud.levelGoal}m
                </span>
              </div>

              {/* Visual Progress Bar to Home Cave */}
              <div className="flex items-center gap-2 w-full">
                <div className="relative h-2 flex-1 rounded-full bg-slate-950/55 ring-1 ring-white/25 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-sky-300 via-cyan-200 to-amber-300 transition-all duration-100"
                    style={{ width: `${Math.max(2, Math.min(100, hud.homeProgress * 100))}%` }}
                  />
                </div>
                <Home className="w-4 h-4 text-amber-300 shrink-0 drop-shadow" />
              </div>
            </div>

            {/* Right: Round & Zone text + Sound & Pause buttons */}
            <div className="pointer-events-auto flex items-center gap-2 shrink-0">
              <div className="hidden md:flex flex-col items-end mr-2 drop-shadow whitespace-nowrap">
                <span className="text-xs font-semibold text-white">
                  Level {hud.round} · {hud.zoneName}
                </span>
                <span className="text-[10px] text-amber-200/90">
                  Goal: {hud.homeName}
                </span>
              </div>
              <button
                type="button"
                onClick={handleToggleMute}
                aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
                className="w-10 h-10 flex items-center justify-center rounded-full bg-slate-950/45 hover:bg-slate-950/65 text-white ring-1 ring-white/20 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300 cursor-pointer"
              >
                {hud.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={handleTogglePause}
                aria-label="Pause game"
                className="w-10 h-10 flex items-center justify-center rounded-full bg-slate-950/45 hover:bg-slate-950/65 text-white ring-1 ring-white/20 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300 cursor-pointer"
              >
                <Pause className="w-4 h-4" />
              </button>
            </div>
          </header>

          {/* Active Power-Up Status Indicators (only rendered while active) */}
          {(hud.turboRatio > 0 || hud.magnetRatio > 0 || hud.hasShield) && (
            <div className="pointer-events-none fixed left-4 sm:left-6 top-16 sm:top-[68px] z-20 flex flex-wrap items-center gap-4 text-xs font-semibold drop-shadow">
              {hud.turboRatio > 0 && (
                <div className="flex items-center gap-2 text-amber-200">
                  <Zap className="w-4 h-4 text-amber-300 fill-amber-300" />
                  <span>Turbo</span>
                  <div className="w-16 h-1.5 rounded-full bg-slate-950/55 overflow-hidden ring-1 ring-amber-300/40">
                    <div
                      className="h-full bg-amber-300"
                      style={{ width: `${Math.max(0, Math.min(100, hud.turboRatio * 100))}%` }}
                    />
                  </div>
                </div>
              )}
              {hud.magnetRatio > 0 && (
                <div className="flex items-center gap-2 text-emerald-200">
                  <Magnet className="w-4 h-4 text-emerald-300" />
                  <span>Magnet</span>
                  <div className="w-16 h-1.5 rounded-full bg-slate-950/55 overflow-hidden ring-1 ring-emerald-300/40">
                    <div
                      className="h-full bg-emerald-300"
                      style={{ width: `${Math.max(0, Math.min(100, hud.magnetRatio * 100))}%` }}
                    />
                  </div>
                </div>
              )}
              {hud.hasShield && (
                <div className="flex items-center gap-1.5 text-sky-200">
                  <Shield className="w-4 h-4 text-sky-300 fill-sky-300/30" />
                  <span>Shield</span>
                </div>
              )}
            </div>
          )}

          {/* Transient Zone Transition Title */}
          {hud.zoneBannerText && (
            <div className="pointer-events-none fixed inset-x-0 top-24 z-10 flex justify-center">
              <div className="px-5 py-2 text-center drop-shadow-lg">
                <p className="text-xs font-medium text-sky-200 tracking-wide">Entering</p>
                <p className="font-display text-2xl sm:text-3xl font-extrabold text-white">
                  {hud.zoneBannerText}
                </p>
              </div>
            </div>
          )}

          {/* Subtle bottom-right Dash Button with cooldown ring */}
          <div className="fixed right-4 bottom-4 sm:right-6 sm:bottom-6 z-20 flex items-center gap-3">
            <span className="hidden sm:inline text-xs font-medium text-white/70 drop-shadow pointer-events-none">
              ↑ ↓ or Drag · Space
            </span>
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                handleDash();
              }}
              aria-label="Dash burst"
              disabled={!dashReady}
              className={`relative w-16 h-16 rounded-full flex flex-col items-center justify-center transition-transform duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300 cursor-pointer ${
                dashReady
                  ? 'bg-sky-500/85 hover:bg-sky-400 active:scale-95 text-slate-950 shadow-lg shadow-sky-950/50'
                  : 'bg-slate-950/55 text-white/55 cursor-not-allowed'
              }`}
            >
              <svg
                className="absolute inset-0 w-full h-full -rotate-90 pointer-events-none"
                viewBox="0 0 64 64"
                aria-hidden="true"
              >
                <circle
                  cx="32"
                  cy="32"
                  r="28"
                  fill="none"
                  stroke="rgba(255,255,255,0.22)"
                  strokeWidth="3.5"
                />
                <circle
                  cx="32"
                  cy="32"
                  r="28"
                  fill="none"
                  stroke={dashReady ? '#e0f2fe' : '#38bdf8'}
                  strokeWidth="3.5"
                  strokeDasharray={dashRingCircumference}
                  strokeDashoffset={dashRingOffset}
                  strokeLinecap="round"
                />
              </svg>
              <Zap className="w-5 h-5" />
              <span className="text-[10px] font-bold leading-none mt-0.5">Dash</span>
            </button>
          </div>
        </>
      )}

      {/* TITLE MENU OVERLAY over live swimming ocean */}
      {hud.phase === 'TITLE_MENU' && (
        <div className="fixed inset-0 z-30 flex flex-col items-center justify-center px-6 bg-gradient-to-b from-[#021724]/30 via-[#032030]/45 to-[#021521]/72">
          <div className="w-full max-w-xl text-center">
            <h1 className="font-display font-extrabold tracking-tight text-white drop-shadow-[0_4px_18px_rgba(0,0,0,0.45)] text-[clamp(2.8rem,7vw,4.75rem)] leading-[1.02] [text-wrap:balance]">
              Shark Rush
            </h1>
            <p className="mt-3 text-base sm:text-lg text-sky-100/95 max-w-md mx-auto leading-relaxed drop-shadow">
              Eat small fish, grab boosters, dodge whales &amp; hooks, and swim home to your family in every level.
            </p>

            {/* Primary Start Action */}
            <div className="mt-8 flex flex-col items-center gap-4">
              <button
                type="button"
                onClick={handleStart}
                className="inline-flex items-center justify-center gap-2.5 px-10 py-4 rounded-xl bg-amber-400 hover:bg-amber-300 active:scale-[0.98] text-slate-950 font-display font-extrabold text-lg shadow-xl shadow-slate-950/40 transition-all duration-150 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-200 cursor-pointer"
              >
                <Play className="w-5 h-5 fill-slate-950" />
                Play
              </button>

              {hud.bestScore > 0 && (
                <p className="text-sm font-medium text-sky-100/90 drop-shadow">
                  Best score{' '}
                  <span className="font-mono-num font-bold text-amber-300">
                    {hud.bestScore.toLocaleString()}
                  </span>
                </p>
              )}
            </div>

            {/* Clean unboxed icon legend */}
            <div className="mt-10 pt-6 border-t border-white/15 flex flex-wrap items-center justify-center gap-x-5 gap-y-3 text-xs sm:text-sm text-sky-50/90">
              <span className="inline-flex items-center gap-1.5">
                <FishIcon className="w-4 h-4 text-amber-300" />
                Eat fish
              </span>
              <span className="text-white/30" aria-hidden="true">
                ·
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Zap className="w-4 h-4 text-yellow-300" />
                Eat boosters
              </span>
              <span className="text-white/30" aria-hidden="true">
                ·
              </span>
              <span className="inline-flex items-center gap-1.5">
                <WhaleGlyph />
                Dodge whales
              </span>
              <span className="text-white/30" aria-hidden="true">
                ·
              </span>
              <span className="inline-flex items-center gap-1.5">
                <HookGlyph />
                Avoid hooks
              </span>
              <span className="text-white/30" aria-hidden="true">
                ·
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Anchor className="w-4 h-4 text-slate-300" />
                Sea hazards
              </span>
            </div>

            <p className="mt-4 text-xs text-sky-100/70">
              Move with Arrow keys, W/S, or click &amp; drag · Press Space to dash
            </p>
          </div>
        </div>
      )}

      {/* PAUSED OVERLAY */}
      {hud.phase === 'PAUSED' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center px-6 bg-slate-950/60 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-2xl bg-[#062436]/95 p-7 ring-1 ring-white/15 shadow-2xl text-center">
            <h2 className="font-display text-3xl font-extrabold text-white">Paused</h2>
            <p className="mt-2 text-sm text-sky-100/75 font-mono-num">
              {hud.score.toLocaleString()} pts · {hud.distance}m · Round {hud.round}
            </p>

            <div className="mt-6 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={handleTogglePause}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-bold text-base transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Play className="w-4 h-4 fill-slate-950" />
                Resume
              </button>
              <button
                type="button"
                onClick={handleStart}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-white/10 hover:bg-white/15 text-white font-semibold text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                Restart
              </button>
              <button
                type="button"
                onClick={handleReturnTitle}
                className="w-full px-5 py-2.5 rounded-xl text-sky-200 hover:text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Title Menu
              </button>
            </div>
          </div>
        </div>
      )}

      {/* HAPPY ENDING — LEVEL COMPLETE / FAMILY REUNION OVERLAY */}
      {hud.phase === 'LEVEL_COMPLETE' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center sm:justify-start px-6 sm:pl-12 lg:pl-20 bg-gradient-to-r from-[#021724]/78 via-[#021724]/35 to-transparent">
          <div className="w-full max-w-md rounded-2xl bg-[#062436]/92 p-7 sm:p-8 ring-1 ring-amber-300/35 shadow-2xl backdrop-blur-xs">
            <div className="inline-flex items-center gap-2 text-xs font-bold tracking-wide text-amber-300 mb-2">
              <Home className="w-4 h-4" />
              <span>
                {hud.allLevelsComplete ? 'Grand Finale Complete' : `Level ${hud.round} Complete`}
              </span>
            </div>
            <h2 className="font-display text-3xl sm:text-4xl font-extrabold text-white leading-tight [text-wrap:balance]">
              {hud.allLevelsComplete ? 'Happy Ending!' : 'Safe at Home!'}
            </h2>
            <p className="mt-2.5 text-sm sm:text-base text-sky-100/88 leading-relaxed">
              {hud.allLevelsComplete
                ? `You crossed all 3 oceans and reunited your whole shark family inside the ${hud.homeName}!`
                : `You reached ${hud.homeName} and reunited with your family. Ready for Level ${hud.round + 1}?`}
            </p>

            <div className="mt-6 py-4 border-y border-white/12 grid grid-cols-2 gap-y-3 gap-x-6 text-left">
              <div>
                <p className="text-xs text-sky-200/70">Score</p>
                <p className="font-mono-num text-2xl font-bold text-white">
                  {hud.score.toLocaleString()}
                </p>
              </div>
              <div>
                <p className="text-xs text-sky-200/70">Best</p>
                <p className="font-mono-num text-2xl font-bold text-amber-300">
                  {hud.bestScore.toLocaleString()}
                </p>
              </div>
              <div>
                <p className="text-xs text-sky-200/70">Fish eaten</p>
                <p className="font-mono-num text-lg font-semibold text-white">
                  {hud.fishEaten}
                </p>
              </div>
              <div>
                <p className="text-xs text-sky-200/70">Total distance</p>
                <p className="font-mono-num text-lg font-semibold text-white">
                  {hud.distance}m
                </p>
              </div>
            </div>

            <div className="mt-6 flex items-center gap-3">
              {hud.allLevelsComplete ? (
                <button
                  type="button"
                  onClick={handleStart}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-amber-400 hover:bg-amber-300 active:scale-[0.98] text-slate-950 font-display font-extrabold text-base transition-all whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  Play Again
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleNextLevel}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-amber-400 hover:bg-amber-300 active:scale-[0.98] text-slate-950 font-display font-extrabold text-base transition-all whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Next Level
                  <ArrowRight className="w-5 h-5" />
                </button>
              )}
              <button
                type="button"
                onClick={handleReturnTitle}
                className="px-5 py-3.5 rounded-xl bg-white/10 hover:bg-white/15 text-white font-semibold text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Menu
              </button>
            </div>
          </div>
        </div>
      )}

      {/* GAME OVER OVERLAY */}
      {hud.phase === 'GAME_OVER' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center px-6 bg-slate-950/65 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-[#062436]/95 p-7 sm:p-8 ring-1 ring-white/15 shadow-2xl text-center">
            {hud.newRecord && (
              <p className="text-xs font-bold tracking-wide text-amber-300 mb-1">
                New high score
              </p>
            )}
            <h2 className="font-display text-3xl sm:text-4xl font-extrabold text-white leading-tight [text-wrap:balance]">
              {deathInfo ? deathInfo.title : 'Game Over'}
            </h2>
            {deathInfo && (
              <p className="mt-2 text-sm text-sky-100/80 leading-relaxed max-w-xs mx-auto">
                {deathInfo.tip}
              </p>
            )}

            {/* Clean tabular summary row */}
            <div className="mt-6 py-4 border-y border-white/12 grid grid-cols-2 gap-y-4 gap-x-6 text-left">
              <div>
                <p className="text-xs text-sky-200/70">Score</p>
                <p className="font-mono-num text-2xl font-bold text-white">
                  {hud.score.toLocaleString()}
                </p>
              </div>
              <div>
                <p className="text-xs text-sky-200/70">Best</p>
                <p className="font-mono-num text-2xl font-bold text-amber-300">
                  {hud.bestScore.toLocaleString()}
                </p>
              </div>
              <div>
                <p className="text-xs text-sky-200/70">Distance</p>
                <p className="font-mono-num text-lg font-semibold text-white">
                  {hud.distance}m
                </p>
              </div>
              <div>
                <p className="text-xs text-sky-200/70">Fish eaten</p>
                <p className="font-mono-num text-lg font-semibold text-white">
                  {hud.fishEaten}
                </p>
              </div>
            </div>

            <div className="mt-6 flex items-center gap-3">
              <button
                type="button"
                onClick={handleStart}
                className="flex-1 inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-amber-400 hover:bg-amber-300 active:scale-[0.98] text-slate-950 font-display font-extrabold text-base transition-all whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                Play Again
              </button>
              <button
                type="button"
                onClick={handleReturnTitle}
                className="px-5 py-3.5 rounded-xl bg-white/10 hover:bg-white/15 text-white font-semibold text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Menu
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
