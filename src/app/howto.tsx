// How to Play — design canvas. Numbered, colour-headed panels with little
// worked examples. The "Know Spades?" box at the bottom is the ONLY place the
// old Spades words (bid / trick / trump / bag / nil) may appear.
import { router } from 'expo-router';
import { goBack } from '../navigation';
import React from 'react';
import { View } from 'react-native';
import { IMAGES } from '../assets/images';
import { BtnP, BtnS, Coin, Divider, Frame, Header, MiniCard, Pix, Screen, T, usePalette, ItemIcon } from '../components/ui';
import { COLORS } from '../constants/theme';
import { ITEMS } from '../constants/items';
import { PARTNERS, STAT_BLURBS, STAT_LABELS, STAT_ORDER, partnerById } from '../constants/partners';
import { targetFor, useApp } from '../state/store';
import { loseFloor } from '../engine/scoring';
import { DIFFICULTIES } from '../constants/difficulty';
import { activeRuleLines, extrasCostPer10, isStandardRules } from '../constants/houseRules';
import { type Card } from '../engine/cards';

const c = (suit: Card['suit'], rank: number): Card => ({ suit, rank });

const HP: React.FC<{ n?: number; title?: string; color?: string; bg?: string; children: React.ReactNode }> = ({ n, title, color, bg, children }) => (
  <View style={{ backgroundColor: bg ?? COLORS.paper, borderWidth: 4, borderColor: COLORS.ink, borderRadius: 10, overflow: 'hidden', boxShadow: `0 4px 0 ${COLORS.ink}` }}>
    {title ? (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, paddingHorizontal: 12, backgroundColor: color, borderBottomWidth: 4, borderColor: COLORS.ink }}>
        <View style={{ minWidth: 30, height: 30, paddingHorizontal: 3, backgroundColor: COLORS.paper, borderWidth: 3, borderColor: COLORS.ink, borderRadius: 6, alignItems: 'center', justifyContent: 'center' }}>
          <T px size={12}>
            {n}
          </T>
        </View>
        <T x size={16} color="#fff" accessibilityRole="header">
          {title}
        </T>
      </View>
    ) : null}
    <View style={{ padding: 12, gap: 8 }}>{children}</View>
  </View>
);

const Bub: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <View style={{ backgroundColor: COLORS.note, borderWidth: 3, borderColor: COLORS.ink, borderRadius: 8, paddingVertical: 5, paddingHorizontal: 8 }}>
    <T size={12} center>
      {children}
    </T>
  </View>
);

const HNote: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <View style={{ backgroundColor: COLORS.noteSoft, borderRadius: 6, paddingVertical: 7, paddingHorizontal: 9 }}>
    <T size={12}>{children}</T>
  </View>
);

const HRow: React.FC<{ l: string; r: string; ok?: boolean }> = ({ l, r, ok }) => {
  const pal = usePalette();
  return (
    <View>
      <Divider />
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8, alignItems: 'center', paddingVertical: 5 }}>
        <T size={12} style={{ flex: 1 }}>
          {l}
        </T>
        <T x size={14} color={ok ? pal.ok : pal.bad} style={{ flexShrink: 1, maxWidth: '45%', textAlign: 'right' }}>
          {r}
        </T>
      </View>
    </View>
  );
};

const Row: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap' }}>{children}</View>
);

