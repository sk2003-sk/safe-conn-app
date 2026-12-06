import NotesRail from '@/components/Note/NotesRail';
import { fetchNotes } from '@/lib/noteQueries';
import { getServerSession } from '@/lib/serverSession';

export async function ChatNotes() {
  const { client, user } = await getServerSession();
  if (!user) return null;

  const notes = await fetchNotes(client).catch(() => null);
  return <NotesRail key={user.uid} initialNotes={notes} initialUser={user} />;
}
