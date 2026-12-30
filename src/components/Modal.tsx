// React Native's Modal, but allowed in every orientation. On iOS a Modal
// only supports portrait unless told otherwise, so in a landscape app the
// pause menu, quit check and other popups would not open sideways.
import React from 'react';
import { Modal as RNModal, type ModalProps } from 'react-native';

export const ALL_ORIENTATIONS: NonNullable<ModalProps['supportedOrientations']> = [
  'portrait',
  'portrait-upside-down',
  'landscape',
  'landscape-left',
  'landscape-right',
];

export const Modal: React.FC<ModalProps> = (props) => <RNModal supportedOrientations={ALL_ORIENTATIONS} {...props} />;
