import type { Metadata } from 'next';
import { createClient } from '@supabase/supabase-js';
import DynamicStorefrontRouter from './DynamicStorefrontRouter';

const FALLBACK_MUSIC_THUMBNAIL =
  'https://www.2g-ent.com/uploads/2/7/5/9/27593217/box-logo_orig.jpg';

const supabaseServer = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

function resolveArtworkUrl(raw?: string | null): string {
  if (!raw || !raw.trim()) return FALLBACK_MUSIC_THUMBNAIL;
  const trimmed = raw.trim();
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    return trimmed;
  }
  const baseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/+$/, '');
  if (baseUrl) {
    const cleanPath = trimmed.replace(/^\/+/, '');
    const withBucket = cleanPath.startsWith('v2-cover-art/')
      ? cleanPath
      : `v2-cover-art/${cleanPath}`;
    return `${baseUrl}/storage/v1/object/public/${withBucket}`;
  }
  return FALLBACK_MUSIC_THUMBNAIL;
}

async function findAlbumCoverFromMeta(
  albumName: string,
  artistHandle?: string | null
): Promise<string | null> {
  const targetAlbumNorm = albumName.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!targetAlbumNorm) return null;

  const { data: metaRows } = await supabaseServer
    .from('albums_meta')
    .select('album_name, artist_handle, artwork_file_path');

  const targetHandleNorm = String(artistHandle || '').trim().toLowerCase();

  if (Array.isArray(metaRows) && metaRows.length > 0) {
    const matchingRows = metaRows.filter((row: any) => {
      const rowAlbumNorm = String(row?.album_name || '')
        .trim()
        .toLowerCase()
        .replace(/\s+/g, ' ');
      return rowAlbumNorm === targetAlbumNorm;
    });

    if (matchingRows.length > 0) {
      const preferredRow =
        (targetHandleNorm &&
          matchingRows.find(
            (row: any) =>
              String(row?.artist_handle || '').trim().toLowerCase() === targetHandleNorm
          )) ||
        matchingRows[0];

      const rawArt = preferredRow?.artwork_file_path;
      if (rawArt && String(rawArt).trim()) {
        return resolveArtworkUrl(String(rawArt));
      }
    }
  }

  // Fallback: check tracks belonging to this album if albums_meta has no cover row
  const { data: albumTracks } = await supabaseServer
    .from('tracks_pro')
    .select('album_name, artist_handle, artwork_url, artwork_file_path')
    .is('deleted_at', null);

  if (Array.isArray(albumTracks)) {
    const matchedTrack = albumTracks.find((t: any) => {
      if (!t?.album_name) return false;
      const hasAlbum = String(t.album_name)
        .split(',')
        .some((part) => part.trim().toLowerCase().replace(/\s+/g, ' ') === targetAlbumNorm);
      if (!hasAlbum) return false;
      if (!targetHandleNorm) return true;
      return String(t.artist_handle || '').trim().toLowerCase() === targetHandleNorm;
    });

    const trackRawArt = matchedTrack?.artwork_url || matchedTrack?.artwork_file_path;
    if (trackRawArt && String(trackRawArt).trim()) {
      return resolveArtworkUrl(String(trackRawArt));
    }
  }

  return null;
}

