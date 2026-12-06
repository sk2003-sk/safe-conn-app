import { createHash } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const expectedRef = process.env.MIGRATION_EXPECTED_PROJECT_REF;
const apply = process.env.MIGRATE_LEGACY_STORY_MEDIA === 'apply';
const MAX_OBJECT_BYTES = 50 * 1024 * 1024;
const STORY_PREFIX = 'story-media:';
const publicPrefix = '/storage/v1/object/public/media/';
const allowedMimeTypes = new Set([
  'image/jpeg', 'image/png', 'image/webp', 'image/gif',
  'video/mp4', 'video/webm', 'video/quicktime', 'video/ogg',
]);
const extensionMimeTypes = new Map([
  ['.jpg', 'image/jpeg'], ['.jpeg', 'image/jpeg'], ['.png', 'image/png'], ['.webp', 'image/webp'], ['.gif', 'image/gif'],
  ['.mp4', 'video/mp4'], ['.webm', 'video/webm'], ['.mov', 'video/quicktime'], ['.ogg', 'video/ogg'],
]);

function assertTarget() {
  if (!supabaseUrl || !serviceRoleKey || !expectedRef) {
    throw new Error('Set the Supabase URL, service role key, and MIGRATION_EXPECTED_PROJECT_REF before running this migration.');
  }
  const hostname = new URL(supabaseUrl).hostname;
  if (expectedRef === 'local') {
    if (!['127.0.0.1', 'localhost', '[::1]'].includes(hostname)) throw new Error('Expected a local Supabase project.');
  } else if (hostname !== `${expectedRef}.supabase.co`) {
    throw new Error('The configured Supabase project does not match --expect-project-ref.');
  }
}

function sourcePathFor(userId, fileUrl) {
  let parsed;
  try { parsed = new URL(fileUrl); } catch { return null; }
  if (parsed.origin !== new URL(supabaseUrl).origin || parsed.username || parsed.password || parsed.search || parsed.hash) return null;
  if (!parsed.pathname.startsWith(publicPrefix)) return null;
  let path;
  try { path = decodeURIComponent(parsed.pathname.slice(publicPrefix.length)); } catch { return null; }
  const [owner, folder, filename, extra] = path.split('/');
  return owner === userId && ['stories', 'posts'].includes(folder ?? '')
    && /^[\w.-]+$/.test(filename ?? '') && filename !== '.' && filename !== '..' && extra === undefined
    ? path : null;
}

function digest(buffer) {
  return createHash('sha256').update(buffer).digest('hex');
}

