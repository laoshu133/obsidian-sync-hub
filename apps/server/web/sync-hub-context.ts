"use client";

import { createContext, useContext } from "react";

export interface SyncHubContextValue {
  vaultName: string;
  initialPath?: string;
  setPath: (path: string) => void;
}

export const SyncHubContext = createContext<SyncHubContextValue>({ vaultName: "", setPath: () => undefined });
export const useSyncHub = () => useContext(SyncHubContext);
