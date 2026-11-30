import { useEffect, useRef } from 'react';
import { api } from '../api';
import type { Workspace } from '../workspace-command';
export type { Workspace } from '../workspace-command';

export default function AgentBridge({ snapshot, apply }: { snapshot: Workspace; apply: (value: Workspace) => void }) {
 const current = useRef(snapshot), applyRef = useRef(apply), clientId = useRef(crypto.randomUUID());
 current.current = snapshot;
 applyRef.current = apply;
 useEffect(() => {
  let stopped = false;
  let timer: ReturnType<typeof setTimeout>;
  let revision: number | undefined;
  const tick = async () => {
   try {
    const reply = await api<{ revision: number; workspace?: Workspace }>('/api/bridge', {
     method: 'POST',
     body: JSON.stringify({ clientId: clientId.current, revision, snapshot: current.current }),
    });
    if (stopped) return;
    revision = reply.revision;
    if (reply.workspace) {
     current.current = reply.workspace;
     applyRef.current(reply.workspace);
    }
   } catch { /* Retry synchronization when the local connection returns. */ }
   if (!stopped) timer = setTimeout(tick, 700);
  };
  void tick();
  return () => { stopped = true; clearTimeout(timer); };
 }, []);
 return null;
}
