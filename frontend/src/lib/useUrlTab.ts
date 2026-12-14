import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { sectionFromPath } from "./guards";

/**
 * P8: dashboard tab state synced to the URL (/student/marks, /teacher/eval/…).
 * Deep links and back/forward keep working; the default section lives at the base path.
 */
export function useUrlTab<T extends string>(
  base: string,
  defaultKey: T,
  validKeys?: readonly string[],
): readonly [T, (key: T) => void] {
  const location = useLocation();
  const navigate = useNavigate();
  const fromPath = (): T => {
    const seg = sectionFromPath(location.pathname, base, defaultKey);
    return (!validKeys || validKeys.includes(seg) ? seg : defaultKey) as T;
  };
  const [tab, setTabState] = useState<T>(fromPath);

  useEffect(() => {
    setTabState(fromPath());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname]);

  const setTab = (key: T) => {
    setTabState(key);
    navigate(key === defaultKey ? base : `${base}/${key}`);
  };
  return [tab, setTab] as const;
}
