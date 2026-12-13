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
  /**
   * True while the max HR text field holds a value that is not accepted.
   * Navigation away from Settings is blocked until it is fixed.
   */
  maxHrInputInvalid: boolean;
  setMaxHrInputInvalid: (invalid: boolean) => void;
}

/** Tab routes other than Settings cannot be opened while the max HR field is invalid. */
export function shouldBlockLeavingSettings(maxHrInputInvalid: boolean, targetRoute: string): boolean {
  return maxHrInputInvalid && targetRoute !== 'settings';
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

  const [maxHrInputInvalid, setMaxHrInputInvalid] = useState(false);

  const value = useMemo(
    () => ({ maxHr, setMaxHr, maxHrInputInvalid, setMaxHrInputInvalid }),
    [maxHr, setMaxHr, maxHrInputInvalid],
  );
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
