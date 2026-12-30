// Level popups on the result screen.
// RankUpPopup: the rank you reached and everything it unlocked (new
// neighbors, a tougher difficulty), plus who moves in next.
// BluffIntroPopup: "Welcome to Hard" — what a bluff is, how Call it!
// scores, and how to lower your own catch risk. Shown once.
import React from 'react';
import { View } from 'react-native';
import { Modal } from './Modal';
import { Pressable } from './Pressable';
import { Avatar, Bar, BtnP, Coin, ItemIcon, Pix, T } from './ui';
import { IMAGES } from '../assets/images';
import { COLORS, PHONE_W } from '../constants/theme';
import { difficultyDef, type Difficulty } from '../constants/difficulty';
import type { PartnerDef } from '../constants/partners';

const CLOAK = '#3b3355';

const Card: React.FC<{ label: string; children: React.ReactNode; testID?: string }> = ({ label, children, testID }) => (
  <View style={{ flex: 1, backgroundColor: COLORS.scrim, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18 }}>
    <View
      accessibilityViewIsModal
      accessibilityLabel={label}
      testID={testID}
      style={{
        width: '100%',
        maxWidth: PHONE_W - 36,
        backgroundColor: COLORS.paper,
        borderWidth: 4,
        borderColor: COLORS.ink,
        borderRadius: 14,
        boxShadow: `0 6px 0 ${COLORS.ink}`,
        padding: 16,
        gap: 12,
      }}
    >
      {children}
    </View>
  </View>
);

const Step: React.FC<{ step?: string | null }> = ({ step }) =>
  step ? (
    <T size={12} center>
      {step}
    </T>
  ) : null;

export const RankUpPopup: React.FC<{
  visible: boolean;
  rankBefore: number;
  rankAfter: number;
  xpPct: number;
  xpLine: string;
  unlocked: PartnerDef[];
  owned: string[];
  levelUp: Difficulty | null;
  nextNeighbor: PartnerDef | null;
  step?: string | null;
  onOpenPartner: (id: string) => void;
  onNext: () => void;
}> = ({ visible, rankBefore, rankAfter, xpPct, xpLine, unlocked, owned, levelUp, nextNeighbor, step, onOpenPartner, onNext }) => (
  <Modal transparent visible={visible} animationType="fade" onRequestClose={onNext}>
    <Card label={`Rank up: rank ${rankAfter}`} testID="rank-up-popup">
      <View style={{ alignItems: 'center' }}>
        <T px size={12} color={COLORS.tomato}>
          RANK UP!
        </T>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 10 }}>
          <T px size={20} style={{ opacity: 0.45 }}>
            {rankBefore}
          </T>
          <T x size={22}>
            →
          </T>
          <T px size={32}>
            {rankAfter}
          </T>
        </View>
        <Bar pct={xpPct} style={{ marginTop: 12, alignSelf: 'stretch', marginHorizontal: 20 }} />
        <T size={12} style={{ marginTop: 4 }}>
          {xpLine}
        </T>
      </View>
      {unlocked.length > 0 || levelUp ? (
        <View style={{ borderTopWidth: 3, borderColor: COLORS.line, paddingTop: 10, gap: 8 }}>
          <T x size={15}>
            You unlocked
          </T>
          {unlocked.map((p) => (
            <Pressable
              key={p.id}
              onPress={() => onOpenPartner(p.id)}
              accessibilityRole="button"
              accessibilityLabel={`${p.name}. ${p.quirk} ${owned.includes(p.id) ? 'Joined your crew.' : `${p.price} Coins to recruit.`} Read their story`}
              testID={`rank-up-${p.id}`}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: COLORS.cream, borderWidth: 3, borderColor: COLORS.ink, borderRadius: 10, padding: 8 }}
            >
              <View style={{ borderWidth: 3, borderColor: COLORS.ink, backgroundColor: COLORS.wood }}>
                <Avatar stem={p.portrait} size={52} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <T x size={16}>
                  {p.name}
                </T>
                <T size={12} numberOfLines={2}>
                  {p.quirk}
                </T>
                {owned.includes(p.id) ? (
                  <T x size={12}>
                    Joined your crew!
                  </T>
                ) : (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 }}>
                    <Coin size={14} />
                    <T size={12}>{p.price} to recruit</T>
                  </View>
                )}
              </View>
              <T x size={22}>
                ›
              </T>
            </Pressable>
          ))}
          {levelUp ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: CLOAK, borderWidth: 3, borderColor: COLORS.ink, borderRadius: 10, padding: 8 }}>
              <View style={{ width: 58, height: 58, borderWidth: 3, borderColor: COLORS.paper, borderRadius: 8, alignItems: 'center', justifyContent: 'center' }}>
                <T px size={levelUp === 'expert' ? 8 : 10} color={COLORS.paper}>
                  {difficultyDef(levelUp).name.toUpperCase()}
                </T>
              </View>
              <View style={{ flex: 1 }}>
                <T x size={16} color={COLORS.paper}>
                  {difficultyDef(levelUp).name} tables
                </T>
                <T size={12} color={COLORS.paper}>
                  {levelUp === 'hard' ? 'Sharper opponents, and bluffing.' : 'Toughest opponents. They bluff more often.'} Wins pay +{difficultyDef(levelUp).winCoins} Coins.
                </T>
              </View>
            </View>
          ) : null}
        </View>
      ) : null}
      {nextNeighbor ? (
        <T size={12} center style={{ opacity: 0.8 }}>
          Next new neighbor at Rank {nextNeighbor.unlockRank}
        </T>
      ) : null}
      <BtnP label={step ? 'NEXT' : 'NICE!'} size={13} onPress={onNext} testID="rank-up-next" />
      <Step step={step} />
    </Card>
  </Modal>
);

