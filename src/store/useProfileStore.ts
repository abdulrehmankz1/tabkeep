import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { useAppFlowStore } from './useAppFlowStore';

interface ProfileData {
  name: string;
  email: string;
  phone: string;
  photo: string | null;
}

interface ProfileState extends ProfileData {
  ownerId: string | null;
  save: (ownerId: string | null, data: ProfileData) => void;
  reset: () => void;
}

export const useProfileStore = create<ProfileState>()(
  persist(
    (set) => ({
      ownerId: null,
      name: '',
      email: '',
      phone: '',
      photo: null,
      save: (ownerId, data) => set({ ownerId, ...data }),
      reset: () => set({ ownerId: null, name: '', email: '', phone: '', photo: null }),
    }),
    {
      name: 'tabkeep-profile',
      storage: createJSONStorage(() => AsyncStorage),
    },
  ),
);

export function useProfile(): ProfileData & { userId: string | null; hasCustom: boolean } {
  const user = useAppFlowStore((s) => s.user);
  const ownerId = useProfileStore((s) => s.ownerId);
  const name = useProfileStore((s) => s.name);
  const email = useProfileStore((s) => s.email);
  const phone = useProfileStore((s) => s.phone);
  const photo = useProfileStore((s) => s.photo);

  const userId = user?.id ?? null;
  const own = ownerId !== null && ownerId === userId;
  const metaName = typeof user?.user_metadata?.full_name === 'string' ? user.user_metadata.full_name : '';
  const accountEmail = user?.email ?? '';
  const fallbackName = metaName || accountEmail.split('@')[0] || '';

  return {
    userId,
    name: own && name ? name : fallbackName,
    email: own && email ? email : accountEmail,
    phone: own ? phone : '',
    photo: own ? photo : null,
    hasCustom: own && !!(name || email || phone || photo),
  };
}
