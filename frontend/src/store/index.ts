import { create } from "zustand";
import { persist } from "zustand/middleware";

type Store = {
  token: string | null;
  email: string | null;
  login: (token: string, email: string) => void;
  logout: () => void;
};

export const useStore = create<Store>()(
  persist(
    (set) => ({
      token: null,
      email: null,
      login: (token, email) => set({ token, email }),
      logout: () => set({ token: null, email: null }),
    }),
    { name: "gf-auth", partialize: (s) => ({ token: s.token, email: s.email }) },
  ),
);