export default function HowToPlay() {
  const { profile, settings } = useApp();
  const target = targetFor(settings);
  const pal = usePalette();
  const pk = partnerById(profile.picked);
  return (
    <Screen
      header={<Header title="HOW TO PLAY" onBack={() => goBack('/')} right={<Pix uri={IMAGES['s-S']} size={28} />} />}
      contentStyle={{ paddingTop: 4, gap: 14 }}
    >
      <HP n={1} title="The goal" color="#c9432a">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <T px size={22} color={pal.tomato}>
            {target}
          </T>
          <T size={14} style={{ flex: 1 }}>
            Win the rounds you promised. First team to <T x>{target} points</T> wins the game{settings.gameLength === 'quick' ? ' (Quick game)' : ''}.
          </T>
        </View>
        <Row>
          <View style={{ borderWidth: 3, borderColor: COLORS.ink, borderRadius: 20, paddingVertical: 6, paddingHorizontal: 10, backgroundColor: '#cfe9d4' }}>
            <T x size={12}>
              You + Partner
            </T>
          </View>
          <T px size={12}>
            VS
          </T>
          <View style={{ borderWidth: 3, borderColor: COLORS.ink, borderRadius: 20, paddingVertical: 6, paddingHorizontal: 10, backgroundColor: '#f4cfc6' }}>
            <T x size={12}>
              The other side
            </T>
          </View>
        </Row>
      </HP>

      <HP n={2} title="The table" color="#2f6f8a">
        <View style={{ alignItems: 'center', gap: 6 }}>
          <View style={{ alignItems: 'center' }}>
            <Frame stem={pk.portrait} size={48} />
            <T x size={11}>
              Your partner
            </T>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'stretch' }}>
            <View style={{ flex: 1, alignItems: 'center' }}>
              <Frame stem="jane" size={48} />
              <T x size={11}>
                Other side
              </T>
            </View>
            <View style={{ flex: 1, backgroundColor: '#e9d9a8', borderWidth: 3, borderStyle: 'dashed', borderColor: COLORS.ink, borderRadius: 8, paddingVertical: 14, alignItems: 'center' }}>
              <T x size={12}>
                Table
              </T>
            </View>
            <View style={{ flex: 1, alignItems: 'center' }}>
              <Frame stem="george" size={48} />
              <T x size={11}>
                Other side
              </T>
            </View>
          </View>
          <View style={{ backgroundColor: COLORS.sun, borderWidth: 3, borderColor: COLORS.ink, borderRadius: 8, paddingVertical: 8, paddingHorizontal: 30 }}>
            <T x size={13}>
              You
            </T>
          </View>
        </View>
        <T size={13}>You and your partner sit across from each other and share one score.</T>
      </HP>

      <HP n={3} title="Promise" color="#b8571a">
        <T size={14}>Before each deal, say how many rounds you think you’ll win. Count your aces and high spades.</T>
        <Row>
          <MiniCard card={c('S', 14)} />
          <MiniCard card={c('S', 13)} />
          <MiniCard card={c('H', 14)} />
          <T px size={12}>
            =
          </T>
          <Bub>
            3 likely winners{'\n'}
            <T x size={12}>
              Promise 3
            </T>
          </Bub>
        </Row>
        <HNote>
          Promise <T x size={12}>0</T> = going zero. Win none: <T x size={12} color={pal.ok}>+100</T>. Win even one:{' '}
          <T x size={12} color={pal.bad}>
            −100
          </T>
          .
          {settings.houseRules.blindGoZero ? (
            <>
              {'\n'}House rule on: you may promise zero <T x size={12}>before seeing your cards</T> — win none for{' '}
              <T x size={12} color={pal.ok}>
                +200
              </T>
              , win one for{' '}
              <T x size={12} color={pal.bad}>
                −200
              </T>
              .
            </>
          ) : null}
        </HNote>
      </HP>

      <HP n={4} title="A round" color="#1f7a70">
        <T size={14}>Everyone plays one card. Follow the suit if you can. The highest card of that suit takes the pile.</T>
        <Row>
          <MiniCard card={c('H', 10)} />
          <MiniCard card={c('H', 7)} />
          <MiniCard card={c('H', 12)} win />
          <MiniCard card={c('H', 4)} />
        </Row>
        <T x size={12} center>
          Hearts led — the Queen takes the round
        </T>
        <Row>
          <MiniCard card={c('H', 9)} />
          <MiniCard card={c('S', 2)} win />
          <MiniCard card={c('H', 13)} />
          <Bub>
            Spades beat{'\n'}
            <T x size={12}>
              everything
            </T>
          </Bub>
        </Row>
        <HNote>
          {settings.houseRules.leadSpadesAnytime
            ? 'House rule on: spades can start a round any time.'
            : 'You can’t start a round with a spade until one has been played.'}
          {settings.houseRules.firstRoundClub ? ' The 2 of clubs starts the first round of each deal.' : ''}
        </HNote>
      </HP>

      <HP n={5} title="Scoring" color="#7a5aa8">
        <T size={14}>
          Make your team promise: <T x>10 points per round promised</T>, plus 1 per extra. Miss it: lose 10 per round promised.
        </T>
        <View>
          <HRow l="Promise 3 + 4 = 7, win 7" r="+70" ok />
          <HRow l="Promise 9, win 10 (1 extra)" r="+91" ok />
          <HRow l="Promise 8, win 6" r="−80" />
          <HRow l="Goes zero, wins none, team makes 6" r="+160" ok />
          <HRow l="Goes zero but wins 1" r="−40" />
          {settings.houseRules.extras === 'off' ? (
            <HRow l="8 extras banked, win 3 more" r="no cost" ok />
          ) : (
            <HRow l="8 extras banked, win 3 more" r={`−${extrasCostPer10(settings.houseRules.extras)}`} />
          )}
        </View>
        <T size={12}>
          {settings.houseRules.extras === 'off'
            ? 'Extras don’t cost anything with your house rules on.'
            : `With 8 extras banked and 3 more won, you lose ${extrasCostPer10(settings.houseRules.extras)} and 1 carries over.`}{' '}
          A team at {loseFloor(target)} loses.
        </T>
      </HP>

      <HP n={6} title="Extras" color="#2f7d4a">
        <T size={14}>
          Extras are rounds you win <T x>over</T> your promise.{' '}
          {settings.houseRules.extras === 'off'
            ? 'With your house rules on, extras don’t cost anything — win as many as you like.'
            : `Every 10 extras costs you ${extrasCostPer10(settings.houseRules.extras)} points, so winning too many hurts.`}
        </T>
        <Row>
          {Array.from({ length: 10 }).map((_, i) => (
            <View
              key={i}
              style={{ width: 20, height: 20, borderWidth: 3, borderColor: COLORS.ink, borderRadius: 4, backgroundColor: i < 8 ? pal.tomato : COLORS.paper }}
            />
          ))}
        </Row>
        <T x size={12} center>
          {settings.houseRules.extras === 'off' ? '8 of 10 — and it costs nothing' : `8 of 10 — two more and it’s −${extrasCostPer10(settings.houseRules.extras)}`}
        </T>
      </HP>

      <HP n={7} title="Your partner" color="#3b6fd0">
        <T size={14}>Each partner plays differently — their dots decide it. More dots means they do it more often:</T>
        <View>
          {STAT_ORDER.map((k) => (
            <HRow key={k} l={`${STAT_LABELS[k]} — ${STAT_BLURBS[k]}`} r="●" ok />
          ))}
        </View>
        <T size={12}>An item’s ◆ adds a dot, so it really changes how they play.</T>
        <HNote>
          Your crew yells on big moments: a save, a steal, a zero in danger. Turn it off in Settings under Table talk.
        </HNote>
        <T x size={13}>Chemistry</T>
        <T size={12}>
          Play with one partner to build chemistry. It grows as you play together and never goes down.
        </T>
        <View>
          <HRow l="Getting Along (20) — leads your strong suits" r="♥" ok />
          <HRow l="In Sync (50) — covers your go-zero" r="♥" ok />
          <HRow l="Best Friend (80) — +5 Coins a win, their item half price" r="♥" ok />
        </View>
        {PARTNERS.map((p) => (
          <View key={p.id}>
            <Divider />
            <View style={{ flexDirection: 'row', gap: 10, paddingVertical: 8 }}>
              <Frame stem={p.portrait} size={44} />
              <T size={12} style={{ flex: 1 }}>
                <T x size={14}>
                  {p.name}
                </T>{' '}
                — {p.quirk}
              </T>
            </View>
          </View>
        ))}
      </HP>

      <HP n={8} title="Items" color="#b83a6c">
        <T size={14}>
          Buy items in the Shed and give one to a partner. Each adds <T x>1 to 3 dots</T> (◆) to a stat.
        </T>
        <Row>
          {ITEMS.map((it) => (
            <View key={it.id} style={{ width: 56, alignItems: 'center' }}>
              <View style={{ width: 38, height: 38, borderWidth: 3, borderColor: COLORS.ink, borderRadius: 6, backgroundColor: COLORS.paper, alignItems: 'center', justifyContent: 'center', marginBottom: 4 }}>
                <ItemIcon id={it.id} size={24} />
              </View>
              <T x size={10} center>
                {it.name}
              </T>
            </View>
          ))}
        </Row>
        <T x size={13}>One-use items</T>
        <T size={12}>They ride in your Bag during a game. Each lasts one deal.</T>
        <View>
          <HRow l="Lucky Clover — redeal before you promise" r="75" ok />
          <HRow l="Sneaky Sunglasses — half the catch risk" r="50" ok />
          <HRow l="Cheater’s Mirror — peek at every hand" r="200" ok />
          <HRow l="Shadow Cloak — bluffs can’t be caught" r="300" ok />
        </View>
      </HP>

      <HP n={9} title="Bluffing" color="#3b3355">
        <T size={14}>
          On <T x>Hard</T> and <T x>Expert</T>, anyone can bluff: play off-suit while holding the led suit.
        </T>
        <View>
          <HRow l="An opponent plays off-suit: Call it! and you’re right" r="+10" ok />
          <HRow l="Call it! but they were honest" r="−10" />
          <HRow l="They catch your bluff: the card goes back" r="−10" />
        </View>
        <T size={12}>Your catch risk drops as your rank rises. Settings can turn bluffing off.</T>
      </HP>

      <HP n={10} title="Rank and Coins" color="#8a6a1a">
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {[
            ['Win', '+75 to +150 XP', '+20 to +60', pal.ok],
            ['Lose', '+20 to +40 XP', '+5', pal.bad],
            ['Zero, won none', '+50 XP', '+10', COLORS.ink],
          ].map(([h, xp, coins, col]) => (
            <View key={h} style={{ flex: 1, borderWidth: 3, borderColor: COLORS.ink, borderRadius: 8, padding: 6, backgroundColor: '#fffdf5', alignItems: 'center' }}>
              <T x size={11} color={col} center>
                {h}
              </T>
              <T size={11}>{xp}</T>
              <View style={{ flexDirection: 'row', gap: 3, alignItems: 'center' }}>
                <Coin size={14} />
                <T size={11}>{coins}</T>
              </View>
            </View>
          ))}
        </View>
        <T size={12}>XP raises your rank. Coins buy partners and items.</T>
        <T x size={13}>Difficulty</T>
        <T size={12}>Your rank sets the lowest level. Pick harder in Settings for bigger wins.</T>
        <View>
          {DIFFICULTIES.map((d) => (
            <HRow key={d.id} l={`${d.name} (from Rank ${d.fromRank})`} r={`+${d.winCoins} Coins`} ok />
          ))}
        </View>
      </HP>

      <HP n={11} title="House rules" color="#5a7d2a">
        <T size={14}>
          Turn these on in Settings. Everyone plays by them, starting your next game.
        </T>
        {isStandardRules(settings.houseRules) ? (
          <HNote>Standard rules right now. Turn a house rule on in Settings to change the game.</HNote>
        ) : (
          <View>
            {activeRuleLines(settings.houseRules).map((line) => (
              <HRow key={line} l={line} r="On" ok />
            ))}
          </View>
        )}
        <T size={12}>The tutorial always plays standard rules, so the lessons stay the same.</T>
      </HP>

      <HP bg={COLORS.sun}>
        <T x size={15}>
          Know Spades?
        </T>
        <T size={13}>bid = promise • trick = round • trump = spades beat everything • bag = extra • nil = go zero • blind nil = go zero blind</T>
      </HP>

      <BtnP label="TRY THE TUTORIAL" size={11} onPress={() => router.push('/tutorial')} />
      <BtnS label="Play a Game" onPress={() => router.push('/pick')} />
      <BtnS label="Back to Home" onPress={() => (router.canDismiss() ? router.dismissTo('/') : router.replace('/'))} testID="howto-home" />
    </Screen>
  );
}