export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Promise<{ slug?: string | string[] }>;
  searchParams: Promise<{ drop?: string; track?: string; album?: string; view?: string }>;
}): Promise<Metadata> {
  const resolvedParams = await params;
  const resolvedSearch = await searchParams;

  const rawSlug = resolvedParams?.slug;
  const slugParts = Array.isArray(rawSlug)
    ? rawSlug.map((s) => decodeURIComponent(s).trim())
    : typeof rawSlug === 'string'
    ? [decodeURIComponent(rawSlug).trim()]
    : [];

  const primary = slugParts[0] || '';
  const secondary = slugParts[1] || '';
  const targetHandle =
    primary.toLowerCase() === 'workspace' ? secondary : primary || '2g-imprint';

  // 1. Track-specific ?drop= or ?track= share link
  const sharedTrackId = resolvedSearch?.drop || resolvedSearch?.track;
  if (sharedTrackId) {
    const { data: track } = await supabaseServer
      .from('tracks_pro')
      .select('title, artist_handle, artwork_url, artwork_file_path, album_name')
      .eq('id', sharedTrackId)
      .is('deleted_at', null)
      .maybeSingle();

    if (track) {
      const artistLabel = track.artist_handle || targetHandle;
      const firstAlbum = track.album_name
        ? String(track.album_name)
            .split(',')
            .map((s) => s.trim())
            .find(Boolean) || ''
        : '';

      const albumThumb = firstAlbum
        ? await findAlbumCoverFromMeta(firstAlbum, artistLabel)
        : null;

      const singleThumb = resolveArtworkUrl(track.artwork_url || track.artwork_file_path);
      const thumb = albumThumb || singleThumb;

      const title = `${track.title} — ${artistLabel} | Music Market`;
      const description = firstAlbum
        ? `Listen to "${track.title}" from ${firstAlbum} by ${artistLabel} on Music Market.`
        : `Listen to "${track.title}" by ${artistLabel} on Music Market.`;

      return {
        title,
        description,
        openGraph: {
          title,
          description,
          type: 'music.song',
          images: [{ url: thumb, width: 1200, height: 1200, alt: firstAlbum || track.title }],
        },
        twitter: {
          card: 'summary_large_image',
          title,
          description,
          images: [thumb],
        },
      };
    }
  }

  // 1b. Direct ?album= share link
  const sharedAlbumName = resolvedSearch?.album?.trim();
  if (sharedAlbumName) {
    const albumThumb = await findAlbumCoverFromMeta(sharedAlbumName, targetHandle);
    const thumb = albumThumb || FALLBACK_MUSIC_THUMBNAIL;
    const title = `${sharedAlbumName} — ${targetHandle} | Music Market`;
    const description = `Listen to "${sharedAlbumName}" by ${targetHandle} on Music Market.`;

    return {
      title,
      description,
      openGraph: {
        title,
        description,
        type: 'website',
        images: [
          {
            url: thumb,
            secureUrl: thumb,
            width: 1200,
            height: 1200,
            alt: sharedAlbumName,
          },
        ],
      },
      twitter: {
        card: 'summary_large_image',
        title,
        description,
        images: [thumb],
      },
    };
  }

  // 2. Artist or Label storefront share link
  const safeLookup = targetHandle.replace(/[,()]/g, '');
  const { data: profile } = await supabaseServer
    .from('profiles')
    .select('id, handle, artist_handle, display_name, label_name, avatar_url, logo_url, tier')
    .or(`handle.ilike.${safeLookup},artist_handle.ilike.${safeLookup}`)
    .maybeSingle();

  const displayName =
    profile?.label_name || profile?.display_name || targetHandle || 'Music Market';

  let lookupHandles = [
    safeLookup,
    safeLookup.toLowerCase(),
    profile?.handle,
    profile?.artist_handle,
  ].filter(Boolean) as string[];

  if (profile?.tier === 'label' && profile?.id) {
    const { data: roster } = await supabaseServer
      .from('profiles')
      .select('handle, artist_handle')
      .eq('parent_label_id', profile.id);
    if (roster) {
      lookupHandles.push(
        ...(roster.flatMap((r) => [r.handle, r.artist_handle]).filter(Boolean) as string[])
      );
    }
  }

  const expandedHandles = Array.from(
    new Set(lookupHandles.flatMap((h) => [h.trim(), h.trim().toLowerCase()]))
  );

  const { data: topTrack } = await supabaseServer
    .from('tracks_pro')
    .select('title, artwork_url, artwork_file_path')
    .eq('is_archived', false)
    .is('deleted_at', null)
    .in('artist_handle', expandedHandles)
    .order('track_order', { ascending: true, nullsFirst: false })
    .limit(1)
    .maybeSingle();

  const thumbnail = resolveArtworkUrl(
    topTrack?.artwork_url ||
      topTrack?.artwork_file_path ||
      profile?.avatar_url ||
      profile?.logo_url ||
      FALLBACK_MUSIC_THUMBNAIL
  );

  const title = `${displayName} | Music Market`;
  const description =
    profile?.tier === 'label'
      ? `Explore releases and artists from ${displayName} on Music Market.`
      : `Stream and support ${displayName} directly on Music Market.`;

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: 'website',
      images: [{ url: thumbnail, alt: displayName }],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [thumbnail],
    },
  };
}

export default function Page() {
  return <DynamicStorefrontRouter />;
}
