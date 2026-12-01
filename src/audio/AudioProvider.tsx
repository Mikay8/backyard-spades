// Background music and sound effects. Mounted once in the root layout so the
// one music track (game-play.mp3) loops without a break across every screen.
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { useApp } from '../state/store';

const GAME_MUSIC = require('../assets/music/game-play.mp3');
// card-deal.wav is card-deal.mp3 with the ~55ms of silence before the snap cut
// off, so the sound lands with the card (a WAV also has no MP3 decoder delay).
const CARD_DEAL = require('../assets/sounds/card-deal.wav');
const BUTTON_CLICK = require('../assets/sounds/button-click.mp3');

export type Sfx = 'card' | 'click';

/** Settings use 0–10 steps; squaring maps them to a gain that sounds even
 *  from step to step (ears hear loudness roughly logarithmically). */
export const gainFor = (step: number): number => Math.pow(Math.max(0, Math.min(10, step)) / 10, 2);

// Each sound effect gets a few players used in turn. A player rewinds itself
// as soon as it finishes, so the next play() starts instantly; rewinding right
// before playing is async on phones and made the sound land late or stutter.
const VOICES = 3;
type Voices = { next: number; list: AudioPlayer[] };
const makeVoices = (source: number): Voices => ({
  next: 0,
  list: Array.from({ length: VOICES }, () => {
    const p = createAudioPlayer(source);
    p.addListener('playbackStatusUpdate', (st) => {
      if (st.didJustFinish) void p.seekTo(0).catch(() => undefined);
    });
    return p;
  }),
});

// One set of players for the app's lifetime, created on first use (inside an
// effect, so the static web render never touches audio).
let players: { music: AudioPlayer; sfx: Record<Sfx, Voices> } | null = null;
const getPlayers = () => {
  if (!players) {
    players = {
      music: createAudioPlayer(GAME_MUSIC),
      sfx: { card: makeVoices(CARD_DEAL), click: makeVoices(BUTTON_CLICK) },
    };
    players.music.loop = true;
  }
  return players;
};

const SfxContext = createContext<(s: Sfx) => void>(() => undefined);

/** Returns a function that plays a sound effect at the player's chosen volume. */
export const useSfx = () => useContext(SfxContext);

export const AudioProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { settings } = useApp();
  // Only silence for real backgrounding: at launch iOS can report 'unknown'.
  const [active, setActive] = useState(AppState.currentState !== 'background');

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

  // Start (or pause) the music. Called again whenever the volume changes so
  // dragging up from 0 starts it.
  const syncMusic = useCallback(() => {
    const { music } = getPlayers();
    music.volume = musicGain;
    if (musicGain > 0) music.play();
    else music.pause();
  }, [musicGain]);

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
      const v = getPlayers().sfx[s];
      const p = v.list[v.next];
      v.next = (v.next + 1) % v.list.length;
      p.volume = sfxGain;
      // Normally already rewound when it finished; only rewind here if this
      // voice is somehow still mid-sound.
      if (p.playing || p.currentTime > 0) void p.seekTo(0).catch(() => undefined);
      p.play();
    },
    [sfxGain],
  );

  return <SfxContext.Provider value={playSfx}>{children}</SfxContext.Provider>;
};
