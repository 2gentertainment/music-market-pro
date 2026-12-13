'use client';

import { useState, useEffect } from 'react';
import { supabase as _supabase } from '@/utils/supabase';

interface AddToAlbumModalProps {
  isOpen: boolean;
  onClose: () => void;
  tracks: Array<any>;
  existingAlbums: Array<string>;
  onTracksUpdated: (updatedTracks: Array<any>) => void;
  userTier?: string;                // 👈 Added userTier support
  rosterArtists?: Array<any>;       // 👈 Added rosterArtists support
}

export default function AddToAlbumModal({
  isOpen,
  onClose,
  tracks,
  existingAlbums,
  onTracksUpdated,
  userTier,
  rosterArtists,
}: AddToAlbumModalProps) {
  const [isCreatingNew, setIsCreatingNew] = useState<boolean>(existingAlbums.length === 0);
  const [newAlbumName, setNewAlbumName] = useState<string>('');
  const [selectedAlbum, setSelectedAlbum] = useState<string>(existingAlbums[0] || '');
  const [selectedTrackIds, setSelectedTrackIds] = useState<string[]>([]);
  const [selectedAlbumArtist, setSelectedAlbumArtist] = useState<string>(''); // 👈 Added artist assignment state
  const [trackSearchQuery, setTrackSearchQuery] = useState<string>('');
  const [isSchedulingEnabled, setIsSchedulingEnabled] = useState<boolean>(false);
  const [releaseAtLocal, setReleaseAtLocal] = useState<string>('');
  const [saving, setSaving] = useState(false);

  // Sync mode when modal opens
  useEffect(() => {
    if (isOpen) {
      if (existingAlbums.length === 0) {
        setIsCreatingNew(true);
        setSelectedAlbum('');
        setSelectedTrackIds([]);
      } else {
        setIsCreatingNew(false);
        setSelectedAlbum((prev) => (prev && existingAlbums.includes(prev) ? prev : existingAlbums[0]));
      }
      setNewAlbumName('');
      setTrackSearchQuery('');
      setIsSchedulingEnabled(false);
      setReleaseAtLocal('');
      setSelectedAlbumArtist(rosterArtists?.[0]?.artist_handle || rosterArtists?.[0]?.handle || '');

    }
  }, [isOpen, existingAlbums, rosterArtists]);

  // Pre-check tracks that already belong to the selected album (respecting existing album_order)
  useEffect(() => {
    if (!isCreatingNew && selectedAlbum) {
      const currentInAlbum = tracks
        .filter((t) => {
          const list = t.album_name ? t.album_name.split(',').map((s: string) => s.trim()) : [];
          return list.includes(selectedAlbum);
        })
        .sort((a, b) => (a.album_order ?? 9999) - (b.album_order ?? 9999))
        .map((t) => String(t.id));
      setSelectedTrackIds(currentInAlbum);
    } else if (isCreatingNew) {
      setSelectedTrackIds([]);
    }
  }, [selectedAlbum, isCreatingNew, tracks, isOpen]);

  useEffect(() => {
    if (!isOpen || typeof document === 'undefined') return;

    const previousBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      document.body.style.overflow = previousBodyOverflow;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const toggleTrackSelection = (trackId: string | number) => {
    const idStr = String(trackId);
    setSelectedTrackIds((prev) =>
      prev.includes(idStr) ? prev.filter((id) => id !== idStr) : [...prev, idStr]
    );
  };

  const handleSave = async () => {
    const targetAlbum = isCreatingNew ? newAlbumName.trim() : selectedAlbum.trim();

    if (!targetAlbum) {
      alert('Please enter or select a valid album name.');
      return;
    }

    setSaving(true);
    try {
      const selectionOrderMap = new Map<string, number>();
      selectedTrackIds.forEach((id, idx) => {
        selectionOrderMap.set(String(id), idx);
      });

      const updatedTracks = tracks.map(track => {
        const idStr = String(track.id);
        const isSelected = selectionOrderMap.has(idStr);
        
        // Parse existing comma-separated albums into a clean list
        const existingAlbumsList = track.album_name 
          ? track.album_name.split(',').map((s: string) => s.trim()).filter(Boolean)
          : [];

        let newArtistHandle = track.artist_handle;
        let nextAlbumOrder = track.album_order;

        if (isSelected) {
          // Add targetAlbum if not already present (keeps existing albums intact for deluxe/multi-project releases)
          if (!existingAlbumsList.includes(targetAlbum)) {
            existingAlbumsList.push(targetAlbum);
          }
          if (isCreatingNew || track.album_order === null || track.album_order === undefined) {
            nextAlbumOrder = selectionOrderMap.get(idStr) ?? 0;
          }
          // 👇 If label tier and creating a new album, explicitly assign the chosen roster artist handle
          if (userTier === 'label' && isCreatingNew && selectedAlbumArtist) {
            newArtistHandle = selectedAlbumArtist;
          }
        } else if (!isCreatingNew) {
          // Remove targetAlbum if unselected in edit mode
          const index = existingAlbumsList.indexOf(targetAlbum);
          if (index !== -1) {
            existingAlbumsList.splice(index, 1);
          }
        }

        const newAlbumString = existingAlbumsList.length > 0 ? existingAlbumsList.join(', ') : null;
        return {
          ...track,
          album_name: newAlbumString,
          artist_handle: newArtistHandle,
          album_order: nextAlbumOrder,
        };
      });

      // Save changes to Supabase for modified tracks
      for (const track of updatedTracks) {
        const originalTrack = tracks.find(t => t.id === track.id);
        if (
          originalTrack?.album_name !== track.album_name ||
          originalTrack?.artist_handle !== track.artist_handle ||
          originalTrack?.album_order !== track.album_order
        ) {
          const { error } = await _supabase
            .from('tracks_pro')
            .update({
              album_name: track.album_name,
              artist_handle: track.artist_handle,
              album_order: track.album_order,
            })
            .eq('id', track.id);
          if (error) throw error;
        }
      }

      if (isSchedulingEnabled && releaseAtLocal.trim()) {
        const parsedMs = Date.parse(releaseAtLocal);
        if (Number.isNaN(parsedMs)) {
          alert('Please enter a valid scheduled release date and time.');
          setSaving(false);
          return;
        }

        const { data: { session } } = await _supabase.auth.getSession();
        const firstSelectedTrackId = selectedTrackIds[0];
        const firstSelectedTrack = firstSelectedTrackId
          ? updatedTracks.find((t) => String(t.id) === String(firstSelectedTrackId))
          : undefined;
        const resolvedAlbumHandle = (
          (userTier === 'label' && isCreatingNew && selectedAlbumArtist)
            ? selectedAlbumArtist
            : firstSelectedTrack?.artist_handle ||
              rosterArtists?.[0]?.artist_handle ||
              rosterArtists?.[0]?.handle ||
              ''
        ).trim();

        const { error: metaErr } = await _supabase
          .from('albums_meta')
          .upsert(
            [
              {
                user_id: session?.user?.id,
                artist_handle: resolvedAlbumHandle,
                album_name: targetAlbum,
                release_at: new Date(parsedMs).toISOString(),
              },
            ],
            { onConflict: 'artist_handle,album_name' }
          );

        if (metaErr) throw metaErr;
      }

      onTracksUpdated(updatedTracks);
      onClose();
    } catch (err: any) {
      console.error('Error updating album tracks:', err);
      alert(`Failed to update album assignment: ${err?.message || 'Database error'}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 h-[100dvh] w-full bg-neutral-950/80 backdrop-blur-sm flex items-start sm:items-center justify-center z-50 p-3 sm:p-4 overflow-y-auto overscroll-y-contain touch-manipulation">
      <div className="bg-neutral-900 border border-neutral-800 rounded-3xl w-full max-w-lg p-4 sm:p-6 my-auto space-y-5 sm:space-y-6 text-left shadow-2xl max-h-[88dvh] overflow-y-auto overflow-x-hidden overscroll-y-contain touch-manipulation">
        <div className="flex justify-between items-center border-b border-neutral-800 pb-4">
          <div>
            <h3 className="font-extrabold text-xl text-white">Manage Project Album Songs</h3>
            <p className="text-xs text-neutral-400 mt-0.5">Add tracks across multiple albums without removing them from others.</p>
          </div>
          <button onClick={onClose} className="text-neutral-500 hover:text-white font-bold text-lg cursor-pointer">✕</button>
        </div>

        {/* Album Selector or New Album Input */}
        <div className="space-y-2">
          <div className="flex justify-between items-center">
            <label className="text-xs font-semibold text-neutral-300 uppercase tracking-wider">
              {isCreatingNew ? 'New Album / Project Title' : 'Target Album / Project'}
            </label>
            {existingAlbums.length > 0 && (
              <button
                type="button"
                onClick={() => setIsCreatingNew(!isCreatingNew)}
                className="text-[11px] font-bold text-[#ff8c00] hover:underline cursor-pointer"
              >
                {isCreatingNew ? 'Select Existing Album' : '+ Create New Album'}
              </button>
            )}
          </div>

          {isCreatingNew ? (
            <input
              type="text"
              placeholder="Enter new album or EP title..."
              value={newAlbumName}
              onChange={(e) => setNewAlbumName(e.target.value)}
              className="w-full bg-neutral-950 border border-neutral-800 focus:border-[#ff8c00] rounded-xl px-3 py-2.5 text-base sm:text-xs text-white outline-none"
              autoFocus
            />
          ) : (
            <select
              value={selectedAlbum}
              onChange={(e) => setSelectedAlbum(e.target.value)}
              className="w-full bg-neutral-950 border border-neutral-800 focus:border-[#ff8c00] rounded-xl px-3 py-2.5 text-base sm:text-xs text-white outline-none cursor-pointer"
            >
              {existingAlbums.map((alb) => (
                <option key={alb} value={alb}>{alb}</option>
              ))}
            </select>
          )}
        </div>

        {/* 👇 Label Tier: Assign Artist to New Album Project */}
        {userTier === 'label' && isCreatingNew && rosterArtists && rosterArtists.length > 0 && (
          <div className="space-y-2 pt-1">
            <label className="text-xs font-semibold text-neutral-300 uppercase tracking-wider block">
              Assign Album to Roster Artist
            </label>
            <select
              value={selectedAlbumArtist}
              onChange={(e) => setSelectedAlbumArtist(e.target.value)}
              className="w-full bg-neutral-950 border border-neutral-800 focus:border-[#ff8c00] rounded-xl px-3 py-2.5 text-base sm:text-xs text-white outline-none cursor-pointer"
            >
              {rosterArtists.map((artist) => {
                const handleToUse = artist.artist_handle || artist.handle;
                const formattedHandle = artist.artist_handle
                  ?.trim()
                  .replace(/[-_]+/g, ' ')
                  .replace(/\b\w/g, (ch: string) => ch.toUpperCase());
                const displayName =
                  artist.stage_name?.trim() ||
                  formattedHandle ||
                  artist.handle?.trim() ||
                  artist.name?.trim() ||
                  handleToUse;
                return (
                  <option key={artist.id || handleToUse} value={handleToUse}>
                    {displayName} (@{handleToUse})
                  </option>
                );
              })}

            </select>
          </div>
        )}

        {/* Optional Release Schedule Toggle */}
        <div className="space-y-2 pt-1">
          <label className="flex items-center gap-2.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={isSchedulingEnabled}
              onChange={(e) => {
                const checked = e.target.checked;
                setIsSchedulingEnabled(checked);
                if (!checked) {
                  setReleaseAtLocal('');
                }
              }}
              className="w-4 h-4 rounded accent-[#ff8c00] cursor-pointer"
            />
            <span className="text-xs font-semibold text-neutral-300 uppercase tracking-wider">
              Schedule Release Date &amp; Time
            </span>
          </label>

          {isSchedulingEnabled && (
            <div className="space-y-1.5 pl-4 sm:pl-6 min-w-0 w-full">
              <div className="flex items-center justify-between gap-2 min-w-0">
                <span className="text-[11px] text-neutral-400 leading-snug">
                  Album stays hidden on the public player until this time
                </span>
                {releaseAtLocal && (
                  <button
                    type="button"
                    onClick={() => setReleaseAtLocal('')}
                    className="text-[11px] font-bold text-[#ff8c00] hover:underline cursor-pointer flex-shrink-0"
                  >
                    Clear
                  </button>
                )}
              </div>
              <div className="w-full min-w-0 overflow-hidden rounded-xl border border-neutral-800 focus-within:border-[#ff8c00] bg-neutral-950">
                <input
                  type="datetime-local"
                  value={releaseAtLocal}
                  onChange={(e) => setReleaseAtLocal(e.target.value)}
                  style={{ maxWidth: '100%', width: '100%' }}
                  className="block w-0 min-w-full max-w-full box-border bg-transparent px-3 py-2 text-sm sm:text-xs text-white outline-none appearance-none"
                />
              </div>
            </div>
          )}
        </div>

        {/* Search Index & Tracks List with Multi-Album Indicators */}
        <div className="space-y-2.5">
          {tracks.length > 0 && (
            <div className="relative flex items-center">
              <svg
                className="w-3.5 h-3.5 text-neutral-500 absolute left-3 pointer-events-none"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.4"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <circle cx="11" cy="11" r="8" />
                <line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
              <input
                type="text"
                placeholder="Search tracks by title, artist, or album..."
                value={trackSearchQuery}
                onChange={(e) => setTrackSearchQuery(e.target.value)}
                className="w-full bg-neutral-950 border border-neutral-800 focus:border-[#ff8c00] rounded-xl pl-8 pr-16 py-2 text-base sm:text-xs text-white outline-none touch-manipulation"
              />
              {trackSearchQuery && (
                <button
                  type="button"
                  onClick={() => setTrackSearchQuery('')}
                  className="text-[11px] font-bold text-[#ff8c00] hover:underline absolute right-3 cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>
          )}

          <div className="space-y-2 max-h-[50vh] overflow-y-auto pr-1">
            {(() => {
              const q = trackSearchQuery.trim().toLowerCase();
              const visibleTracks = q
                ? tracks.filter(
                    (t) =>
                      t.title?.toLowerCase().includes(q) ||
                      t.artist_handle?.toLowerCase().includes(q) ||
                      t.album_name?.toLowerCase().includes(q)
                  )
                : tracks;

              if (tracks.length === 0) {
                return (
                  <div className="text-center py-6 text-neutral-500 text-xs">
                    No tracks available in your catalogue.
                  </div>
                );
              }

              if (visibleTracks.length === 0) {
                return (
                  <div className="text-center py-6 text-neutral-500 text-xs">
                    No tracks matching &ldquo;{trackSearchQuery}&rdquo;.
                  </div>
                );
              }

              return visibleTracks.map((track) => {
              const isChecked = selectedTrackIds.includes(String(track.id));
              const artUrl = track.artwork_url || (track.artwork_file_path ? `https://chhwujiajdhaihupvuix.supabase.co/storage/v1/object/public/v2-cover-art/${track.artwork_file_path}` : null);
              
              const trackAlbums = track.album_name ? track.album_name.split(',').map((s: string) => s.trim()) : [];
              const isInThisAlbum = !isCreatingNew && trackAlbums.includes(selectedAlbum);
              const isInOtherAlbums = trackAlbums.length > 0 && (!isInThisAlbum || trackAlbums.length > 1);

              return (
                <div
                  key={track.id}
                  onClick={() => toggleTrackSelection(track.id)}
                  className={`p-3 rounded-xl border flex items-center justify-between cursor-pointer transition-all ${
                    isChecked
                      ? 'bg-[#ff8c00]/10 border-[#ff8c00]/60 shadow-[0_0_12px_rgba(255,140,0,0.15)]'
                      : 'bg-neutral-950 border-neutral-800 hover:border-neutral-700'
                  }`}
                >
                  <div className="flex items-center gap-3.5 truncate pr-2">
                    {/* Custom Checkbox */}
                    <div className={`w-5 h-5 rounded-lg border flex items-center justify-center flex-shrink-0 transition-colors ${
                      isChecked ? 'bg-[#ff8c00] border-[#ff8c00] text-neutral-950 font-bold text-xs' : 'bg-neutral-900 border-neutral-700'
                    }`}>
                      {isChecked && '✓'}
                    </div>

                    {/* Thumbnail Artwork */}
                    <div className="w-10 h-10 rounded-lg bg-neutral-900 border border-neutral-800 overflow-hidden flex-shrink-0 flex items-center justify-center">
                      {artUrl ? (
                        <img src={artUrl} alt={track.title} className="w-full h-full object-cover" />
                      ) : (
                        <span className="text-[8px] font-bold text-neutral-600">ART</span>
                      )}
                    </div>

                    {/* Track Info */}
                    <div className="truncate">
                      <h4 className="text-xs font-bold text-white truncate">{track.title}</h4>
                      <p className="text-[10px] text-neutral-400 truncate">
                        {track.album_name ? `Albums: ${track.album_name}` : 'Unassigned Single'} {track.artist_handle ? `• @${track.artist_handle}` : ''}
                      </p>
                    </div>
                  </div>

                  <span className={`text-[10px] font-bold px-2 py-1 rounded-md flex-shrink-0 ${
                    isInThisAlbum 
                      ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30' 
                      : isInOtherAlbums
                      ? 'bg-[#ff8c00]/10 text-[#ff8c00] border border-[#ff8c00]/30'
                      : 'bg-neutral-900 text-neutral-500 border border-neutral-800'
                  }`}>
                    {isInThisAlbum ? 'In Album' : (isInOtherAlbums ? 'In Other Album' : 'Available')}
                  </span>
                </div>
              );
            });
            })()}
          </div>
        </div>

        <div className="flex gap-3 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 bg-neutral-800 hover:bg-neutral-700 text-white font-bold py-2.5 rounded-xl text-xs cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="flex-1 bg-[#ff8c00] hover:bg-[#e07b00] text-neutral-950 font-extrabold py-2.5 rounded-xl text-xs cursor-pointer disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Save Album Assignments'}
          </button>
        </div>
      </div>
    </div>
  );
}
