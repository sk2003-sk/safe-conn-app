'use client';

import { useEffect, useState } from 'react';
import { acceptFollowRequest, declineFollowRequest } from '@/lib/followService';
import { getUser } from '@/lib/userService';
import { supabase } from '@/lib/supabase';
import { Avatar } from '@/components/ui/Avatar';
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton';
import { toast } from '@/store/useToast';
import type { UserProfile } from '@/types';

export function FollowRequests({ uid }: { uid: string }) {
  const [people, setPeople] = useState<UserProfile[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const { data, error } = await supabase.from('follow_requests').select('requester_id').eq('target_id', uid);
        if (error) throw error;
        const profiles = await Promise.all((data ?? []).map(({ requester_id }) => getUser(requester_id)));
        if (active) setPeople(profiles.filter((profile): profile is UserProfile => Boolean(profile)));
      } catch (error) {
        if (active) setPeople([]);
        console.error('Could not load follow requests', error);
      }
    })();
    return () => { active = false; };
  }, [uid]);

  const respond = async (person: UserProfile, approve: boolean) => {
    if (busy) return;
    setBusy(person.uid);
    try {
      if (approve) await acceptFollowRequest(person.uid);
      else await declineFollowRequest(person.uid);
      setPeople((current) => current?.filter(({ uid }) => uid !== person.uid) ?? []);
      toast.success(approve ? 'Follow request approved.' : 'Follow request declined.');
    } catch (error) {
      console.error(error);
      toast.error('Could not update this follow request.');
    } finally {
      setBusy(null);
    }
  };

  if (!people) return <LoadingSkeleton kind="row" label="Loading follow requests" />;
  if (!people.length) return null;
  return (
    <section className="feed-card settings-options" aria-label="Follow requests">
      <h2 className="card-title">Follow requests</h2>
      {people.map((person) => (
        <div className="follow-row" key={person.uid}>
          <Avatar name={person.name} src={person.avatarUrl} size={38} />
          <span className="follow-name" style={{ flex: 1 }}>{person.username ? `@${person.username}` : person.name}</span>
          <button className="btn btn-primary" type="button" disabled={busy === person.uid} onClick={() => void respond(person, true)}>Approve</button>
          <button className="btn btn-ghost" type="button" disabled={busy === person.uid} onClick={() => void respond(person, false)}>Decline</button>
        </div>
      ))}
    </section>
  );
}
