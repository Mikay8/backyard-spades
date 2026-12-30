// Game Result — design canvas scorecard ticket. Partner portrait (happy or
// wince), final score, deal-by-deal rows, partner review, rank-up banner,
// Coins + XP, unlock card, Play Again / Home / Share sheet.
import { router } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, TextInput, View } from 'react-native';
import { Modal } from '../components/Modal';
import { Pressable } from '../components/Pressable';
import { BuySheet, InkLine, rankLine } from '../components/sheets';
import { Avatar, Bar, BtnP, BtnS, Coin, Frame, Hearts, IconBtn, Note, Panel, Screen, Sheet, T, Toast, coinsText } from '../components/ui';
import { CHEMISTRY_LEVELS } from '../constants/chemistry';
import { COLORS, FONT, PHONE_W } from '../constants/theme';
import { GO_ZERO_WIN_COINS_BONUS, GO_ZERO_WIN_XP_BONUS, PARTNERS, partnerById, xpProgressPct } from '../constants/partners';
import { BluffIntroPopup, RankUpPopup } from '../components/LevelPopups';
import { itemById, partnerFirstName } from '../constants/items';
import { houseRulesSummary, isStandardRules } from '../constants/houseRules';
import { SURVEY_PROMPT_BODY, SURVEY_VERSION, shouldShowSurveyPrompt } from '../constants/survey';
import { useApp } from '../state/store';
import {
  SHARE_REWARD_LINE,
  buildResultShareText,
  shareRewardAvailable,
  shareRewardDay,
  shareResultText,
} from '../services/shareResult';
import { REVIEW_PROMPT_DELAY_MS } from '../services/reviewPrompt';
import { difficultyDef, minDifficultyForRank } from '../constants/difficulty';
import { buildChallengeShareText, encodeChallenge, type ChallengeData } from '../engine/challenge';
import { BreakdownLines } from '../components/ScoreBreakdown';
import { sumBreakdowns } from '../engine/game';

const fmt = (n: number) => (n >= 0 ? `+${n}` : `−${Math.abs(n)}`);

