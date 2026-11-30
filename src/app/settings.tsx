// Settings — design canvas. Pixel section heads, toggle rows, locked rows,
// links, data + reset, about.
import { router } from 'expo-router';
import { goBack } from '../navigation';
import React, { useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Lock } from '../components/PartnerCard';
import { BtnS, Header, Screen, Sheet, T, Toggle, usePalette } from '../components/ui';
import { COLORS } from '../constants/theme';
import { useApp } from '../state/store';
import { useSfx } from '../audio/AudioProvider';

const GAME_LENGTHS = [
  { id: 'quick', label: 'Quick — 250' },
  { id: 'classic', label: 'Classic — 500' },
] as const;
const TABLE_THEMES = [
  { id: 'check', label: 'Picnic Check' },
  { id: 'grass', label: 'Grass' },
  { id: 'wood', label: 'Wood' },
] as const;
const CARD_BACKS = [
  { id: 'check', label: 'Picnic Check' },
  { id: 'green', label: 'Green' },
  { id: 'navy', label: 'Navy' },
] as const;

const H: React.FC<{ t: string }> = ({ t }) => (
  <T px size={10} style={{ marginTop: 18, marginBottom: 6 }} accessibilityRole="header">
    {t}
  </T>
);

const LinkRow: React.FC<{ t: string; onPress: () => void }> = ({ t, onPress }) => (
  <Pressable
    onPress={onPress}
    accessibilityRole="link"
    style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 12, borderTopWidth: 2, borderColor: COLORS.line, minHeight: 48 }}
  >
    <T x size={15}>
      {t}
    </T>
    <T x size={15} aria-hidden>
      ›
    </T>
  </Pressable>
);

const LockedRow: React.FC<{ t: string; sub: string }> = ({ t, sub }) => (
  <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center', paddingVertical: 8, borderTopWidth: 2, borderColor: COLORS.line, minHeight: 52, opacity: 0.75 }}>
    <Lock size={18} />
    <View>
      <T x size={15}>
        {t}
      </T>
      <T size={12}>{sub}</T>
    </View>
  </View>
);

const Choice: React.FC<{ t: string; options: readonly { id: string; label: string }[]; value: string; onPick: (id: string) => void }> = ({
  t,
  options,
  value,
  onPick,
}) => (
  <View style={{ paddingVertical: 8, borderTopWidth: 2, borderColor: COLORS.line }}>
    <T x size={15}>
      {t}
    </T>
    <View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
      {options.map((o) => (
        <Pressable
          key={o.id}
          onPress={() => onPick(o.id)}
          accessibilityRole="radio"
          accessibilityState={{ selected: value === o.id }}
          style={{ flex: 1, minHeight: 44, borderWidth: 3, borderColor: COLORS.ink, borderRadius: 6, backgroundColor: value === o.id ? COLORS.sun : COLORS.paper, alignItems: 'center', justifyContent: 'center' }}
        >
          <T x size={12}>
            {o.label}
          </T>
        </Pressable>
      ))}
    </View>
  </View>
);

const STEPS = 10;

/** Pixel volume meter: tap a bar to set the level, − / + to step it. */
const Volume: React.FC<{ t: string; value: number; onChange: (v: number) => void; onPreview?: () => void }> = ({ t, value, onChange, onPreview }) => {
  const set = (v: number) => {
    const next = Math.max(0, Math.min(STEPS, v));
    if (next !== value) onChange(next);
  };
  // Play the effect after the new level is saved so the preview is at that level.
  const previewRef = useRef(false);
  useEffect(() => {
    if (previewRef.current) onPreview?.();
    previewRef.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  const stepBtn = (label: string, delta: number, a11y: string) => (
    <Pressable
      onPress={() => set(value + delta)}
      accessibilityRole="button"
      accessibilityLabel={`${a11y} ${t.toLowerCase()}`}
      hitSlop={6}
      style={{ width: 36, height: 36, borderWidth: 3, borderColor: COLORS.ink, borderRadius: 6, backgroundColor: COLORS.paper, alignItems: 'center', justifyContent: 'center' }}
    >
      <T x size={16}>
        {label}
      </T>
    </Pressable>
  );
  return (
    <View style={{ paddingVertical: 8, borderTopWidth: 2, borderColor: COLORS.line }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <T x size={15}>
          {t}
        </T>
        <T x size={13}>{value === 0 ? 'Off' : `${value * 10}%`}</T>
      </View>
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={`${t} volume`}
        accessibilityValue={{ min: 0, max: STEPS, now: value, text: value === 0 ? 'Off' : `${value * 10} percent` }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => set(value + (e.nativeEvent.actionName === 'increment' ? 1 : -1))}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 }}
      >
        {stepBtn('−', -1, 'Lower')}
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'flex-end', gap: 3, height: 36 }}>
          {Array.from({ length: STEPS }, (_, i) => (
            <Pressable
              key={i}
              onPress={() => set(i + 1 === value ? i : i + 1)}
              accessibilityElementsHidden
              importantForAccessibility="no"
              style={{ flex: 1, height: '100%', justifyContent: 'flex-end' }}
            >
              <View
                style={{
                  height: `${30 + i * 7}%`,
                  borderWidth: 2,
                  borderColor: COLORS.ink,
                  borderRadius: 2,
                  backgroundColor: i < value ? COLORS.sun : COLORS.toggleOff,
                }}
              />
            </Pressable>
          ))}
        </View>
        {stepBtn('+', 1, 'Raise')}
      </View>
    </View>
  );
};

