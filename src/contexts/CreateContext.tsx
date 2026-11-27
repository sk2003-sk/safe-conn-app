'use client';

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';

export type CreateKind = 'post' | 'story';

interface CreateUIValue {
  kind: CreateKind | null;
  openCreate: (kind: CreateKind) => void;
  closeCreate: () => void;
}

const CreateUIContext = createContext<CreateUIValue | null>(null);

export function CreateProvider({ children }: { children: ReactNode }) {
  const [kind, setKind] = useState<CreateKind | null>(null);
  const openCreate = useCallback((next: CreateKind) => setKind(next), []);
  const closeCreate = useCallback(() => setKind(null), []);
  const value = useMemo(() => ({ kind, openCreate, closeCreate }), [kind, openCreate, closeCreate]);

  return <CreateUIContext.Provider value={value}>{children}</CreateUIContext.Provider>;
}

export function useCreateUI() {
  const value = useContext(CreateUIContext);
  if (!value) throw new Error('useCreateUI must be used inside CreateProvider');
  return value;
}
