// Background music and sound effects. Mounted once in the root layout so the
// music keeps playing across screen changes: the menu track loops everywhere
// except the game table and tutorial, which loop the game-play track.
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { usePathname } from 'expo-router';
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { useApp } from '../state/store';

const MENU_MUSIC = require('../assets/music/menu-music.mp3');
const GAME_MUSIC = require('../assets/music/game-play.mp3');
const CARD_DEAL = require('../assets/sounds/card-deal.mp3');
const BUTTON_CLICK = require('../assets/sounds/button-click.mp3');

export type Sfx = 'card' | 'click';

/** Settings use 0–10 steps; squaring maps them to a gain that sounds even
 *  from step to step (ears hear loudness roughly logarithmically). */
export const gainFor = (step: number): number => Math.pow(Math.max(0, Math.min(10, step)) / 10, 2);

// One set of players for the app's lifetime, created on first use (inside an
// effect, so the static web render never touches audio).
let players: { menu: AudioPlayer; game: AudioPlayer; card: AudioPlayer; click: AudioPlayer } | null = null;
const getPlayers = () => {
  if (!players) {
    players = { menu: createAudioPlayer(MENU_MUSIC), game: createAudioPlayer(GAME_MUSIC), card: createAudioPlayer(CARD_DEAL), click: createAudioPlayer(BUTTON_CLICK) };
    players.menu.loop = true;
    players.game.loop = true;
  }
  return players;
};

const SfxContext = createContext<(s: Sfx) => void>(() => undefined);

/** Returns a function that plays a sound effect at the player's chosen volume. */
export const useSfx = () => useContext(SfxContext);

const GAME_ROUTES = ['/game', '/tutorial'];

export const AudioProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { settings } = useApp();
  const pathname = usePathname();
  // Only silence for real backgrounding: at launch iOS can report 'unknown'.
  const [active, setActive] = useState(AppState.currentState !== 'background');

  const track = GAME_ROUTES.some((r) => pathname.startsWith(r)) ? 'game' : 'menu';
  const musicGain = settings.sound && active ? gainFor(settings.musicVolume) : 0;
  const sfxGain = settings.sound ? gainFor(settings.sfxVolume) : 0;

  useEffect(() => {
    // Play even with the iPhone silent switch on (players use the in-game
    // volume settings instead), and let the player's own music keep going.
    void setAudioModeAsync({ playsInSilentMode: true, interruptionMode: 'mixWithOthers', shouldPlayInBackground: false }).catch(() => undefined);
  }, []);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => setActive(s !== 'background'));
    return () => sub.remove();
  }, []);

  // Start the current track and pause the other. Called again whenever the
  // volume changes so dragging up from 0 starts the music.
  const syncMusic = useCallback(() => {
    const { menu, game } = getPlayers();
    const on = track === 'game' ? game : menu;
    const off = track === 'game' ? menu : game;
    off.pause();
    on.volume = musicGain;
    if (musicGain > 0) on.play();
    else on.pause();
  }, [track, musicGain]);

  useEffect(() => {
    syncMusic();
  }, [syncMusic]);

  // Browsers block audio until the player taps or presses a key, and Safari
  // only accepts play() called right inside that gesture. So retry on every
  // gesture: play() on an already-playing track does nothing.
  const syncRef = useRef(syncMusic);
  useEffect(() => {
    syncRef.current = syncMusic;
  }, [syncMusic]);
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return undefined;
    const events = ['pointerdown', 'click', 'touchend', 'keydown'] as const;
    const unlock = () => syncRef.current();
    events.forEach((e) => document.addEventListener(e, unlock, true));
    return () => events.forEach((e) => document.removeEventListener(e, unlock, true));
  }, []);

  const playSfx = useCallback(
    (s: Sfx) => {
      if (sfxGain <= 0) return;
      const p = getPlayers()[s];
      p.volume = sfxGain;
      void p.seekTo(0).catch(() => undefined);
      p.play();
    },
    [sfxGain],
  );

  return <SfxContext.Provider value={playSfx}>{children}</SfxContext.Provider>;
};