export default function Result() {
  const { result, lastResult, profile, settings, surveyState, recordSurveyPromptShown, grantShareReward, maybeRequestReview, startChallenge, markBluffIntroSeen } = useApp();
  // Level popups, once per fresh result: Rank up (what it unlocked), then
  // Welcome to Hard when that rank moved you up to Hard or Expert and the
  // bluffing explainer hasn't been shown yet.
  const [bluffDue] = useState(() => {
    if (!result || result.challenge || profile.seenBluffIntro || !settings.lying) return false;
    const hardish = (d: string) => d === 'hard' || d === 'expert';
    return !hardish(minDifficultyForRank(result.rankBefore)) && hardish(minDifficultyForRank(result.rankAfter));
  });
  const [levelPopup, setLevelPopup] = useState<'rank' | 'bluff' | null>(() =>
    result && !result.challenge && result.rankAfter > result.rankBefore ? 'rank' : null,
  );
  const closeBluff = () => {
    markBluffIntroSeen();
    setLevelPopup(null);
  };
  const [share, setShare] = useState(false);
  const [shareGame, setShareGame] = useState(false);
  const [buyId, setBuyId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [surveyDismissed, setSurveyDismissed] = useState(false);
  const res = result ?? lastResult;
  const readOnly = result === null;
  // Survey prompt: due-ness is settled once when a fresh result lands
  // (recording the ask starts the snooze, which would otherwise hide the
  // pop-up the moment it is counted). Completing or skipping the survey
  // sets doneVersion, which hides the pop-up when the player comes back.
  // Every dismiss path (Not now, backdrop tap, system back) behaves the
  // same: the ask was already counted when the pop-up showed.
  const [surveyDue] = useState(
    () => result !== null && !result.challenge && shouldShowSurveyPrompt(surveyState, result.rankAfter, new Date()),
  );
  const surveyRecorded = useRef(false);
  useEffect(() => {
    if (surveyDue && !surveyRecorded.current) {
      surveyRecorded.current = true;
      recordSurveyPromptShown();
    }
  }, [surveyDue, recordSurveyPromptShown]);
  const showSurveyPrompt = surveyDue && !surveyDismissed && surveyState.doneVersion < SURVEY_VERSION && levelPopup === null;

  // Store-review request: once per install at Rank 5, after this screen
  // settles. Deferred to the next finished game when the survey prompt
  // shared this screen (surveyDue) or the share sheet is up, so prompts
  // never stack. Read-only last-result views never ask.
  const shareOpenRef = useRef(false);
  useEffect(() => {
    shareOpenRef.current = share;
  }, [share]);
  const reviewAttempted = useRef(false);
  useEffect(() => {
    if (!result || result.challenge || reviewAttempted.current) return undefined;
    const t = setTimeout(() => {
      reviewAttempted.current = true;
      void maybeRequestReview({
        rankBefore: result.rankBefore,
        rankAfter: result.rankAfter,
        surveyPromptShown: surveyDue || shareOpenRef.current,
      });
    }, REVIEW_PROMPT_DELAY_MS);
    return () => clearTimeout(t);
  }, [result, surveyDue, maybeRequestReview]);

  const p = partnerById(res?.partnerId ?? 'milo');
  const lastDeal = res?.deals[res.deals.length - 1];
  const [shareText, setShareText] = useState(() =>
    res
      ? buildResultShareText({
          partnerName: p.name,
          won: res.won,
          finalUs: res.finalUs,
          finalThem: res.finalThem,
          lastDeal,
        })
      : '',
  );

  if (!res) {
    return (
      <Screen contentStyle={{ paddingTop: 40, gap: 12 }}>
        <T x size={15}>
          No game result to show yet.
        </T>
        <BtnP label="BACK TO HOME" size={12} onPress={() => router.replace('/')} />
      </Screen>
    );
  }

  const rankedUp = res.rankAfter > res.rankBefore;
  const floorBefore = minDifficultyForRank(res.rankBefore);
  const floorAfter = minDifficultyForRank(res.rankAfter);
  const levelUp = floorAfter !== floorBefore ? floorAfter : null;
  const unlock = res.newlyBuyable[0] ?? null;
  const joined = res.newlyJoined?.[0] ?? null;
  const item = res.itemId ?? undefined;
  const inChallenge = !!res.challenge;
  // The code that deals this exact game again, with this result as the
  // score to beat.
  const gameData: ChallengeData = {
    seed: res.seed,
    partnerId: res.partnerId,
    itemId: res.itemId,
    opponents: res.opponents,
    difficulty: res.difficulty,
    rules: res.rules,
    target: res.target,
    senderWon: res.won,
    senderUs: res.finalUs,
    senderThem: res.finalThem,
    chemistryLevel: res.chemistryLevel,
    seePartnerPromise: res.seePartnerPromise,
    cloverDeals: res.cloverDeals,
    liesEnabled: res.liesEnabled,
  };
  const gameCode = encodeChallenge(gameData);
  const openGameShare = () => {
    setShareText(buildChallengeShareText(gameData, gameCode));
    setShareGame(true);
    setShare(true);
  };
  const openResultShare = () => {
    setShareText(
      buildResultShareText({ partnerName: p.name, won: res.won, finalUs: res.finalUs, finalThem: res.finalThem, lastDeal }),
    );
    setShareGame(false);
    setShare(true);
  };
  const playChallengeAgain = () => {
    if (!res.challenge) return;
    startChallenge({
      ...gameData,
      senderWon: res.challenge.senderWon,
      senderUs: res.challenge.senderUs,
      senderThem: res.challenge.senderThem,
    });
    router.replace('/game');
  };
  const challengeVerdict = res.challenge
    ? res.won && !res.challenge.senderWon
      ? 'You took a game they could not. The backyard is yours.'
      : !res.won && res.challenge.senderWon
        ? 'They keep the crown. Same cards, better day.'
        : res.finalUs - res.finalThem > res.challenge.senderUs - res.challenge.senderThem
          ? 'Same cards, bigger win. You take it.'
          : res.finalUs - res.finalThem < res.challenge.senderUs - res.challenge.senderThem
            ? 'Same cards, and they still edge it.'
            : 'Dead even. Run it back?'
    : null;
  const missedBy = lastDeal ? Math.max(0, lastDeal.usPromise - lastDeal.usWon) : 0;

  const doShare = async () => {
    // Close our sheet first: on iOS the system share sheet cannot present
    // cleanly over a Modal that is still up, so native waits out the
    // slide-down before presenting. Toasts stay honest: "Copied" only
    // when text really reached the clipboard, silence when the player
    // shared or cancelled.
    setShare(false);
    if (Platform.OS !== 'web') await new Promise((resolve) => setTimeout(resolve, 350));
    const { status } = await shareResultText(shareText);
    // Shared games earn no Coins, and that includes the share reward:
    // Share Back from a challenge result never pays.
    const reward = inChallenge ? 0 : await grantShareReward(status);
    if (reward > 0) setToast(`+${reward} Coins`);
    else if (status === 'copied') setToast('Copied');
    else if (status === 'failed') setToast('Couldn’t share — copy the text instead');
    setTimeout(() => setToast(null), 1600);
  };

  return (
    <Screen
      contentStyle={{ paddingTop: 18, paddingBottom: 28, gap: 14, flexGrow: 1 }}
      overlay={
        <>
          <Sheet visible={share} onClose={() => setShare(false)}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <T x size={18}>
                {shareGame ? 'Challenge friends with this deck' : 'Share your result'}
              </T>
              <IconBtn icon="close" label="Close" onPress={() => setShare(false)} />
            </View>
            <View style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
              <View style={{ width: 128, minHeight: 160, backgroundColor: COLORS.cream, borderWidth: 4, borderColor: COLORS.ink, padding: 8, alignItems: 'center', gap: 6 }}>
                <Avatar stem={p.portrait} size={shareGame ? 72 : 80} mood={res.won ? 'happy' : 'wince'} item={item} />
                <T px size={shareGame ? 10 : 12}>
                  {res.finalUs} to {res.finalThem}
                </T>
                {shareGame ? (
                  <T size={9} center>
                    {p.name}
                    {res.itemId ? ` · ${itemById(res.itemId)?.name}` : ''}
                  </T>
                ) : (
                  <T size={10} center>
                    +{res.coinsEarned} Coins
                  </T>
                )}
              </View>
              <TextInput
                multiline
                value={shareText}
                onChangeText={setShareText}
                accessibilityLabel="Share text"
                style={{ flex: 1, minHeight: 160, borderWidth: 3, borderColor: COLORS.ink, padding: 8, fontFamily: FONT.body, fontSize: 15, lineHeight: 20, color: COLORS.ink, backgroundColor: '#fff', textAlignVertical: 'top' }}
              />
            </View>
            <T size={12}>
              {shareGame
                ? 'Whoever opens this plays the same cards with the same partner and item. Tap the text to edit it before sending.'
                : 'Tap the text to edit it before sending. The share never shows card order or the deck.'}
            </T>
            {!inChallenge && shareRewardAvailable(profile.lastShareRewardDate, shareRewardDay(new Date())) ? (
              <T size={12}>{SHARE_REWARD_LINE}</T>
            ) : null}
            <BtnP label="SHARE" size={12} onPress={() => void doShare()} />
          </Sheet>
          <RankUpPopup
            visible={levelPopup === 'rank'}
            rankBefore={res.rankBefore}
            rankAfter={res.rankAfter}
            xpPct={xpProgressPct(profile.xp)}
            xpLine={rankLine(res.rankAfter, profile.xp)}
            unlocked={PARTNERS.filter((q) => q.unlockRank > res.rankBefore && q.unlockRank <= res.rankAfter)}
            owned={profile.owned}
            levelUp={levelUp}
            nextNeighbor={PARTNERS.filter((q) => q.unlockRank > res.rankAfter).sort((a, b) => a.unlockRank - b.unlockRank)[0] ?? null}
            step={bluffDue ? '1 of 2' : null}
            onOpenPartner={(id) => {
              setLevelPopup(bluffDue ? 'bluff' : null);
              router.push({ pathname: '/partner', params: { id } });
            }}
            onNext={() => setLevelPopup(bluffDue ? 'bluff' : null)}
          />
          <BluffIntroPopup
            visible={levelPopup === 'bluff'}
            step={bluffDue ? '2 of 2' : null}
            onClose={closeBluff}
            onSettings={() => {
              closeBluff();
              router.push('/settings');
            }}
          />
          <BuySheet partnerId={buyId} onClose={() => setBuyId(null)} onBought={(id) => setToast(`${partnerById(id).name} joined the crew.`)} />
          <Toast text={toast} />
          <Modal transparent visible={showSurveyPrompt} animationType="fade" onRequestClose={() => setSurveyDismissed(true)}>
            <View
              style={{
                flex: 1,
                backgroundColor: COLORS.scrim,
                alignItems: 'center',
                justifyContent: 'center',
                paddingHorizontal: 18,
              }}
            >
              <Pressable
                sound={false}
                style={StyleSheet.absoluteFill}
                onPress={() => setSurveyDismissed(true)}
                accessibilityLabel="Close"
                testID="survey-prompt-backdrop"
              />
              <View
                style={{
                  width: '100%',
                  maxWidth: PHONE_W - 36,
                  backgroundColor: COLORS.paper,
                  borderWidth: 4,
                  borderColor: COLORS.tomato,
                  borderRadius: 14,
                  boxShadow: `0 6px 0 ${COLORS.tomato}`,
                  padding: 18,
                  gap: 10,
                }}
                accessibilityViewIsModal
              >
                <T x size={19} accessibilityRole="header">
                  Got 30 seconds?
                </T>
                <T size={14}>{SURVEY_PROMPT_BODY}</T>
                <BtnP
                  label="SURE, ASK ME"
                  size={12}
                  onPress={() => {
                    setSurveyDismissed(true);
                    router.push('/survey');
                  }}
                  testID="survey-prompt-sure"
                />
                <BtnS label="Not now" onPress={() => setSurveyDismissed(true)} testID="survey-prompt-not-now" />
              </View>
            </View>
          </Modal>
        </>
      }
    >
      <T px size={12} center>
        BACKYARD SPADES • SCORECARD
      </T>

      <Panel style={{ padding: 14, borderRadius: 6 }}>
        <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
          <Frame stem={p.portrait} size={80} mood={res.won ? 'happy' : 'wince'} item={item} label={p.name} />
          <View style={{ flex: 1 }}>
            <T px size={14} accessibilityRole="header">
              {res.solo
                ? res.solo.place === 1
                  ? 'You took the solo table'
                  : `Solo table: ${res.solo.place === 2 ? '2nd' : res.solo.place === 3 ? '3rd' : '4th'} place`
                : res.won
                  ? 'You won the game'
                  : 'They won the game'}
            </T>
            <T px size={20} style={{ marginTop: 6 }}>
              {res.solo ? `${res.finalUs} points` : `${res.finalUs} to ${res.finalThem}`}
            </T>
          </View>
        </View>
        {res.solo ? (
          <View testID="solo-standings" style={{ gap: 4, marginTop: 8 }}>
            <T px size={12}>FINAL STANDINGS</T>
            {res.solo.standings.map((row) => (
              <View key={row.seat} testID={`solo-game-breakdown-${row.seat}`} style={{ gap: 1 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <T size={15} x={row.seat === 0}>
                    {row.place === 1 ? '1st' : row.place === 2 ? '2nd' : row.place === 3 ? '3rd' : '4th'} {row.name}
                  </T>
                  <T px size={13}>{row.points}</T>
                </View>
                <View style={{ marginLeft: 14 }}>
                  <BreakdownLines
                    b={sumBreakdowns(res.deals.map((d) => d.seatBreakdown?.[row.seat]))}
                    size={12}
                    labels={{ promise: 'Promises' }}
                  />
                </View>
              </View>
            ))}
          </View>
        ) : null}
        <InkLine />
        {res.deals.map((d) => {
          const blindLine = (seat: number, name: string) =>
            d.blindZeros?.[seat] ? `${name} went zero blind (${fmt((d.seatWon?.[seat] ?? 0) === 0 ? 200 : -200)})` : null;
          const blindLines = [
            blindLine(0, 'You'),
            blindLine(2, partnerFirstName(p.id)),
            d.blindZeros?.[1] || d.blindZeros?.[3]
              ? `The other side went zero blind (${fmt(
                  [1, 3].reduce((sum, s) => sum + (d.blindZeros?.[s] ? ((d.seatWon?.[s] ?? 0) === 0 ? 200 : -200) : 0), 0),
                )})`
              : null,
          ].filter(Boolean) as string[];
          return (
            <View key={d.deal} style={{ paddingVertical: 3 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <T size={13} style={{ width: 62 }}>
                  Deal {d.deal}
                </T>
                <T size={13} style={{ flex: 1 }}>
                  {res.solo ? `You promised ${d.seatPromises?.[0] ?? d.usPromise} • Won ${d.seatWon?.[0] ?? d.usWon}` : `Promised ${d.usPromise} • Won ${d.usWon}`}
                </T>
                <T px size={12}>
                  {fmt(res.solo ? d.seatPoints?.[0] ?? d.usPoints : d.usPoints)}
                </T>
              </View>
              {blindLines.map((line) => (
                <T key={line} size={12} style={{ marginLeft: 62 }}>
                  {line}
                </T>
              ))}
            </View>
          );
        })}
        {!res.solo ? (
          <View testID="game-breakdown" style={{ flexDirection: 'row', gap: 16, marginTop: 6 }}>
            <View style={{ flex: 1, gap: 1 }}>
              <T px size={11}>YOU · {res.finalUs}</T>
              <BreakdownLines b={sumBreakdowns(res.deals.map((d) => d.usBreakdown))} size={12} labels={{ promise: 'Promises' }} />
            </View>
            <View style={{ flex: 1, gap: 1 }}>
              <T px size={11}>THEM · {res.finalThem}</T>
              <BreakdownLines b={sumBreakdowns(res.deals.map((d) => d.themBreakdown))} size={12} labels={{ promise: 'Promises' }} />
            </View>
          </View>
        ) : null}
        {res.rules && !isStandardRules(res.rules) ? (
          <T size={12} style={{ marginTop: 4 }}>
            House rules: {houseRulesSummary(res.rules)}
          </T>
        ) : null}
        <InkLine />
        <T x size={15}>
          {res.partnerReview}
        </T>
        {res.partnerReview2 ? (
          <T size={14} style={{ marginTop: 4 }}>
            {res.partnerReview2}
          </T>
        ) : null}
        {!res.won && lastDeal && missedBy > 0 ? (
          <T size={14} style={{ marginTop: 6 }}>
            Close — you missed your promise by {missedBy} round{missedBy === 1 ? '' : 's'} in Deal {lastDeal.deal}.
          </T>
        ) : null}
      </Panel>

      {res.challenge ? (
        <Panel style={{ padding: 12, borderRadius: 6 }}>
          <T px size={12}>SHARED GAME</T>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 }}>
            <T size={14}>You</T>
            <T px size={13}>
              {res.won ? 'Won' : 'Lost'} {res.finalUs} to {res.finalThem}
            </T>
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 2 }}>
            <T size={14}>Them</T>
            <T px size={13}>
              {res.challenge.senderWon ? 'Won' : 'Lost'} {res.challenge.senderUs} to {res.challenge.senderThem}
            </T>
          </View>
          <T x size={14} style={{ marginTop: 8 }}>
            {challengeVerdict}
          </T>
          <T size={12} style={{ marginTop: 4 }}>
            Shared games earn no Coins, XP, or chemistry. Bragging rights only.
          </T>
        </Panel>
      ) : null}

      {rankedUp ? (
        <View style={{ backgroundColor: COLORS.sun, borderWidth: 4, borderColor: COLORS.ink, borderRadius: 8, paddingVertical: 10, paddingHorizontal: 12 }}>
          <T x size={15}>
            {joined
              ? `Rank ${res.rankAfter} reached: ${joined.name} joined the crew!`
              : unlock
                ? `Rank ${res.rankAfter} reached — ${unlock.name} is ready to buy!`
                : `Rank ${res.rankAfter} reached!`}
          </T>
          {levelUp ? (
            <T size={14} style={{ marginTop: 4 }}>
              The other side gets tougher: you now play at {difficultyDef(levelUp).name} or harder — wins pay {difficultyDef(levelUp).winCoins} Coins and {difficultyDef(levelUp).winXp} XP.
            </T>
          ) : null}
        </View>
      ) : null}

      {!inChallenge ? (
        <>
          <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
            <Coin size={27} />
        <T px size={13}>
          +{res.coinsEarned} Coins
        </T>
        <T size={13} style={{ opacity: 0.8 }}>
          → {coinsText(profile.coins)} Coins
        </T>
      </View>
      {res.difficulty ? (
        <T size={13} style={{ marginTop: -8 }}>
          {res.solo
            ? `${difficultyDef(res.difficulty).name} solo table. Rewards pay by placement: 1st takes the win rate, 2nd half, 3rd and 4th the loss rate.`
            : `${difficultyDef(res.difficulty).name} game. ${res.won ? `A win at this level pays ${difficultyDef(res.difficulty).winCoins} Coins and ${difficultyDef(res.difficulty).winXp} XP` : `A loss at this level pays 5 Coins and ${difficultyDef(res.difficulty).lossXp} XP`}.`}
        </T>
      ) : null}
      <View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <T x size={13}>
            +{res.xpEarned} XP
          </T>
          <T x size={13}>
            {rankLine(res.rankAfter, profile.xp)}
          </T>
        </View>
        <Bar pct={xpProgressPct(profile.xp)} style={{ marginTop: 6 }} />
      </View>
      {res.playerWentZeroClean ? <T size={13}>Go zero and won none: +{GO_ZERO_WIN_XP_BONUS} XP and +{GO_ZERO_WIN_COINS_BONUS} Coins included.</T> : null}
      {res.favouriteBonus > 0 ? <T size={13}>Best Friend bonus: +{res.favouriteBonus} Coins included.</T> : null}
      {res.liesCaught > 0 ? (
        <T size={13}>
          The Private Eye caught you sneaking a card {res.liesCaught === 1 ? 'once' : `${res.liesCaught} times`}.
        </T>
      ) : null}

      {!res.solo ? (
      <Panel style={{ padding: 12 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <T x size={13}>You and {partnerFirstName(p.id)}</T>
          <T x size={13}>+{res.chemistry.total} chemistry</T>
        </View>
        {res.chemistry.lines.map((l) => (
          <View key={l.label} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 2 }}>
            <T size={13}>{l.label}</T>
            <T x size={13}>+{l.points}</T>
          </View>
        ))}
        {res.chemistry.capped ? <T size={12}>Chemistry is capped at +10 per game.</T> : null}
        <Bar pct={res.chemistry.to} kind="trust" height={14} label={`Chemistry ${res.chemistry.to} of 100`} style={{ marginTop: 8 }} />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 }}>
          <T size={12}>
            {res.chemistry.from} → {res.chemistry.to} — {res.chemistry.levelName}
          </T>
          <Hearts chemistry={res.chemistry.to} />
        </View>
        {res.chemistry.leveled ? (
          <View style={{ backgroundColor: COLORS.sun, borderWidth: 3, borderColor: COLORS.ink, borderRadius: 8, padding: 10, marginTop: 8 }}>
            <T x size={14}>{res.chemistry.levelName} unlocked!</T>
            <T size={13} style={{ marginTop: 3 }}>
              {CHEMISTRY_LEVELS.find((l) => l.name === res.chemistry.levelName)?.unlock}
            </T>
          </View>
        ) : null}
      </Panel>
      ) : null}
        </>
      ) : null}

      {!readOnly && unlock && !profile.owned.includes(unlock.id) ? (
        <Panel style={{ flexDirection: 'row', gap: 10, padding: 10, alignItems: 'center' }}>
          <Avatar stem={unlock.portrait} size={80} />
          <View style={{ flex: 1 }}>
            <T x size={15}>
              {unlock.name}
            </T>
            <T size={12}>{unlock.price} Coins</T>
          </View>
          <BtnS label="Buy" size={14} style={{ width: 72, minHeight: 44 }} onPress={() => setBuyId(unlock.id)} />
        </Panel>
      ) : null}
      {readOnly ? <Note>This is your last game’s scorecard.</Note> : null}

      {/* Buttons settle at the bottom on tall screens. */}
      <View style={{ flex: 1 }} />
      {!readOnly && inChallenge ? (
        <>
          <BtnP label="PLAY IT AGAIN" onPress={playChallengeAgain} testID="play-challenge-again" />
          <BtnS label="Share Back" onPress={openGameShare} testID="share-back" style={{ backgroundColor: COLORS.gold }} />
        </>
      ) : !readOnly ? (
        <BtnP label="PLAY AGAIN" onPress={() => router.push({ pathname: '/pick', params: { partner: res.partnerId } })} testID="play-again" />
      ) : null}
      {!inChallenge && !res.solo ? (
        <BtnS
          label="Challenge Friends With This Deck"
          onPress={openGameShare}
          testID="share-this-game"
          style={{ backgroundColor: COLORS.gold }}
        />
      ) : null}
      <BtnS label="Back to Home" onPress={() => router.replace('/')} />
      {!inChallenge ? <BtnS label="Share Result" onPress={openResultShare} /> : null}
    </Screen>
  );
}
