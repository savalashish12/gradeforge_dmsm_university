import { useQuery } from "@tanstack/react-query";
import { api } from "../lib/api";

export type Notif = {
  id: string;
  title: string;
  message: string;
  type: string;
  is_read: boolean;
  link: string | null;
  created_at: string | null;
};

export function useNotifications(token: string) {
  return useQuery({
    queryKey: ["/notifications", token],
    queryFn: () => api("/notifications", token ?? ""),
    enabled: !!token,
    refetchInterval: 60000,
  });
}
