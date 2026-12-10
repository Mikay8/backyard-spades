// Shared game — the landing screen for a challenge link or code. Shows
// the share card (partner, the item they wore, difficulty, the score to
// beat) and deals the identical game. No account, no server: the code
// carries the seed and this phone deals the same cards.
import { router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { TextInput, View } from 'react-native';
import { BtnP, BtnS, Frame, ItemIcon, Panel, Screen, T } from '../components/ui';
import { COLORS, FONT } from '../constants/theme';
import { castById } from '../constants/cast';
import { difficultyDef } from '../constants/difficulty';
import { houseRulesSummary, isStandardRules } from '../constants/houseRules';
import { itemById } from '../constants/items';
import { partnerById } from '../constants/partners';
import { decodeChallenge } from '../engine/challenge';
import { useApp } from '../state/store';

export default function Challenge() {
  const params = useLocalSearchParams<{ c?: string }>();
  const { startChallenge, profile, loaded, markWelcomed, setPendingChallenge } = useApp();
  const [typed, setTyped] = useState('');
  const [tried, setTried] = useState(false);
  const data = decodeChallenge(params.c ?? typed);

  if (!data) {
    return (
      <Screen contentStyle={{ paddingTop: 40, gap: 12 }}>
        <T px size={13} center>
          BACKYARD SPADES • SHARED GAME
        </T>
        <T x size={18} center accessibilityRole="header">
          Play a shared game
        </T>
        <T size={14} center>
          A friend can send you a game: same cards, same partner, same item. Paste their code here.
        </T>
        <TextInput
          value={typed}
          onChangeText={(v) => {
            setTyped(v);
            setTried(false);
          }}
          placeholder="BS1-XXXX-XXXX"
          placeholderTextColor={COLORS.inkSoft}
          autoCapitalize="characters"
          autoCorrect={false}
          accessibilityLabel="Shared game code"
          style={{
            borderWidth: 3,
            borderColor: COLORS.ink,
            borderRadius: 8,
            padding: 12,
            fontFamily: FONT.body,
            fontSize: 17,
            color: COLORS.ink,
            backgroundColor: '#fff',
            textAlign: 'center',
          }}
        />
        {tried && typed.trim() ? (
          <T size={13} center>
            That code does not look right. Check it and try again.
          </T>
        ) : null}
        <BtnP
          label="OPEN THIS GAME"
          onPress={() => {
            if (decodeChallenge(typed)) router.replace({ pathname: '/challenge', params: { c: typed.trim() } });
            else setTried(true);
          }}
          testID="open-challenge"
        />
        <BtnS label="Back to Home" onPress={() => router.replace('/')} />
      </Screen>
    );
  }

  const partner = partnerById(data.partnerId);
  const item = itemById(data.itemId);
  const left = castById(data.opponents[0]);
  const right = castById(data.opponents[1]);

  const code = (params.c ?? typed).trim();
  const showWelcome = loaded && !profile.welcomed;

  return (
    <Screen
      contentStyle={{ paddingTop: 40, gap: 14, flexGrow: 1 }}
      overlay={
        showWelcome ? (
          <View
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              backgroundColor: 'rgba(20, 24, 40, 0.72)',
              alignItems: 'center',
              justifyContent: 'center',
              padding: 20,
            }}
          >
            <Panel style={{ padding: 18, gap: 12, width: '100%', maxWidth: 420 }}>
              <T x size={20} center accessibilityRole="header">
                Welcome to the neighborhood!
              </T>
              <T size={14} center>
                A friend challenged you to play their exact cards. {partner.name} is your partner, and the score to
                beat is {data.senderUs} to {data.senderThem}.
              </T>
              <BtnP
                label="PLAY THE CHALLENGE"
                onPress={() => {
                  markWelcomed();
                  startChallenge(data);
                  router.replace('/game');
                }}
                testID="welcome-play-challenge"
              />
              <BtnS
                label="New to Spades? Play the 2-minute tutorial"
                onPress={() => {
                  markWelcomed();
                  setPendingChallenge(code);
                  router.push('/tutorial');
                }}
                testID="welcome-tutorial"
              />
            </Panel>
          </View>
        ) : null
      }
    >
      <T px size={13} center>
        BACKYARD SPADES • SHARED GAME
      </T>
      <Panel style={{ padding: 16, borderRadius: 6, gap: 10 }}>
        <T x size={20} center accessibilityRole="header">
          Same cards. Your turn.
        </T>
        <View style={{ alignItems: 'center' }}>
          <Frame stem={partner.portrait} size={104} item={data.itemId ?? undefined} label={partner.name} />
        </View>
        <T x size={16} center>
          {partner.name} is your partner
        </T>
        {item ? (
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' }}>
            <ItemIcon id={item.id} size={26} />
            <T size={14}>wearing the {item.name}</T>
          </View>
        ) : (
          <T size={14} center>
            No item equipped
          </T>
        )}
        <T size={14} center>
          Across the table: {left.short} and {right.short}
        </T>
        <T size={14} center>
          {difficultyDef(data.difficulty).name} · {data.target === 500 ? 'Classic, first to 500' : 'Quick, first to 250'}
        </T>
        {!isStandardRules(data.rules) ? (
          <T size={13} center>
            House rules: {houseRulesSummary(data.rules)}
          </T>
        ) : null}
        <T px size={15} center>
          They {data.senderWon ? 'won' : 'lost'} {data.senderUs} to {data.senderThem}
        </T>
        <T size={12} center>
          One-use items stay in the Shed, and shared games earn no Coins or rank. Bragging rights only.
        </T>
      </Panel>
      <View style={{ flex: 1 }} />
      <BtnP
        label="PLAY THIS GAME"
        onPress={() => {
          startChallenge(data);
          router.replace('/game');
        }}
        testID="play-challenge"
      />
      <BtnS label="Back to Home" onPress={() => router.replace('/')} />
    </Screen>
  );
}
