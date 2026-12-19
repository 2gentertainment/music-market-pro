'use client';

import { useState, useEffect } from 'react';
import { supabase as _supabase } from '@/utils/supabase';

const PRESET_GENRES = [
  'Hip-Hop', 'Rap', 'R&B', 'Trap', 'Drill', 'Soul', 'Pop', 'Afrobeats',
  'Electronic / Dance', 'Rock / Alternative', 'Instrumental / Beat', 'Other'
];

function getDefaultScheduleInputValue() {
  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
  tomorrow.setMinutes(0, 0, 0);
  const offsetMs = tomorrow.getTimezoneOffset() * 60 * 1000;
  return new Date(tomorrow.getTime() - offsetMs).toISOString().slice(0, 16);
}

function isoToLocalInputValue(isoValue?: string | null) {
  if (!isoValue) return getDefaultScheduleInputValue();
  const parsed = new Date(isoValue);
  if (Number.isNaN(parsed.getTime())) return getDefaultScheduleInputValue();
  const offsetMs = parsed.getTimezoneOffset() * 60 * 1000;
  return new Date(parsed.getTime() - offsetMs).toISOString().slice(0, 16);
}

interface EditTrackModalProps {
  isOpen: boolean;
  onClose: () => void;
  track: any;
  userTier: string;
  onTrackUpdated: (updatedTrack: any) => void;
  existingAlbums?: string[];
}