export default function Settings() {
  const { settings, updateSettings, rank, resetAll } = useApp();
  const pal = usePalette();
  const playSfx = useSfx();
  const [confirmReset, setConfirmReset] = useState(false);
  const unlocked = rank >= 15;

  return (
    <Screen
      header={<Header title="SETTINGS" onBack={() => goBack()} />}
      overlay={
        <Sheet visible={confirmReset} onClose={() => setConfirmReset(false)}>
          <T x size={18}>
            Reset everything?
          </T>
          <T size={14}>Your rank, Coins, and partners will be gone. This can’t be undone.</T>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <BtnS label="Cancel" onPress={() => setConfirmReset(false)} />
            </View>
            <View style={{ flex: 1 }}>
              <BtnS
                label="Reset"
                danger
                onPress={() => {
                  setConfirmReset(false);
                  resetAll();
                  router.replace('/');
                }}
              />
            </View>
          </View>
        </Sheet>
      }
    >
      <H t="Game" />
      <Choice
        t="Game length"
        options={GAME_LENGTHS}
        value={settings.gameLength}
        onPick={(id) => updateSettings({ gameLength: id as typeof settings.gameLength })}
      />
      <T size={12} style={{ paddingBottom: 6 }}>
        {settings.gameLength === 'quick' ? 'Quick: first to 250 wins — about half as many deals.' : 'Classic: first to 500 wins.'} Applies to your next game.
      </T>

      <H t="Sound" />
      <Toggle label="Sound" sub="Mutes all music and sound effects" value={settings.sound} onChange={(v) => updateSettings({ sound: v })} />
      {settings.sound ? (
        <>
          <Volume t="Music" value={settings.musicVolume} onChange={(v) => updateSettings({ musicVolume: v })} />
          <Volume t="Sound effects" value={settings.sfxVolume} onChange={(v) => updateSettings({ sfxVolume: v })} onPreview={() => playSfx('card')} />
        </>
      ) : null}

      <H t="Feel" />
      <Toggle label="Haptics" sub="Light tap on card land" value={settings.haptics} onChange={(v) => updateSettings({ haptics: v })} />
      <Toggle
        label="Reduced motion"
        sub="Fades and instant counts instead of slides and shakes"
        value={settings.reducedMotion}
        onChange={(v) => updateSettings({ reducedMotion: v })}
      />

      <H t="Reading the cards" />
      <Toggle
        label="Colour-vision mode"
        sub="Shapes and patterns first, never colour alone"
        value={settings.colourVision}
        onChange={(v) => updateSettings({ colourVision: v })}
      />
      <Toggle
        label="Large cards"
        sub="Fewer cards visible — bigger to read"
        value={settings.cardSize === 'large'}
        onChange={(v) => updateSettings({ cardSize: v ? 'large' : 'normal' })}
      />

      <H t="Table" />
      {unlocked ? (
        <>
          <Choice t="Table theme" options={TABLE_THEMES} value={settings.tableTheme} onPick={(id) => updateSettings({ tableTheme: id as typeof settings.tableTheme })} />
          <Choice t="Card back" options={CARD_BACKS} value={settings.cardBack} onPick={(id) => updateSettings({ cardBack: id as typeof settings.cardBack })} />
        </>
      ) : (
        <>
          <LockedRow t="Table theme" sub="Reach Rank 15 — Picnic Check / Grass / Wood" />
          <LockedRow t="Card back" sub="Reach Rank 15 — 3 backs, cosmetic only" />
        </>
      )}

      <H t="Learn the game" />
      <LinkRow t="Interactive Tutorial" onPress={() => router.push('/tutorial')} />
      <LinkRow t="How to Play" onPress={() => router.push('/howto')} />

      <H t="Your data" />
      <T size={13} style={{ paddingVertical: 6 }}>
        Your rank, Coins, and partners live on this device. If the app closes mid-game, that game is forfeited — there is no resume.
      </T>
      <Pressable
        onPress={() => setConfirmReset(true)}
        accessibilityRole="button"
        style={{ marginVertical: 6, borderWidth: 3, borderColor: pal.bad, borderRadius: 8, padding: 12, minHeight: 48, alignItems: 'center' }}
      >
        <T x size={15} color={pal.bad}>
          Reset all data
        </T>
      </Pressable>

      <H t="About" />
      <T size={13} style={{ paddingVertical: 6 }}>
        Backyard Spades is a points-based family card game. No real-money gambling, no prizes, no in-app purchases of currency.
      </T>
      <T size={13} style={{ paddingVertical: 6 }}>
        Version 1.0.0
      </T>
    </Screen>
  );
}
