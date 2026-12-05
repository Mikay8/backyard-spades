// Keyboard dismiss ✕: visibility transitions, web focus detection, and
// the dismiss action itself. (No component renderer in this repo's test
// setup, so the component's logic lives in these exported helpers and
// the rendered button is verified by captures + the build-8 device pass.)
import { Keyboard } from 'react-native';
import { dismissKeyboard, isTextEntryTarget, nextKeyboardVisible } from '../KeyboardDismiss';

// The component pulls in the app Pressable (audio) and safe-area
// context; the logic under test needs neither.
jest.mock('../Pressable', () => ({ Pressable: () => null }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

describe('nextKeyboardVisible', () => {
  it('shows on show events and hides on hide events', () => {
    expect(nextKeyboardVisible(false, 'show')).toBe(true);
    expect(nextKeyboardVisible(true, 'show')).toBe(true);
    expect(nextKeyboardVisible(true, 'hide')).toBe(false);
    expect(nextKeyboardVisible(false, 'hide')).toBe(false);
  });
});

describe('isTextEntryTarget', () => {
  it('recognizes inputs, textareas, and contentEditable', () => {
    expect(isTextEntryTarget({ tagName: 'INPUT' })).toBe(true);
    expect(isTextEntryTarget({ tagName: 'TEXTAREA' })).toBe(true);
    expect(isTextEntryTarget({ tagName: 'textarea' })).toBe(true);
    expect(isTextEntryTarget({ tagName: 'DIV', isContentEditable: true })).toBe(true);
  });

  it('ignores everything else', () => {
    expect(isTextEntryTarget({ tagName: 'DIV' })).toBe(false);
    expect(isTextEntryTarget({ tagName: 'BUTTON' })).toBe(false);
    expect(isTextEntryTarget({})).toBe(false);
    expect(isTextEntryTarget(null)).toBe(false);
    expect(isTextEntryTarget(undefined)).toBe(false);
  });
});

describe('dismissKeyboard', () => {
  it('calls Keyboard.dismiss', () => {
    const spy = jest.spyOn(Keyboard, 'dismiss').mockImplementation(() => undefined);
    dismissKeyboard();
    expect(spy).toHaveBeenCalledTimes(1);
    spy.mockRestore();
  });
});
