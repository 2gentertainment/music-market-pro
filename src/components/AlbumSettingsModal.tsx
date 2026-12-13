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
  const [releaseAtLocal, setReleaseAtLocal] = useState<string>('');
  const [initialReleaseAtIso, setInitialReleaseAtIso] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const toLocalDateTimeInput = (isoValue?: string | null) => {
    if (!isoValue) return '';
    const parsed = new Date(isoValue);
    if (Number.isNaN(parsed.getTime())) return '';
    const offsetMs = parsed.getTimezoneOffset() * 60000;
    return new Date(parsed.getTime() - offsetMs).toISOString().slice(0, 16);
  };

  useEffect(() => {
    if (!isOpen || !albumName) return;
    let cancelled = false;

    async function loadAlbumSchedule() {
      let query = _supabase
        .from('albums_meta')
        .select('release_at')
        .ilike('album_name', albumName.trim());

      if (artistHandle?.trim()) {
        query = query.ilike('artist_handle', artistHandle.trim());
      }

      const { data } = await query.limit(1).maybeSingle();
      if (cancelled) return;

      const existingIso = data?.release_at || null;
      setInitialReleaseAtIso(existingIso);
      setReleaseAtLocal(toLocalDateTimeInput(existingIso));
    }

    loadAlbumSchedule();
    return () => {
      cancelled = true;
    };
  }, [isOpen, albumName, artistHandle]);

  useEffect(() => {
    if (!isOpen || typeof document === 'undefined') return;

    const previousBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      document.body.style.overflow = previousBodyOverflow;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSave = async () => {
    const nextReleaseAtIso = releaseAtLocal.trim()
      ? new Date(releaseAtLocal).toISOString()
      : null;

    if (releaseAtLocal.trim() && Number.isNaN(Date.parse(releaseAtLocal))) {
      alert('Please enter a valid release date and time.');
      return;
    }

    const scheduleChanged = nextReleaseAtIso !== initialReleaseAtIso;

    if (!coverFile && !scheduleChanged) {
      onClose();
      return;
    }

    setSaving(true);
    try {
      const { data: { session } } = await _supabase.auth.getSession();
      const payload: Record<string, any> = {
        user_id: session?.user?.id,
        artist_handle: artistHandle,
        album_name: albumName,
        release_at: nextReleaseAtIso,
      };

      if (coverFile) {
        const fileName = `album-master-${Date.now()}-${coverFile.name}`;
        const { data: uploadData, error: uploadError } = await _supabase.storage
          .from('v2-cover-art')
          .upload(fileName, coverFile);

        if (uploadError) throw uploadError;
        payload.artwork_file_path = uploadData.path;
      }

      const { error: dbError } = await _supabase
        .from('albums_meta')
        .upsert([payload], { onConflict: 'artist_handle,album_name' });

      if (dbError) throw dbError;

      setInitialReleaseAtIso(nextReleaseAtIso);
      alert(
        coverFile && scheduleChanged
          ? 'Project cover art and release schedule updated!'
          : coverFile
          ? 'Project master cover updated successfully!'
          : nextReleaseAtIso
          ? 'Album release schedule saved!'
          : 'Album schedule cleared — set to live now.'
      );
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
            <h3 className="font-extrabold text-lg text-white">Project Cover Art</h3>
            <p className="text-xs text-neutral-400 mt-0.5">Manage master artwork for "{albumName}".</p>
          </div>
          <button onClick={onClose} className="text-neutral-500 hover:text-white font-bold text-lg cursor-pointer">✕</button>
        </div>

        <div className="space-y-3">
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

        <div className="space-y-2 pt-2 border-t border-neutral-800">
          <div className="flex items-center justify-between gap-2">
            <label className="text-xs font-bold text-[#ff8c00] uppercase tracking-wider">
              Scheduled Release Date &amp; Time
            </label>
            {releaseAtLocal && (
              <button
                type="button"
                onClick={() => setReleaseAtLocal('')}
                className="text-[11px] font-bold text-neutral-400 hover:text-white cursor-pointer"
              >
                Clear Schedule
              </button>
            )}
          </div>
          <input
            type="datetime-local"
            value={releaseAtLocal}
            onChange={(e) => setReleaseAtLocal(e.target.value)}
            className="w-full bg-neutral-950 border border-neutral-800 focus:border-[#ff8c00] rounded-xl px-3 py-2 text-base sm:text-xs text-white outline-none"
          />
          <p className="text-[11px] text-neutral-400">
            Leave blank for immediate release. When set to a future time, the album can stay hidden on the public player until that time arrives.
          </p>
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
            disabled={saving || (!coverFile && (releaseAtLocal.trim() ? new Date(releaseAtLocal).toISOString() : null) === initialReleaseAtIso)}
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
