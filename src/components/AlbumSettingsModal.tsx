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
  const [saving, setSaving] = useState(false);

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
    if (!coverFile) {
      onClose();
      return;
    }

    setSaving(true);
    try {
      const cleanAlbumName = albumName.trim();
      const cleanHandle = artistHandle?.trim() || null;
      const { data: { session } } = await _supabase.auth.getSession();

      const safeName = coverFile.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const fileName = `album-master-${Date.now()}-${safeName}`;
      const { data: uploadData, error: uploadError } = await _supabase.storage
        .from('v2-cover-art')
        .upload(fileName, coverFile);

      if (uploadError) throw uploadError;

      const payload: Record<string, any> = {
        user_id: session?.user?.id,
        artist_handle: cleanHandle,
        album_name: cleanAlbumName,
        artwork_file_path: uploadData?.path || fileName,
      };

      const { error: dbError } = await _supabase
        .from('albums_meta')
        .upsert([payload], { onConflict: 'artist_handle,album_name' });

      if (dbError) throw dbError;

      alert('Project master cover updated successfully!');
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
            <p className="text-xs text-neutral-400 mt-0.5">Manage master artwork for &ldquo;{albumName}&rdquo;.</p>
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
            disabled={saving || !coverFile}
            onClick={handleSave}
            className="flex-1 bg-[#ff8c00] hover:bg-[#e07b00] text-neutral-950 font-extrabold py-2.5 rounded-xl text-xs cursor-pointer disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Save Cover Art'}
          </button>
        </div>
      </div>
    </div>
  );
}
