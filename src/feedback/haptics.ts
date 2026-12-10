// Gameplay haptics. Every buzz goes through here so the Settings → Haptics
// switch turns them all off. Devices without haptics (most browsers) just
// skip them.
import * as Haptics from 'expo-haptics';
import { useCallback } from 'react';
import { useApp } from '../state/store';

export type Buzz =
  /** You play a card. */
  | 'card'
  /** You tap a card you can't play. */
  | 'nope'
  /** Picking a promise number. */
  | 'tick'
  /** Your side takes a round. */
  | 'round'
  /** Deal over: your side made its promise / missed it. */
  | 'made'
  | 'missed'
  /** Game over. */
  | 'won'
  | 'lost'
  /** Caught lying: a long, heavy buzz. */
  | 'caught';

const play = (b: Buzz): Promise<void> => {
  switch (b) {
    case 'card':
    case 'round':
      return Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    case 'tick':
      return Haptics.selectionAsync();
    case 'nope':
      return Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    case 'made':
    case 'won':
      return Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    case 'missed':
    case 'lost':
      return Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    case 'caught':
      // Long buzz: the error pattern, then a heavy thud under it.
      return Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).then(
        () => new Promise<void>((resolve) => setTimeout(resolve, 180)),
      ).then(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy));
  }
};

/** Returns buzz(kind); does nothing when haptics are off in Settings. */
export const useHaptics = () => {
  const { settings } = useApp();
  const on = settings.haptics;
  return useCallback(
    (b: Buzz) => {
      if (!on) return;
      try {
        void play(b).catch(() => undefined);
      } catch {
        // Not supported on this device.
      }
    },
    [on],
  );
};