async function migrateSource(admin, sourceUrl, rows) {
  const ownerIds = new Set(rows.map(({ user_id: userId }) => userId));
  const mediaTypes = new Set(rows.map(({ file_type: fileType }) => fileType));
  const sourcePath = ownerIds.size === 1 ? sourcePathFor(rows[0].user_id, sourceUrl) : null;
  if (!sourcePath || mediaTypes.size !== 1 || rows.some((row) => !['image', 'video'].includes(row.file_type))) {
    return { migrated: 0, bytes: 0, skipped: rows.length };
  }

  const postRefs = await admin.from('posts').select('id', { count: 'exact', head: true }).eq('file_url', sourceUrl);
  if (postRefs.error) throw new Error('Could not check whether the legacy object is shared with a post.');
  if ((postRefs.count ?? 0) > 0) return { migrated: 0, bytes: 0, skipped: rows.length };

  const source = await admin.storage.from('media').download(sourcePath);
  if (source.error || !source.data) return { migrated: 0, bytes: 0, skipped: rows.length };
  const sourceBytes = Buffer.from(await source.data.arrayBuffer());
  if (!sourceBytes.length || sourceBytes.length > MAX_OBJECT_BYTES) return { migrated: 0, bytes: 0, skipped: rows.length };

  const extension = sourcePath.match(/\.([\w]+)$/)?.[0]?.toLowerCase() ?? '';
  const mime = allowedMimeTypes.has(source.data.type) ? source.data.type : extensionMimeTypes.get(extension);
  if (!mime) return { migrated: 0, bytes: 0, skipped: rows.length };
  const expectedPrefix = rows[0].file_type === 'image' ? 'image/' : 'video/';
  if (!mime.startsWith(expectedPrefix)) return { migrated: 0, bytes: 0, skipped: rows.length };

  const targetPath = `${rows[0].user_id}/stories/legacy-${rows[0].id}${extension || ''}`;
  const targetBucket = admin.storage.from('story-media');
  const existing = await targetBucket.download(targetPath);
  if (!existing.error && existing.data) {
    const existingBytes = Buffer.from(await existing.data.arrayBuffer());
    if (digest(existingBytes) !== digest(sourceBytes)) throw new Error('The private migration target already exists with different content.');
  } else {
    const uploaded = await targetBucket.upload(targetPath, sourceBytes, { contentType: mime, upsert: false });
    if (uploaded.error) throw new Error('Could not copy a legacy Story object into private storage.');
  }

  const verification = await targetBucket.download(targetPath);
  if (verification.error || !verification.data) throw new Error('Could not verify the private Story copy.');
  const privateBytes = Buffer.from(await verification.data.arrayBuffer());
  if (digest(privateBytes) !== digest(sourceBytes)) throw new Error('The private Story copy failed its content verification.');

  const newFileUrl = STORY_PREFIX + targetPath;
  for (const row of rows) {
    const updated = await admin.from('stories').update({ file_url: newFileUrl }).eq('id', row.id).eq('file_url', sourceUrl).select('id').maybeSingle();
    if (updated.error || !updated.data) throw new Error('Could not update a Story row after copying its media.');
  }

  const remaining = await admin.from('stories').select('id', { count: 'exact', head: true }).eq('file_url', sourceUrl);
  const postRefsAfter = await admin.from('posts').select('id', { count: 'exact', head: true }).eq('file_url', sourceUrl);
  if (remaining.error || postRefsAfter.error) throw new Error('Could not verify references before removing the public source.');
  if ((remaining.count ?? 0) > 0 || (postRefsAfter.count ?? 0) > 0) {
    return { migrated: rows.length, bytes: sourceBytes.length, skipped: 0, retainedSource: true };
  }

  if (apply) {
    const removed = await admin.storage.from('media').remove([sourcePath]);
    if (removed.error || !removed.data?.length) throw new Error('The private Story copy is verified, but the public source could not be removed.');
  }
  return { migrated: rows.length, bytes: sourceBytes.length, skipped: 0, retainedSource: !apply };
}

assertTarget();
const admin = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } });
const { data: rows, error } = await admin.from('stories')
  .select('id,user_id,file_url,file_type')
  .like('file_url', '%/storage/v1/object/public/media/%');
if (error) throw new Error('Could not read legacy Story references.');

const groups = new Map();
for (const row of rows ?? []) groups.set(row.file_url, [...(groups.get(row.file_url) ?? []), row]);
if (!groups.size) {
  console.log('Legacy Story media: 0 objects found.');
} else if (!apply) {
    console.log(`Dry run: ${groups.size} public objects referenced by ${(rows ?? []).length} Story rows. Set MIGRATE_LEGACY_STORY_MEDIA=apply to copy, verify, update Story rows, and remove unshared public sources.`);
} else {
  let migratedRows = 0;
  let bytes = 0;
  let skippedRows = 0;
  let retainedSources = 0;
  for (const [sourceUrl, sourceRows] of groups) {
    const result = await migrateSource(admin, sourceUrl, sourceRows);
    migratedRows += result.migrated;
    bytes += result.bytes;
    skippedRows += result.skipped;
    retainedSources += Number(Boolean(result.retainedSource));
  }
  console.log(`Migrated ${migratedRows} Story rows (${bytes} bytes); skipped ${skippedRows}; retained public sources ${retainedSources}.`);
}
