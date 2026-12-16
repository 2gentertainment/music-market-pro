'use client';

import { useState, useEffect } from 'react';
import { supabase as _supabase } from '@/utils/supabase';

export default function AlbumSettingsModal({
  isOpen,
  onClose,
  albumName,
  artistHandle,
  onSaved,
}: {
  isOpen: boolean;
  onClose: () => void;
  albumName: string;
  artistHandle: string;
  onSaved: () => void;
}) {
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [priceInput, setPriceInput] = useState<string>('');
  const [loadingMeta, setLoadingMeta] = useState(false);
  const [saving, setSaving] = useState(false);
  const [updatingDsp, setUpdatingDsp] = useState(false);
  const [dspStatusMsg, setDspStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || typeof document === 'undefined') return;

    const previousBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      document.body.style.overflow = previousBodyOverflow;
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;

    async function loadExistingAlbumMeta() {
      setCoverFile(null);
      setDspStatusMsg(null);
      setLoadingMeta(true);
      try {
        const cleanAlbumName = albumName.trim();
        const cleanHandle = artistHandle?.trim() || '';

        let query = _supabase
          .from('albums_meta')
          .select('price, album_name, artist_handle')
          .ilike('album_name', cleanAlbumName);

        if (cleanHandle) {
          query = query.ilike('artist_handle', cleanHandle);
        }

        const { data } = await query.limit(1).maybeSingle();
        if (!cancelled) {
          if (data && data.price !== null && data.price !== undefined) {
            setPriceInput(String(data.price));
          } else {
            setPriceInput('');
          }
        }
      } catch (err) {
        console.error('Error loading album metadata:', err);
      } finally {
        if (!cancelled) {
          setLoadingMeta(false);
        }
      }
    }

    loadExistingAlbumMeta();
    return () => {
      cancelled = true;
    };
  }, [isOpen, albumName, artistHandle]);

  if (!isOpen) return null;

  const trimmedPrice = priceInput.trim();
  const parsedPrice = trimmedPrice === '' ? null : Number(trimmedPrice);
  const isValidPrice =
    trimmedPrice === '' || (parsedPrice !== null && !Number.isNaN(parsedPrice) && parsedPrice >= 0);

  const canSave = !saving && !loadingMeta && isValidPrice && (Boolean(coverFile) || trimmedPrice !== '');

  const handleAlbumDspToggle = async (enableStreaming: boolean) => {
    if (updatingDsp || saving || loadingMeta) return;

    const cleanAlbumName = albumName.trim();
    const cleanHandle = artistHandle?.trim() || '';
    const targetLower = cleanAlbumName.toLowerCase();

    setUpdatingDsp(true);
    setDspStatusMsg(null);

    try {
      let query = _supabase
        .from('tracks_pro')
        .select('id, album_name, artist_handle, spotify_url, apple_music_url, tidal_url, youtube_url, pandora_url, disabled_stream_urls')
        .is('deleted_at', null)
        .ilike('album_name', `%${cleanAlbumName}%`);

      if (cleanHandle) {
        query = query.ilike('artist_handle', cleanHandle);
      }

      const { data: candidateTracks, error: fetchErr } = await query;
      if (fetchErr) throw fetchErr;

      const albumTracks = (candidateTracks || []).filter((t) =>
        String(t.album_name || '')
          .split(',')
          .map((s) => s.trim().toLowerCase())
          .includes(targetLower)
      );

      if (albumTracks.length === 0) {
        setDspStatusMsg('No tracks matched this album.');
        return;
      }

      const dspKeys = [
        'spotify_url',
        'apple_music_url',
        'tidal_url',
        'youtube_url',
        'pandora_url',
      ] as const;

      await Promise.all(
        albumTracks.map(async (track) => {
          const existingBackup =
            track.disabled_stream_urls && typeof track.disabled_stream_urls === 'object'
              ? { ...track.disabled_stream_urls }
              : {};

          const patch: Record<string, any> = !enableStreaming
            ? (() => {
                for (const key of dspKeys) {
                  const currentVal = String(track[key] || '').trim();
                  if (currentVal) existingBackup[key] = currentVal;
                }
                return {
                  spotify_url: null,
                  apple_music_url: null,
                  tidal_url: null,
                  youtube_url: null,
                  pandora_url: null,
                  disabled_stream_urls: existingBackup,
                };
              })()
            : {
                spotify_url: track.spotify_url || existingBackup.spotify_url || null,
                apple_music_url: track.apple_music_url || existingBackup.apple_music_url || null,
                tidal_url: track.tidal_url || existingBackup.tidal_url || null,
                youtube_url: track.youtube_url || existingBackup.youtube_url || null,
                pandora_url: track.pandora_url || existingBackup.pandora_url || null,
                disabled_stream_urls: {},
              };

          const { error: updateErr } = await _supabase
            .from('tracks_pro')
            .update(patch)
            .eq('id', track.id);

          if (updateErr) throw updateErr;
        })
      );

      setDspStatusMsg(
        enableStreaming
          ? `Restored streaming links across ${albumTracks.length} track(s).`
          : `Disabled streaming links across ${albumTracks.length} track(s) for pre-sale.`
      );
      onSaved();
    } catch (err: any) {
      console.error('Album DSP toggle error:', err);
      setDspStatusMsg(err?.message || 'Failed to update album streaming links.');
    } finally {
      setUpdatingDsp(false);
    }
  };

  const handleSave = async () => {
    if (!isValidPrice) {
      alert('Please enter a valid non-negative price (e.g., 9.99 or 0).');
      return;
    }

    if (!coverFile && trimmedPrice === '') {
      onClose();
      return;
    }

    setSaving(true);
    try {
      const cleanAlbumName = albumName.trim();
      const cleanHandle = artistHandle?.trim() || null;
      const {
        data: { session },
      } = await _supabase.auth.getSession();

      let uploadedArtPath: string | undefined;

      if (coverFile) {
        const safeName = coverFile.name.replace(/[^a-zA-Z0-9._-]/g, '_');
        const fileName = `album-master-${Date.now()}-${safeName}`;
        const { data: uploadData, error: uploadError } = await _supabase.storage
          .from('v2-cover-art')
          .upload(fileName, coverFile);

        if (uploadError) throw uploadError;
        uploadedArtPath = uploadData?.path || fileName;
      }

      const payload: Record<string, any> = {
        user_id: session?.user?.id,
        artist_handle: cleanHandle,
        album_name: cleanAlbumName,
      };

      if (uploadedArtPath) {
        payload.artwork_file_path = uploadedArtPath;
      }

      if (trimmedPrice !== '' && parsedPrice !== null) {
        payload.price = Number(parsedPrice.toFixed(2));
      }

      const { error: dbError } = await _supabase
        .from('albums_meta')
        .upsert([payload], { onConflict: 'artist_handle,album_name' });

      if (dbError) throw dbError;

      alert('Album settings updated successfully!');
      onSaved();
      onClose();
    } catch (err: any) {
      console.error('Error saving album settings:', err);
      alert(`Failed to save album settings: ${err?.message || 'Unknown error'}`);
    } finally {
      setSaving(false);
      setCoverFile(null);
    }
  };

  return (
    <div className="fixed inset-0 h-[100dvh] w-full bg-neutral-950/80 backdrop-blur-sm flex items-start sm:items-center justify-center z-50 p-3 sm:p-4 overflow-y-auto overscroll-y-contain touch-manipulation">
      <div className="bg-neutral-900 border border-neutral-800 rounded-3xl w-full max-w-md p-4 sm:p-6 my-auto space-y-5 text-left shadow-2xl max-h-[88dvh] overflow-y-auto overscroll-y-contain touch-manipulation">
        <div className="flex justify-between items-center border-b border-neutral-800 pb-4">
          <div>
            <h3 className="font-extrabold text-lg text-white">Project Settings</h3>
            <p className="text-xs text-neutral-400 mt-0.5">
              Manage artwork and pricing for &ldquo;{albumName}&rdquo;.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-neutral-500 hover:text-white font-bold text-lg cursor-pointer"
          >
            ✕
          </button>
        </div>

        <div className="space-y-4">
          <div className="space-y-2">
            <label
              htmlFor="album-price-input"
              className="text-xs font-bold text-[#ff8c00] uppercase tracking-wider block"
            >
              Album Price (USD)
            </label>
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-neutral-400">
                $
              </span>
              <input
                id="album-price-input"
                type="number"
                step="0.01"
                min="0"
                placeholder={loadingMeta ? 'Loading price...' : '9.99'}
                value={priceInput}
                disabled={loadingMeta || saving}
                onChange={(e) => setPriceInput(e.target.value)}
                className="w-full bg-neutral-950 border border-neutral-800 focus:border-[#ff8c00] rounded-xl pl-7 pr-3.5 py-2.5 text-sm text-white outline-none transition-colors"
              />
            </div>
            {!isValidPrice && (
              <p className="text-[11px] text-red-400">Enter a valid amount of $0.00 or higher.</p>
            )}
          </div>

          <div className="space-y-2">
            <label className="text-xs font-bold text-[#ff8c00] uppercase tracking-wider block">
              Upload New Master Artwork
            </label>
            <input
              type="file"
              accept="image/*"
              onChange={(e) => setCoverFile(e.target.files?.[0] || null)}
              className="w-full text-xs text-neutral-400 file:mr-2 file:py-2 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-[#ff8c00] file:text-neutral-950 hover:file:bg-[#e07b00] cursor-pointer"
            />
          </div>

          <div className="border-t border-neutral-800 pt-4 space-y-2.5">
            <span className="text-xs font-bold text-[#ff8c00] uppercase tracking-wider block">
              Album Streaming Availability (All Tracks)
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={updatingDsp || saving || loadingMeta}
                onClick={() => handleAlbumDspToggle(false)}
                className="flex-1 bg-neutral-800 hover:bg-neutral-700 text-neutral-200 font-bold py-2 px-3 rounded-xl text-xs border border-neutral-700 cursor-pointer disabled:opacity-50"
              >
                {updatingDsp ? 'Working...' : 'Disable Album DSP'}
              </button>
              <button
                type="button"
                disabled={updatingDsp || saving || loadingMeta}
                onClick={() => handleAlbumDspToggle(true)}
                className="flex-1 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 font-bold py-2 px-3 rounded-xl text-xs border border-emerald-500/40 cursor-pointer disabled:opacity-50"
              >
                {updatingDsp ? 'Working...' : 'Enable Album DSP'}
              </button>
            </div>
            {dspStatusMsg && (
              <p className="text-[11px] text-emerald-400 font-medium">{dspStatusMsg}</p>
            )}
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
            disabled={!canSave}
            onClick={handleSave}
            className="flex-1 bg-[#ff8c00] hover:bg-[#e07b00] text-neutral-950 font-extrabold py-2.5 rounded-xl text-xs cursor-pointer disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>
      </div>
    </div>
  );
}