const ScoreRow: React.FC<{ l: string; r: string; good?: boolean; last?: boolean }> = ({ l, r, good, last }) => (
  <View style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 6, paddingHorizontal: 10, borderBottomWidth: last ? 0 : 2, borderColor: COLORS.line }}>
    <T size={13} style={{ flex: 1 }}>
      {l}
    </T>
    <T x size={15} color={good ? COLORS.win : COLORS.lose}>
      {r}
    </T>
  </View>
);

const MiniFace: React.FC<{ rank: string; suit: 'S' | 'D'; tag?: React.ReactNode; ring?: boolean }> = ({ rank, suit, tag, ring }) => (
  <View
    style={{
      width: 40,
      height: 56,
      backgroundColor: COLORS.paper,
      borderWidth: 3,
      borderColor: COLORS.ink,
      borderRadius: 4,
      padding: 2,
      boxShadow: ring ? `0 0 0 3px ${COLORS.sun}` : undefined,
    }}
  >
    <T px fixed size={10} color={suit === 'D' ? COLORS.cardRed : COLORS.ink}>
      {rank}
    </T>
    <Pix uri={IMAGES[`s-${suit}`]} size={14} />
    {tag}
  </View>
);

export const BluffIntroPopup: React.FC<{
  visible: boolean;
  step?: string | null;
  onClose: () => void;
  onSettings: () => void;
}> = ({ visible, step, onClose, onSettings }) => (
  <Modal transparent visible={visible} animationType="fade" onRequestClose={onClose}>
    <Card label="Welcome to Hard" testID="bluff-intro">
      <View style={{ alignItems: 'center' }}>
        <T px size={12} color={COLORS.tomato}>
          NEW LEVEL
        </T>
        <T x size={22} style={{ marginTop: 6 }}>
          Welcome to Hard
        </T>
        <T size={14} center>
          They play smarter, and anyone can <T x>bluff</T>.
        </T>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: COLORS.cream, borderWidth: 3, borderColor: COLORS.ink, borderRadius: 10, padding: 8 }}>
        <View style={{ width: 76, height: 66 }} accessibilityLabel="A two of spades played on a diamonds lead">
          <View style={{ position: 'absolute', left: 0, top: 8 }}>
            <MiniFace
              rank="8"
              suit="D"
              tag={
                <View style={{ position: 'absolute', left: -4, top: -15, backgroundColor: COLORS.ink, borderRadius: 3, paddingHorizontal: 3 }}>
                  <T x fixed size={9} color={COLORS.paper}>
                    LED
                  </T>
                </View>
              }
            />
          </View>
          <View style={{ position: 'absolute', left: 32, top: 12 }}>
            <MiniFace
              rank="2"
              suit="S"
              ring
              tag={
                <View style={{ position: 'absolute', right: -10, top: -10, width: 18, height: 18, borderRadius: 9, backgroundColor: COLORS.tomato, borderWidth: 2, borderColor: COLORS.ink, alignItems: 'center', justifyContent: 'center' }}>
                  <T x fixed size={10} color={COLORS.paper}>
                    ?
                  </T>
                </View>
              }
            />
          </View>
        </View>
        <T size={13} style={{ flex: 1 }}>
          <T x size={13}>A bluff</T> is playing another suit while you still hold the one that was led.
        </T>
      </View>
      <View style={{ borderWidth: 3, borderColor: COLORS.ink, borderRadius: 10, overflow: 'hidden' }}>
        <View style={{ paddingVertical: 6, paddingHorizontal: 10, borderBottomWidth: 2, borderColor: COLORS.line }}>
          <T size={13}>
            <T x size={13}>They play off-suit?</T> Tap Call it! if you think they’re bluffing.
          </T>
        </View>
        <ScoreRow l="You were right" r="+10" good />
        <ScoreRow l="They were honest" r="−10" />
        <ScoreRow l="You bluff and get caught" r="−10" last />
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <ItemIcon id="shades" size={30} />
        <ItemIcon id="cloak" size={30} />
        <T size={12} style={{ flex: 1 }}>
          Your catch risk drops as you rank up. Sunglasses and the Shadow Cloak in your Bag help too.
        </T>
      </View>
      <BtnP label="GOT IT" size={13} onPress={onClose} testID="bluff-intro-ok" />
      <Pressable onPress={onSettings} accessibilityRole="link" testID="bluff-intro-settings">
        <T size={13} center style={{ textDecorationLine: 'underline' }}>
          Prefer no bluffing? Turn it off in Settings
        </T>
      </Pressable>
      <Step step={step} />
    </Card>
  </Modal>
);
