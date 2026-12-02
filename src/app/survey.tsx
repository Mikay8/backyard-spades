// Player survey — one question per screen, big tap targets, always
// skippable. Reached from the result-screen pop-up or Settings →
// "Tell us what you think". Finishing queues the response for delivery
// (src/services/surveySubmit.ts); closing early ends prompts for this
// survey version, same as finishing.
import React, { useState } from 'react';
import { ScrollView, TextInput, View } from 'react-native';
import { Pressable } from '../components/Pressable';
import { BtnP, Header, LinkBtn, Panel, Screen, SuitImg, T, usePalette } from '../components/ui';
import {
  SURVEY_QUESTIONS,
  SURVEY_TEXT_MAX,
  toggleSurveyPick,
  type SurveyAnswers,
  type SurveyQuestion,
} from '../constants/survey';
import { COLORS, FONT } from '../constants/theme';
import { goBack } from '../navigation';
import { useApp } from '../state/store';

const TOTAL = SURVEY_QUESTIONS.length;

/** Progress dots: answered = ink, current = tomato, still to come = paper. */
const Dots: React.FC<{ step: number }> = ({ step }) => {
  const pal = usePalette();
  return (
    <View
      style={{ flexDirection: 'row', gap: 6, justifyContent: 'center', marginBottom: 16 }}
      accessibilityLabel={`Question ${step + 1} of ${TOTAL}`}
    >
      {SURVEY_QUESTIONS.map((q, i) => (
        <View
          key={q.key}
          style={{
            width: 10,
            height: 10,
            borderRadius: 5,
            borderWidth: 2,
            borderColor: COLORS.ink,
            backgroundColor: i < step ? COLORS.ink : i === step ? pal.tomato : COLORS.paper,
          }}
        />
      ))}
    </View>
  );
};

const OptionCard: React.FC<{ label: string; selected: boolean; multi?: boolean; onPress: () => void }> = ({
  label,
  selected,
  multi,
  onPress,
}) => (
  <Pressable
    onPress={onPress}
    accessibilityRole={multi ? 'checkbox' : 'radio'}
    accessibilityState={multi ? { checked: selected } : { selected }}
    accessibilityLabel={label}
    style={({ pressed }) => ({
      backgroundColor: selected ? COLORS.sun : COLORS.paper,
      borderWidth: 3,
      borderColor: COLORS.ink,
      borderRadius: 12,
      boxShadow: pressed ? `0 1px 0 ${COLORS.ink}` : `0 3px 0 ${COLORS.ink}`,
      transform: [{ translateY: pressed ? 2 : 0 }],
      minHeight: 54,
      paddingVertical: 13,
      paddingHorizontal: 14,
      marginBottom: 10,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    })}
  >
    <T x size={15} style={{ flex: 1 }}>
      {label}
    </T>
    {selected ? (
      <T x size={16} aria-hidden>
        ✓
      </T>
    ) : null}
  </Pressable>
);

