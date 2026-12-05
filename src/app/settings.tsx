// Settings — design canvas. Pixel section heads, toggle rows, locked rows,
// links, data + reset, about.
import { router } from 'expo-router';
import { goBack } from '../navigation';
import React, { useEffect, useRef, useState } from 'react';
import { Linking, TextInput, View } from 'react-native';
import { Pressable } from '../components/Pressable';
import { Lock } from '../components/PartnerCard';
import { BtnP, BtnS, Coin, DevBadge, Header, Screen, Sheet, T, Toggle, usePalette } from '../components/ui';
import { COLORS, FONT } from '../constants/theme';
import { DIFFICULTIES, effectiveDifficulty, isBelow, minDifficultyForRank, difficultyDef } from '../constants/difficulty';
import { EXPERIENCE_LEVELS } from '../constants/experience';
import { type ExtrasMode } from '../constants/houseRules';
import { SURVEY_REWARD_COINS, surveyCompleted, surveyRewardAvailable } from '../constants/survey';
import {
  SUGGESTION_ERROR_LINE,
  SUGGESTION_HEADING,
  SUGGESTION_LINE,
  SUGGESTION_MAX,
  SUGGESTION_PLACEHOLDER,
  SUGGESTION_SENT_LINE,
} from '../constants/suggestion';
import { submitSuggestion } from '../services/suggestionSubmit';
import { useApp } from '../state/store';
import { useSfx } from '../audio/AudioProvider';

