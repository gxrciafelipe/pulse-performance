/**
 * In-memory app settings (max HR). Persistence arrives with SQLite (M06).
 * Only accepted values (integer 100–220) can be stored.
 */

import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { DEFAULT_MAX_HR, isAcceptedMaxHr } from '../../domain/settings';

export interface SettingsValue {
  maxHr: number;
  /** Returns false and keeps the previous value when the value is not accepted. */
  setMaxHr: (value: number) => boolean;
}

const SettingsContext = createContext<SettingsValue | null>(null);

export function SettingsProvider({
  children,
  initialMaxHr = DEFAULT_MAX_HR,
}: {
  children: React.ReactNode;
  initialMaxHr?: number;
}) {
  const [maxHr, setMaxHrState] = useState(
    isAcceptedMaxHr(initialMaxHr) ? initialMaxHr : DEFAULT_MAX_HR,
  );

  const setMaxHr = useCallback((value: number) => {
    if (!isAcceptedMaxHr(value)) return false;
    setMaxHrState(value);
    return true;
  }, []);

  const value = useMemo(() => ({ maxHr, setMaxHr }), [maxHr, setMaxHr]);
  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings(): SettingsValue {
  const ctx = useContext(SettingsContext);
  if (ctx === null) {
    throw new Error('useSettings must be used inside <SettingsProvider>');
  }
  return ctx;
}

/** For providers that may render without settings in tests: falls back to the demo default. */
export function useOptionalSettings(): SettingsValue | null {
  return useContext(SettingsContext);
}
