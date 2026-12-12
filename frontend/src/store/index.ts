import { create } from "zustand";

type Store = {
  token: string | null;
  email: string | null;
  login: (token: string, email: string) => void;
  logout: () => void;
};

export const useStore = create<Store>((set) => ({
  token: null,
  email: null,
  login: (token, email) => set({ token, email }),
  logout: () => set({ token: null, email: null }),
}));
