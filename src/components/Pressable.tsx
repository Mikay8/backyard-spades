// Drop-in for React Native's Pressable that plays the button click sound on
// every press. Use this everywhere instead of importing Pressable from
// 'react-native'. Pass sound={false} where a press has its own sound (playing
// a card) or isn't really a button (tapping the scrim to close a sheet).
import React from 'react';
import { Pressable as RNPressable } from 'react-native';
import { useSfx } from '../audio/AudioProvider';

export type TapProps = React.ComponentProps<typeof RNPressable> & { sound?: boolean };

export const Pressable: React.FC<TapProps> = ({ sound = true, onPress, ...rest }) => {
  const playSfx = useSfx();
  return (
    <RNPressable
      {...rest}
      onPress={
        onPress
          ? (e) => {
              if (sound) playSfx('click');
              onPress(e);
            }
          : undefined
      }
    />
  );
};