export default function EditTrackModal({
  isOpen,
  onClose,
  track,
  userTier,
  onTrackUpdated,
  existingAlbums = [],
}: EditTrackModalProps) {
  const [title, setTitle] = useState('');
  const [genre, setGenre] = useState('Hip-Hop');
  const [price, setPrice] = useState('0.99');
  const [albumName, setAlbumName] = useState('');

  // Visibility & schedule release state (Artist & Label tiers)
  const canScheduleRelease = userTier === 'artist' || userTier === 'label';
  const [isPublic, setIsPublic] = useState(true);
  const [scheduleRelease, setScheduleRelease] = useState(false);
  const [releaseDateTime, setReleaseDateTime] = useState(getDefaultScheduleInputValue);

  // Artwork state
  const [artworkFile, setArtworkFile] = useState<File | null>(null);
  const [currentArtworkUrl, setCurrentArtworkUrl] = useState<string | null>(null);

  const [spotifyUrl, setSpotifyUrl] = useState('');
  const [appleMusicUrl, setAppleMusicUrl] = useState('');
  const [tidalUrl, setTidalUrl] = useState('');
  const [youtubeUrl, setYoutubeUrl] = useState('');
  const [pandoraUrl, setPandoraUrl] = useState('');

  const [spotifyEnabled, setSpotifyEnabled] = useState(true);
  const [appleMusicEnabled, setAppleMusicEnabled] = useState(true);
  const [tidalEnabled, setTidalEnabled] = useState(true);
  const [youtubeEnabled, setYoutubeEnabled] = useState(true);
  const [pandoraEnabled, setPandoraEnabled] = useState(true);

  const [backedUpUrls, setBackedUpUrls] = useState<{
    spotify_url?: string;
    apple_music_url?: string;
    tidal_url?: string;
    youtube_url?: string;
    pandora_url?: string;
  }>({});

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (track) {
      setTitle(track.title || '');
      setGenre(track.genre || 'Hip-Hop');
      setPrice(String(track.price ?? '0.99'));
      setAlbumName(track.album_name || '');

      const nextIsPublic = track.is_public ?? true;
      setIsPublic(Boolean(nextIsPublic));

      const hasFutureOrActiveSchedule =
        Boolean(track.is_scheduled) ||
        (Boolean(track.release_at) && new Date(track.release_at).getTime() > Date.now());
      setScheduleRelease(canScheduleRelease && Boolean(nextIsPublic) && hasFutureOrActiveSchedule);
      setReleaseDateTime(isoToLocalInputValue(track.release_at));
      const backup =
        track.disabled_stream_urls && typeof track.disabled_stream_urls === 'object'
          ? track.disabled_stream_urls
          : {};

      const nextSpotify = track.spotify_url || backup.spotify_url || '';
      const nextApple = track.apple_music_url || backup.apple_music_url || '';
      const nextTidal = track.tidal_url || backup.tidal_url || '';
      const nextYoutube = track.youtube_url || backup.youtube_url || '';
      const nextPandora = track.pandora_url || backup.pandora_url || '';

      setBackedUpUrls({
        spotify_url: backup.spotify_url || '',
        apple_music_url: backup.apple_music_url || '',
        tidal_url: backup.tidal_url || '',
        youtube_url: backup.youtube_url || '',
        pandora_url: backup.pandora_url || '',
      });

      setSpotifyUrl(nextSpotify);
      setAppleMusicUrl(nextApple);
      setTidalUrl(nextTidal);
      setYoutubeUrl(nextYoutube);
      setPandoraUrl(nextPandora);

      setSpotifyEnabled(Boolean(track.spotify_url?.trim()));
      setAppleMusicEnabled(Boolean(track.apple_music_url?.trim()));
      setTidalEnabled(Boolean(track.tidal_url?.trim()));
      setYoutubeEnabled(Boolean(track.youtube_url?.trim()));
      setPandoraEnabled(Boolean(track.pandora_url?.trim()));

      // Resolve existing artwork preview
      const artUrl = track.artwork_url || (track.artwork_file_path ? `https://chhwujiajdhaihupvuix.supabase.co/storage/v1/object/public/v2-cover-art/${track.artwork_file_path}` : null);
      setCurrentArtworkUrl(artUrl);
      setArtworkFile(null); // Reset file picker selection
    }
  }, [track, canScheduleRelease]);

  useEffect(() => {
    if (!isOpen || !track || typeof document === 'undefined') return;

    const previousBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      document.body.style.overflow = previousBodyOverflow;
    };
  }, [isOpen, track]);

  if (!isOpen || !track) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    let scheduledIso: string | null = null;
    const isScheduledDrop = canScheduleRelease && isPublic && scheduleRelease;

    if (isScheduledDrop) {
      if (!releaseDateTime) {
        setErrorMsg('Please choose a release date and time for your scheduled drop.');
        return;
      }
      const parsedDate = new Date(releaseDateTime);
      if (Number.isNaN(parsedDate.getTime())) {
        setErrorMsg('Please enter a valid scheduled release date and time.');
        return;
      }
      if (parsedDate.getTime() <= Date.now()) {
        setErrorMsg('Scheduled release time must be in the future.');
        return;
      }
      scheduledIso = parsedDate.toISOString();
    }

    setSaving(true);

    try {
      let artworkPath = track.artwork_file_path;

      // Upload new artwork file to v2-cover-art bucket if selected
      if (artworkFile) {
        const artworkFileName = `art-${Date.now()}-${artworkFile.name}`;
        const { data: artUpload, error: artError } = await _supabase.storage
          .from('v2-cover-art')
          .upload(artworkFileName, artworkFile);

        if (artError) throw artError;
        if (artUpload) {
          artworkPath = artUpload.path;
        }
      }

      const updatePayload: any = {
        title: title.trim(),
        genre,
        price: parseFloat(price) || 0,
        artwork_file_path: artworkPath,
        is_public: isPublic,
        ...(canScheduleRelease
          ? {
              is_scheduled: isScheduledDrop,
              release_at: scheduledIso,
            }
          : {}),
      };

      if (userTier === 'artist' || userTier === 'label') {
        const nextBackup: Record<string, string> = {};

        const resolvePlatform = (
          key: 'spotify_url' | 'apple_music_url' | 'tidal_url' | 'youtube_url' | 'pandora_url',
          rawValue: string,
          enabled: boolean
        ) => {
          const clean = rawValue.trim();
          if (enabled && clean) {
            return clean;
          }
          if (!enabled && clean) {
            nextBackup[key] = clean;
          }
          return null;
        };

        updatePayload.album_name = albumName.trim() || null;
        updatePayload.spotify_url = resolvePlatform('spotify_url', spotifyUrl, spotifyEnabled);
        updatePayload.apple_music_url = resolvePlatform(
          'apple_music_url',
          appleMusicUrl,
          appleMusicEnabled
        );
        updatePayload.tidal_url = resolvePlatform('tidal_url', tidalUrl, tidalEnabled);
        updatePayload.youtube_url = resolvePlatform('youtube_url', youtubeUrl, youtubeEnabled);
        updatePayload.pandora_url = resolvePlatform('pandora_url', pandoraUrl, pandoraEnabled);
        updatePayload.disabled_stream_urls = nextBackup;
      }

      const { data: updated, error } = await _supabase
        .from('tracks_pro')
        .update(updatePayload)
        .eq('id', track.id)
        .select('*')
        .single();

      if (error) throw error;

      alert(`Success! Track metadata & artwork for "${updated.title}" was updated.`);
      onTrackUpdated(updated);
      onClose();
    } catch (err: any) {
      console.error('Error updating track:', err);
      setErrorMsg(err.message || 'Failed to update track record.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 h-[100dvh] w-full bg-neutral-950/80 backdrop-blur-sm flex items-start sm:items-center justify-center z-50 p-3 sm:p-4 overflow-y-auto overscroll-y-contain touch-manipulation">
      <div className="bg-neutral-900 border border-neutral-800 rounded-3xl w-full max-w-lg p-4 sm:p-6 my-auto space-y-5 sm:space-y-6 text-left shadow-2xl max-h-[88dvh] overflow-y-auto overscroll-y-contain touch-manipulation">
        <div className="flex justify-between items-center border-b border-neutral-800 pb-4">
          <div>
            <h3 className="font-extrabold text-xl text-white">Edit Track, Artwork & DSP Links</h3>
            <p className="text-xs text-neutral-400 mt-0.5">Update metadata, attach cover art, and link streaming platforms.</p>
          </div>
          <button onClick={onClose} className="text-neutral-500 hover:text-white font-bold text-lg cursor-pointer">✕</button>
        </div>

        {errorMsg && (
          <div className="p-3 bg-red-500/10 border border-red-500/30 rounded-xl text-red-400 text-xs">
            {errorMsg}
          </div>
        )}

        <form onSubmit={handleSave} className="space-y-4">
          {/* Artwork Preview & Upload Section */}
          <div className="p-4 bg-neutral-950 border border-neutral-800 rounded-2xl flex items-center gap-4">
            <div className="w-16 h-16 rounded-xl bg-neutral-900 border border-neutral-800 overflow-hidden flex-shrink-0 flex items-center justify-center">
              {currentArtworkUrl ? (
                <img src={currentArtworkUrl} alt="Cover Preview" className="w-full h-full object-cover" />
              ) : (
                <span className="text-[9px] font-black text-neutral-600">NO ART</span>
              )}
            </div>
            <div className="space-y-1.5 flex-1">
              <label className="text-xs font-semibold text-neutral-300 block">Update Track Artwork (.jpg/.png)</label>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => setArtworkFile(e.target.files?.[0] || null)}
                className="w-full text-xs text-neutral-400 file:mr-2 file:py-1.5 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-neutral-800 file:text-neutral-200 hover:file:bg-neutral-700 cursor-pointer"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-neutral-300">Track Title *</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-4 py-2.5 text-base sm:text-sm text-white focus:outline-none focus:border-[#ff8c00]"
              />
            </div>
            
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-neutral-300">Genre *</label>
              <select
                required
                value={genre}
                onChange={(e) => setGenre(e.target.value)}
                className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-4 py-2.5 text-base sm:text-sm text-white focus:outline-none focus:border-[#ff8c00] cursor-pointer"
              >
                {PRESET_GENRES.map((g) => (
                  <option key={g} value={g}>{g}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-neutral-300">Track Price ($ USD)</label>
              <input
                type="number"
                step="0.01"
                required
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-4 py-2.5 text-base sm:text-sm text-white focus:outline-none focus:border-[#ff8c00]"
              />
            </div>
            
            {(userTier === 'artist' || userTier === 'label') ? (
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-neutral-300">Album / Project Name</label>
                <input
                  type="text"
                  value={albumName}
                  onChange={(e) => setAlbumName(e.target.value)}
                  placeholder="e.g. Deluxe EP"
                  className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-4 py-2.5 text-base sm:text-sm text-white focus:outline-none focus:border-[#ff8c00]"
                />
              </div>
            ) : (
              <div className="space-y-1.5 opacity-40">
                <label className="text-xs font-semibold text-neutral-500">Album Assignment (Artist+)</label>
                <input type="text" disabled placeholder="Upgrade to unlock" className="w-full bg-neutral-950 border border-neutral-900 rounded-xl px-4 py-2.5 text-sm text-neutral-600 cursor-not-allowed" />
              </div>
            )}
          </div>

          <div className="p-3.5 bg-neutral-950 border border-neutral-800 rounded-xl flex items-center justify-between gap-3">
            <div>
              <span className="text-xs font-bold text-white block">
                Visibility: {isPublic ? 'Public' : 'Private'}
              </span>
              {!isPublic && (
                <span className="text-[11px] text-neutral-400">
                  Hidden from the public catalog and vault until switched back to Public.
                </span>
              )}
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={isPublic}
              onClick={() => {
                setErrorMsg(null);
                setIsPublic((prev) => {
                  const next = !prev;
                  if (!next) {
                    setScheduleRelease(false);
                  }
                  return next;
                });
              }}
              className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                isPublic ? 'bg-[#ff8c00]' : 'bg-neutral-700'
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-neutral-950 shadow transition ${
                  isPublic ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          {canScheduleRelease && isPublic && (
            <div className="p-3.5 bg-neutral-950 border border-neutral-800 rounded-xl space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <span className="text-xs font-bold text-white block">Schedule Release</span>
                  {scheduleRelease && (
                    <span className="text-[11px] text-neutral-400">
                      Scheduled for a later date—stays hidden until your chosen release time.
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={scheduleRelease}
                  onClick={() => {
                    setErrorMsg(null);
                    setScheduleRelease((prev) => {
                      const next = !prev;
                      if (next && !releaseDateTime) {
                        setReleaseDateTime(getDefaultScheduleInputValue());
                      }
                      return next;
                    });
                  }}
                  className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                    scheduleRelease ? 'bg-[#ff8c00]' : 'bg-neutral-700'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-neutral-950 shadow transition ${
                      scheduleRelease ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {scheduleRelease && (
                <div className="space-y-1.5 pt-2 border-t border-neutral-800 min-w-0">
                  <label className="text-xs font-bold text-[#ff8c00] block">
                    Release Date &amp; Time (Local) *
                  </label>
                  <div className="w-full max-w-full min-w-0 overflow-hidden rounded-xl">
                    <input
                      type="datetime-local"
                      required={scheduleRelease}
                      value={releaseDateTime}
                      onChange={(e) => setReleaseDateTime(e.target.value)}
                      className="block w-full max-w-full min-w-0 appearance-none bg-neutral-900 border border-neutral-800 focus:border-[#ff8c00] rounded-xl px-3 py-2.5 text-sm text-white outline-none"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {(userTier === 'artist' || userTier === 'label') ? (
            <div className="border-t border-neutral-800 pt-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#ff8c00] uppercase tracking-wider block">
                  Streaming Platform Links
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const anyEnabled =
                      spotifyEnabled ||
                      appleMusicEnabled ||
                      tidalEnabled ||
                      youtubeEnabled ||
                      pandoraEnabled;
                    if (anyEnabled) {
                      setBackedUpUrls({
                        spotify_url: spotifyUrl.trim() || backedUpUrls.spotify_url || '',
                        apple_music_url: appleMusicUrl.trim() || backedUpUrls.apple_music_url || '',
                        tidal_url: tidalUrl.trim() || backedUpUrls.tidal_url || '',
                        youtube_url: youtubeUrl.trim() || backedUpUrls.youtube_url || '',
                        pandora_url: pandoraUrl.trim() || backedUpUrls.pandora_url || '',
                      });
                      setSpotifyEnabled(false);
                      setAppleMusicEnabled(false);
                      setTidalEnabled(false);
                      setYoutubeEnabled(false);
                      setPandoraEnabled(false);
                    } else {
                      const sp = spotifyUrl.trim() || backedUpUrls.spotify_url || '';
                      const ap = appleMusicUrl.trim() || backedUpUrls.apple_music_url || '';
                      const ti = tidalUrl.trim() || backedUpUrls.tidal_url || '';
                      const yt = youtubeUrl.trim() || backedUpUrls.youtube_url || '';
                      const pa = pandoraUrl.trim() || backedUpUrls.pandora_url || '';

                      setSpotifyUrl(sp);
                      setAppleMusicUrl(ap);
                      setTidalUrl(ti);
                      setYoutubeUrl(yt);
                      setPandoraUrl(pa);

                      setSpotifyEnabled(Boolean(sp));
                      setAppleMusicEnabled(Boolean(ap));
                      setTidalEnabled(Boolean(ti));
                      setYoutubeEnabled(Boolean(yt));
                      setPandoraEnabled(Boolean(pa));
                    }
                  }}
                  className="text-[11px] font-bold text-neutral-300 hover:text-[#ff8c00] cursor-pointer"
                >
                  {spotifyEnabled ||
                  appleMusicEnabled ||
                  tidalEnabled ||
                  youtubeEnabled ||
                  pandoraEnabled
                    ? 'Disable All'
                    : 'Re-enable Links'}
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[
                  {
                    label: 'Spotify',
                    url: spotifyUrl,
                    setUrl: setSpotifyUrl,
                    enabled: spotifyEnabled,
                    setEnabled: setSpotifyEnabled,
                  },
                  {
                    label: 'Apple Music',
                    url: appleMusicUrl,
                    setUrl: setAppleMusicUrl,
                    enabled: appleMusicEnabled,
                    setEnabled: setAppleMusicEnabled,
                  },
                  {
                    label: 'Tidal',
                    url: tidalUrl,
                    setUrl: setTidalUrl,
                    enabled: tidalEnabled,
                    setEnabled: setTidalEnabled,
                  },
                  {
                    label: 'YouTube',
                    url: youtubeUrl,
                    setUrl: setYoutubeUrl,
                    enabled: youtubeEnabled,
                    setEnabled: setYoutubeEnabled,
                  },
                  {
                    label: 'Pandora',
                    url: pandoraUrl,
                    setUrl: setPandoraUrl,
                    enabled: pandoraEnabled,
                    setEnabled: setPandoraEnabled,
                  },
                ].map((dsp) => (
                  <div
                    key={dsp.label}
                    className="flex items-center gap-2 bg-neutral-950 border border-neutral-800 rounded-xl px-2.5 py-1.5"
                  >
                    <input
                      type="checkbox"
                      checked={dsp.enabled}
                      onChange={(e) => dsp.setEnabled(e.target.checked)}
                      aria-label={`Enable ${dsp.label}`}
                      className="w-3.5 h-3.5 rounded accent-[#ff8c00] cursor-pointer flex-shrink-0"
                    />
                    <input
                      type="url"
                      value={dsp.url}
                      onChange={(e) => {
                        const val = e.target.value;
                        dsp.setUrl(val);
                        if (val.trim()) dsp.setEnabled(true);
                      }}
                      placeholder={`${dsp.label} URL`}
                      className={`w-full bg-transparent text-base sm:text-xs focus:outline-none ${
                        dsp.enabled ? 'text-white' : 'text-neutral-500 line-through'
                      }`}
                    />
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="border-t border-neutral-800 pt-3">
              <p className="text-[11px] text-neutral-500 italic">💡 Upgrade to Artist or Label tier to attach streaming platform links to your tracks.</p>
            </div>
          )}

          <div className="flex gap-3 pt-2">
            <button type="button" onClick={onClose} className="flex-1 bg-neutral-800 hover:bg-neutral-700 text-white font-bold py-2.5 rounded-xl text-xs cursor-pointer">Cancel</button>
            <button type="submit" disabled={saving} className="flex-1 bg-[#ff8c00] hover:bg-[#e07b00] text-neutral-950 font-extrabold py-2.5 rounded-xl text-xs cursor-pointer disabled:opacity-50">
              {saving ? 'Uploading Art & Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