const GAME_LENGTHS = [
  { id: 'quick', label: 'Quick — 250' },
  { id: 'classic', label: 'Classic — 500' },
] as const;
const EXTRAS_COSTS = [
  { id: 'standard', label: 'Standard' },
  { id: 'double', label: 'Double' },
  { id: 'off', label: 'Don’t cost' },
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
  <T px size={12} style={{ marginTop: 18, marginBottom: 6 }} accessibilityRole="header">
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

/** Completed survey row: check + muted-but-legible text (same treatment as
 *  the Coin Shop done rows). Tapping opens the survey thank-you state; the
 *  survey screen no longer offers questions once completed, so there is no
 *  path from here to a second submission. */
const SurveyDoneRow: React.FC<{ onPress: () => void }> = ({ onPress }) => {
  const pal = usePalette();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="link"
      accessibilityLabel="Survey done"
      testID="settings-survey-done"
      style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, borderTopWidth: 2, borderColor: COLORS.line, minHeight: 48 }}
    >
      <View
        style={{
          width: 26,
          height: 26,
          borderRadius: 13,
          backgroundColor: pal.ok,
          borderWidth: 3,
          borderColor: COLORS.ink,
          alignItems: 'center',
          justifyContent: 'center',
        }}
        accessibilityElementsHidden
        importantForAccessibility="no"
      >
        <T x size={12} color="#fff" aria-hidden>
          ✓
        </T>
      </View>
      <T x size={15} color="#556070" style={{ flex: 1 }}>
        Survey done
      </T>
      <T x size={15} color="#556070" aria-hidden>
        ›
      </T>
    </Pressable>
  );
};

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
  // With a preview, the preview is the click (at the new level), so the
  // press itself stays quiet instead of clicking twice.
  const quiet = !!onPreview;
  const stepBtn = (label: string, delta: number, a11y: string) => (
    <Pressable
      sound={!quiet}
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
              sound={!quiet}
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

/** Experience: the level from the welcome screen. Picking one resets your
 *  difficulty choice to that level's starting difficulty. */
const ExperiencePicker: React.FC = () => {
  const { profile, setExperience } = useApp();
  return (
    <View style={{ paddingVertical: 8, borderTopWidth: 2, borderColor: COLORS.line, gap: 8 }}>
      <T x size={15}>
        Experience
      </T>
      <T size={12}>How much Spades you’ve played. It sets your starting difficulty below.</T>
      {EXPERIENCE_LEVELS.map((e) => {
        const on = e.id === profile.experience;
        return (
          <Pressable
            key={e.id}
            onPress={() => setExperience(e.id)}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            accessibilityLabel={`${e.label}. ${e.blurb}`}
            style={{
              borderWidth: 3,
              borderColor: COLORS.ink,
              borderRadius: 8,
              backgroundColor: on ? COLORS.sun : COLORS.paper,
              boxShadow: on ? undefined : `0 3px 0 ${COLORS.ink}`,
              paddingVertical: 8,
              paddingHorizontal: 10,
            }}
          >
            <T x size={15}>
              {e.label}
              {on ? ' ✓' : ''}
            </T>
            <T size={12}>{e.blurb}</T>
          </Pressable>
        );
      })}
    </View>
  );
};

/** Difficulty: your rank sets the minimum; pick harder for bigger win Coins. */
const DifficultyPicker: React.FC = () => {
  const { settings, updateSettings, rank } = useApp();
  const pal = usePalette();
  const floor = minDifficultyForRank(rank);
  const current = effectiveDifficulty(settings.difficulty, rank);
  return (
    <View style={{ paddingVertical: 8, borderTopWidth: 2, borderColor: COLORS.line, gap: 8 }}>
      <T x size={15}>
        Difficulty
      </T>
      <T size={12}>
        How well the other side plays. Harder wins pay more Coins. Your rank sets the minimum — Rank {rank} plays at least{' '}
        <T x size={12}>
          {difficultyDef(floor).name}
        </T>
        , and it goes up as you rank up.
      </T>
      {DIFFICULTIES.map((d) => {
        const locked = isBelow(d.id, floor);
        const on = d.id === current;
        return (
          <Pressable
            key={d.id}
            onPress={() => !locked && updateSettings({ difficulty: d.id })}
            disabled={locked}
            accessibilityRole="radio"
            accessibilityState={{ selected: on, disabled: locked }}
            accessibilityLabel={`${d.name}, win ${d.winCoins} Coins and ${d.winXp} XP${locked ? ', below your rank' : ''}`}
            style={{
              borderWidth: 3,
              borderColor: COLORS.ink,
              borderRadius: 8,
              backgroundColor: on ? COLORS.sun : COLORS.paper,
              boxShadow: on ? `0 0 0 3px ${pal.tomato}` : `0 3px 0 ${COLORS.ink}`,
              paddingVertical: 8,
              paddingHorizontal: 10,
              opacity: locked ? 0.5 : 1,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 10,
            }}
          >
            <View style={{ flex: 1 }}>
              <T x size={15}>
                {d.name}
                {on ? ' ✓' : ''}
              </T>
              <T size={12}>{locked ? `Below your rank — you're past ${d.name}.` : d.blurb}</T>
            </View>
            <View style={{ alignItems: 'flex-end', gap: 2 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Coin size={16} />
                <T x size={13}>
                  +{d.winCoins}
                </T>
              </View>
              <T size={11}>+{d.winXp} XP</T>
            </View>
          </Pressable>
        );
      })}
      <T size={12}>Coins and XP shown are for a win. A loss pays 5 Coins and less XP.</T>
    </View>
  );
};

export default function Settings() {
  const { settings, updateSettings, rank, resetAll, devUnlockAll, setRank, profile, surveyState } = useApp();
  const pal = usePalette();
  const playSfx = useSfx();
  const [confirmReset, setConfirmReset] = useState(false);
  const [suggestionText, setSuggestionText] = useState('');
  const [suggestionStatus, setSuggestionStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const sendSuggestion = async () => {
    if (!suggestionText.trim() || suggestionStatus === 'sending') return;
    setSuggestionStatus('sending');
    const ok = await submitSuggestion(suggestionText, { rank, gamesPlayed: profile.gamesPlayed });
    if (ok) {
      setSuggestionText('');
      setSuggestionStatus('sent');
    } else {
      setSuggestionStatus('error');
    }
  };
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
      {devUnlockAll ? (
        <>
          <DevBadge />
          <H t="Development" />
          <T size={13} style={{ paddingBottom: 6 }}>
            Choose your rank to test what each rank unlocks. Only in the dev build.
          </T>
          <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center', justifyContent: 'center' }}>
            <View style={{ width: 72 }}>
              <BtnS label="−" size={18} disabled={rank <= 1} onPress={() => setRank(rank - 1)} />
            </View>
            <T x size={16} center style={{ minWidth: 72 }}>
              Rank {rank}
            </T>
            <View style={{ width: 72 }}>
              <BtnS label="+" size={18} disabled={rank >= 20} onPress={() => setRank(rank + 1)} />
            </View>
          </View>
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
            {[1, 5, 10, 15].map((r) => (
              <View key={r} style={{ flex: 1 }}>
                <BtnS label={`Rank ${r}`} size={12} disabled={rank === r} onPress={() => setRank(r)} />
              </View>
            ))}
          </View>
          <T size={12} style={{ paddingTop: 6 }}>
            Rank 5: see your partner&apos;s promise. Rank 10: favourite partner + partner review. Rank 15:
            table themes + card backs.
          </T>
        </>
      ) : null}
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
      <ExperiencePicker />
      <DifficultyPicker />

      <H t="House rules" />
      <T size={12} style={{ paddingBottom: 6 }}>
        Your table, your rules. Everyone plays by them — your partner and the other side too. Applies to your next game.
      </T>
      <Toggle
        label="Lead spades anytime"
        sub="Spades can start a round any time"
        value={settings.houseRules.leadSpadesAnytime}
        onChange={(v) => updateSettings({ houseRules: { ...settings.houseRules, leadSpadesAnytime: v } })}
      />
      <Choice
        t="Extras cost"
        options={EXTRAS_COSTS}
        value={settings.houseRules.extras}
        onPick={(id) => updateSettings({ houseRules: { ...settings.houseRules, extras: id as ExtrasMode } })}
      />
      <T size={12} style={{ paddingBottom: 6 }}>
        {settings.houseRules.extras === 'double'
          ? 'Every 10 extras costs 200 instead of 100.'
          : settings.houseRules.extras === 'off'
            ? 'Extras don’t cost anything — win as many rounds as you like.'
            : 'Every 10 extras costs 100, like always.'}
      </T>
      <Toggle
        label="Blind go zero"
        sub="Promise zero before seeing your cards — +200 or −200. Big swing in a Quick game!"
        value={settings.houseRules.blindGoZero}
        onChange={(v) => updateSettings({ houseRules: { ...settings.houseRules, blindGoZero: v } })}
      />
      <Toggle
        label="First round: 2 of clubs starts"
        sub="The 2 of clubs starts the first round"
        value={settings.houseRules.firstRoundClub}
        onChange={(v) => updateSettings({ houseRules: { ...settings.houseRules, firstRoundClub: v } })}
      />

      <H t="Sound" />
      <Toggle label="Sound" sub="Mutes all music and sound effects" value={settings.sound} onChange={(v) => updateSettings({ sound: v })} />
      {settings.sound ? (
        <>
          <Volume t="Music" value={settings.musicVolume} onChange={(v) => updateSettings({ musicVolume: v })} />
          <Volume t="Sound effects" value={settings.sfxVolume} onChange={(v) => updateSettings({ sfxVolume: v })} onPreview={() => playSfx('click')} />
        </>
      ) : null}

      <H t="Feel" />
      <Toggle label="Haptics" sub="Taps when you play a card, win a round, and finish a deal" value={settings.haptics} onChange={(v) => updateSettings({ haptics: v })} />
      <Toggle
        label="Reduced motion"
        sub="Fades and instant counts instead of slides and shakes"
        value={settings.reducedMotion}
        onChange={(v) => updateSettings({ reducedMotion: v })}
      />
      <Toggle
        label="Table talk"
        sub="Crew members yell out on big moments: first spade, a save, a zero in danger"
        value={settings.tableTalk}
        onChange={(v) => updateSettings({ tableTalk: v })}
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

      <H t="Your say" />
      {surveyCompleted(surveyState) ? (
        <>
          <T size={13} style={{ paddingVertical: 6 }}>
            Thanks, your answers help decide what to build next.
          </T>
          <SurveyDoneRow onPress={() => router.push('/survey')} />
        </>
      ) : (
        <>
          <T size={13} style={{ paddingVertical: 6 }}>
            {surveyRewardAvailable(surveyState, profile.surveyRewardVersion ?? 0)
              ? `A few quick questions about playing with the crew. Finish and get ${SURVEY_REWARD_COINS} Coins. Anonymous: your answers help decide what to build next.`
              : 'A few quick questions about playing with the crew. Anonymous: your answers help decide what to build next.'}
          </T>
          <LinkRow t="Tell us what you think" onPress={() => router.push('/survey')} />
        </>
      )}

      <H t={SUGGESTION_HEADING} />
      <T size={13} style={{ paddingVertical: 6 }}>
        {SUGGESTION_LINE}
      </T>
      <TextInput
        multiline
        value={suggestionText}
        onChangeText={(t) => {
          setSuggestionText(t);
          if (suggestionStatus === 'sent' || suggestionStatus === 'error') setSuggestionStatus('idle');
        }}
        maxLength={SUGGESTION_MAX}
        placeholder={SUGGESTION_PLACEHOLDER}
        accessibilityLabel="Your suggestion"
        testID="suggestion-input"
        style={{
          minHeight: 96,
          borderWidth: 3,
          borderColor: COLORS.ink,
          borderRadius: 12,
          backgroundColor: COLORS.paper,
          boxShadow: `0 3px 0 ${COLORS.ink}`,
          padding: 12,
          fontFamily: FONT.body,
          fontSize: 15,
          lineHeight: 20,
          color: COLORS.ink,
          textAlignVertical: 'top',
        }}
      />
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 6 }}>
        <T size={12}>
          {suggestionStatus === 'sent'
            ? SUGGESTION_SENT_LINE
            : suggestionStatus === 'error'
              ? SUGGESTION_ERROR_LINE
              : ''}
        </T>
        <T size={12}>
          {suggestionText.length}/{SUGGESTION_MAX}
        </T>
      </View>
      <BtnP
        label={suggestionStatus === 'sending' ? 'SENDING…' : 'SEND'}
        size={12}
        disabled={!suggestionText.trim() || suggestionStatus === 'sending'}
        onPress={() => void sendSuggestion()}
        testID="suggestion-send"
        style={{ marginTop: 8 }}
      />

      <H t="Your data" />
      <T size={13} style={{ paddingVertical: 6 }}>
        Your rank, Coins, and partners live on this device. If the app closes mid-game, that game is forfeited — there is no resume. Survey answers and suggestions you send are the only things that leave the device: they are sent anonymously, with no name and no account.
      </T>
      <LinkRow t="Privacy Policy" onPress={() => Linking.openURL('https://backyard-spades-production.up.railway.app/privacy.html')} />
      <LinkRow t="Support & contact" onPress={() => Linking.openURL('https://backyard-spades-production.up.railway.app/support.html')} />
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
        Backyard Spades is a points-based backyard card game. No real-money gambling and no prizes: Coins can be earned by playing or bought in the Coin Shop, and never turn back into money.
      </T>
      <T size={13} style={{ paddingVertical: 6 }}>
        Version 1.0.0
      </T>
    </Screen>
  );
}