export default function Survey() {
  const { finishSurvey, skipSurvey } = useApp();
  // -1 = intro, 0..TOTAL-1 = questions, TOTAL = thanks.
  const [step, setStep] = useState(-1);
  const [answers, setAnswers] = useState<SurveyAnswers>({});
  const [text, setText] = useState('');

  const question: SurveyQuestion | undefined = SURVEY_QUESTIONS[step];
  const isText = !!question?.textInput;
  const answered = !question
    ? false
    : isText
      ? true
      : question.multi
        ? (answers.q7_build_next?.length ?? 0) > 0
        : !!answers[question.key];

  /** Leave without finishing: prompts end for this version, same as done. */
  const leave = () => {
    if (step < TOTAL) skipSurvey();
    goBack('/');
  };

  const finish = (final: SurveyAnswers) => {
    finishSurvey(final);
    setStep(TOTAL);
  };

  const next = () => {
    if (!question) return;
    if (step < TOTAL - 1) {
      setStep(step + 1);
      return;
    }
    const final: SurveyAnswers = { ...answers };
    const trimmed = text.trim();
    if (trimmed) final.q10_change_text = trimmed;
    finish(final);
  };

  const skipQuestion = () => {
    if (!question) return;
    const cleared: SurveyAnswers = { ...answers };
    delete cleared[question.key];
    setAnswers(cleared);
    if (step < TOTAL - 1) setStep(step + 1);
    else finish(cleared);
  };

  const back = () => {
    if (step <= 0) leave();
    else setStep(step - 1);
  };

  if (step >= TOTAL) {
    return (
      <Screen scroll={false} header={<Header title="ALL DONE" titleSize={12} />}>
        <View style={{ flex: 1, paddingHorizontal: 16, alignItems: 'center', paddingTop: 24 }}>
          <SuitImg suit="H" size={44} />
          <T x size={20} center style={{ marginTop: 14 }}>
            Thanks for telling us!
          </T>
          <T size={14} center style={{ marginTop: 8 }}>
            Your answers help decide what the family learns next. Back to the table?
          </T>
          <View style={{ alignSelf: 'stretch', marginTop: 22 }}>
            <BtnP label="BACK TO THE GAME" onPress={() => goBack('/')} testID="survey-back-to-game" />
          </View>
        </View>
      </Screen>
    );
  }

  if (step < 0) {
    return (
      <Screen
        scroll={false}
        header={<Header title="TELL US WHAT YOU THINK" titleSize={11} onBack={leave} icon="close" iconRight />}
        footer={
          <>
            <BtnP label="START" onPress={() => setStep(0)} testID="survey-start" />
            <LinkBtn label="Skip for now" onPress={leave} />
          </>
        }
      >
        <View style={{ flex: 1, paddingHorizontal: 16, alignItems: 'center', paddingTop: 18 }}>
          <SuitImg suit="H" size={44} />
          <T x size={20} center style={{ marginTop: 14 }}>
            How&apos;s the family treating you?
          </T>
          <T size={14} center style={{ marginTop: 8 }}>
            A few quick questions about playing with the family. There are no wrong answers.
          </T>
          <Panel style={{ padding: 14, marginTop: 18, alignSelf: 'stretch' }}>
            <T size={14}>Anonymous — we can&apos;t tell who you are, and it never affects your game.</T>
          </Panel>
        </View>
      </Screen>
    );
  }

  return (
    <Screen
      scroll={false}
      header={
        <Header
          title={`QUESTION ${step + 1} OF ${TOTAL}`}
          titleSize={11}
          onBack={back}
          right={
            <Pressable
              onPress={leave}
              accessibilityRole="button"
              accessibilityLabel="Close survey"
              testID="survey-close"
              style={{
                width: 44,
                height: 44,
                borderWidth: 3,
                borderColor: COLORS.ink,
                backgroundColor: COLORS.paper,
                borderRadius: 8,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <T x size={16} aria-hidden>
                ✕
              </T>
            </Pressable>
          }
        />
      }
      footer={
        <>
          <BtnP label={step === TOTAL - 1 ? 'SEND MY ANSWERS' : 'NEXT'} size={12} disabled={!answered} onPress={next} testID="survey-next" />
          <LinkBtn label={isText ? 'Skip the writing' : 'Skip this one'} onPress={skipQuestion} />
        </>
      }
    >
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 16 }}>
        <Dots step={step} />
        <T x size={isText ? 22 : 19} accessibilityRole="header">
          {question?.text}
        </T>
        {question?.sub ? (
          <T size={13} style={{ marginTop: 4, marginBottom: 12 }}>
            {question.sub}
          </T>
        ) : (
          <View style={{ height: 12 }} />
        )}
        {isText ? (
          <>
            <TextInput
              multiline
              autoFocus
              value={text}
              onChangeText={setText}
              maxLength={SURVEY_TEXT_MAX}
              placeholder="Anything at all — what you'd add, change, or fix…"
              accessibilityLabel="One thing you'd change, optional"
              testID="survey-text"
              style={{
                borderWidth: 3,
                borderColor: COLORS.ink,
                borderRadius: 12,
                backgroundColor: COLORS.paper,
                boxShadow: `0 3px 0 ${COLORS.ink}`,
                padding: 16,
                fontFamily: FONT.body,
                fontSize: 16,
                lineHeight: 22,
                color: COLORS.ink,
                minHeight: 260,
                textAlignVertical: 'top',
              }}
            />
            <T size={12} style={{ textAlign: 'right', marginTop: 6 }}>
              {text.length}/{SURVEY_TEXT_MAX}
            </T>
            <T size={13} style={{ marginTop: 10 }}>
              A sentence or two is plenty. This is optional — your tap answers send either way.
            </T>
          </>
        ) : (
          question?.options?.map((option) => {
            const selected = question.multi
              ? (answers.q7_build_next ?? []).includes(option)
              : answers[question.key] === option;
            return (
              <OptionCard
                key={option}
                label={option}
                selected={selected}
                multi={!!question.multi}
                onPress={() =>
                  question.multi
                    ? setAnswers((a) => ({ ...a, q7_build_next: toggleSurveyPick(a.q7_build_next ?? [], option, question.multi ?? 2) }))
                    : setAnswers((a) => ({ ...a, [question.key]: option }))
                }
              />
            );
          })
        )}
      </ScrollView>
    </Screen>
  );
}
