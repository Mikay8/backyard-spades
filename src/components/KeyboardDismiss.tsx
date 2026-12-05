// Keyboard dismiss ✕ — a small dark circle in the top-right corner that
// appears whenever the keyboard is up, on every text field in the game,
// so there is always a way to put the keyboard down (Mikayla's call,
// 2026-12-05, after the iOS search-field pattern).
//
// Mounted twice: once at the app root (covers screens: survey text,
// suggestion box) and once inside the shared Sheet (covers inputs in
// modals: the share-text editor), because a native Modal renders above
// root siblings. Both instances sit in the same spot, so where they
// overlap they read as one button.
//
// Native: visibility follows the Keyboard events. Web has no software
// keyboard events, so visibility follows text-field focus instead, and
// tapping the ✕ blurs the field. Native feel is device-verified.
import React, { useEffect, useState } from 'react';
import { Keyboard, Platform, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS } from '../constants/theme';
import { Pressable } from './Pressable';

export type KeyboardVisibilityEvent = 'show' | 'hide';

/** Pure visibility transition, exported for tests. */
export const nextKeyboardVisible = (visible: boolean, event: KeyboardVisibilityEvent): boolean =>
  event === 'show' ? true : false;

/** Web: is this focus target a text-entry element? */
export const isTextEntryTarget = (target: { tagName?: string; isContentEditable?: boolean } | null | undefined): boolean => {
  if (!target) return false;
  if (target.isContentEditable) return true;
  const tag = (target.tagName ?? '').toUpperCase();
  return tag === 'INPUT' || tag === 'TEXTAREA';
};

/** Put the keyboard down. On web, blurring the focused field is what
 *  dismisses the mobile browser's keyboard; Keyboard.dismiss covers
 *  native. */
export const dismissKeyboard = (): void => {
  Keyboard.dismiss();
  if (Platform.OS === 'web') {
    const doc = (globalThis as { document?: { activeElement?: { blur?: () => void } | null } }).document;
    doc?.activeElement?.blur?.();
  }
};

const useKeyboardVisible = (): boolean => {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (Platform.OS === 'web') {
      const doc = (globalThis as { document?: Document }).document;
      if (!doc) return undefined;
      const onFocusIn = (e: FocusEvent) => {
        if (isTextEntryTarget(e.target as { tagName?: string; isContentEditable?: boolean })) {
          setVisible((v) => nextKeyboardVisible(v, 'show'));
        }
      };
      const onFocusOut = () => {
        // Re-check after focus settles: moving between two fields keeps
        // the ✕ up; leaving text entry entirely hides it.
        setTimeout(() => {
          if (!isTextEntryTarget(doc.activeElement as { tagName?: string; isContentEditable?: boolean } | null)) {
            setVisible((v) => nextKeyboardVisible(v, 'hide'));
          }
        }, 0);
      };
      doc.addEventListener('focusin', onFocusIn);
      doc.addEventListener('focusout', onFocusOut);
      return () => {
        doc.removeEventListener('focusin', onFocusIn);
        doc.removeEventListener('focusout', onFocusOut);
      };
    }
    const subs = [
      Keyboard.addListener('keyboardWillShow', () => setVisible((v) => nextKeyboardVisible(v, 'show'))),
      Keyboard.addListener('keyboardDidShow', () => setVisible((v) => nextKeyboardVisible(v, 'show'))),
      Keyboard.addListener('keyboardWillHide', () => setVisible((v) => nextKeyboardVisible(v, 'hide'))),
      Keyboard.addListener('keyboardDidHide', () => setVisible((v) => nextKeyboardVisible(v, 'hide'))),
    ];
    return () => subs.forEach((s) => s.remove());
  }, []);
  return visible;
};

export const KeyboardDismiss: React.FC = () => {
  const visible = useKeyboardVisible();
  const insets = useSafeAreaInsets();
  if (!visible) return null;
  return (
    <View
      pointerEvents="box-none"
      style={{ position: 'absolute', top: insets.top + 10, right: 12, zIndex: 9999, elevation: 9999 }}
    >
      <Pressable
        onPress={dismissKeyboard}
        accessibilityRole="button"
        accessibilityLabel="Close keyboard"
        testID="keyboard-dismiss"
        hitSlop={8}
        style={{
          width: 44,
          height: 44,
          borderRadius: 22,
          backgroundColor: COLORS.ink,
          borderWidth: 3,
          borderColor: COLORS.ink,
          boxShadow: `0 3px 0 rgba(29,42,68,0.35)`,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {/* ✕ drawn as two bars so it renders identically in every font. */}
        <View style={{ width: 18, height: 3.5, borderRadius: 2, backgroundColor: COLORS.paper, transform: [{ rotate: '45deg' }] }} />
        <View
          style={{
            width: 18,
            height: 3.5,
            borderRadius: 2,
            backgroundColor: COLORS.paper,
            transform: [{ rotate: '-45deg' }],
            marginTop: -3.5,
          }}
        />
      </Pressable>
    </View>
  );
};
