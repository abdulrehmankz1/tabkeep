import { create } from 'zustand';
import { t } from '../i18n';
import { haptics } from '../lib/haptics';

interface DialogOptions {
  title: string;
  message: string;
  confirmText?: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel?: () => void;
}

interface DialogState {
  visible: boolean;
  title: string;
  message: string;
  confirmText: string;
  destructive: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  show: (options: DialogOptions) => void;
  hide: () => void;
  cancel: () => void;
  confirm: () => void;
}

export const useDialogStore = create<DialogState>((set, get) => ({
  visible: false,
  title: '',
  message: '',
  confirmText: t('common.confirm'),
  destructive: false,
  onConfirm: () => {},
  onCancel: () => {},
  show: (options) => {
    const previous = get();
    if (previous.visible) previous.onCancel();
    if (options.destructive) {
      haptics.warning();
    } else {
      haptics.tap();
    }
    set({
      visible: true,
      title: options.title,
      message: options.message,
      confirmText: options.confirmText ?? t('common.confirm'),
      destructive: options.destructive ?? false,
      onConfirm: options.onConfirm,
      onCancel: options.onCancel ?? (() => {}),
    });
  },
  hide: () => set({ visible: false, onCancel: () => {} }),
  cancel: () => {
    const { onCancel } = get();
    set({ visible: false, onCancel: () => {} });
    onCancel();
  },
  confirm: () => {
    const { visible, onConfirm } = get();
    if (!visible) return;
    set({ visible: false, onConfirm: () => {}, onCancel: () => {} });
    onConfirm();
  },
}));
