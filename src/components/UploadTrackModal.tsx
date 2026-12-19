'use client';

import { useState, useEffect } from 'react';
import { supabase as _supabase } from '@/utils/supabase';

const PRESET_GENRES = [
  'Hip-Hop',
  'Rap',
  'R&B',
  'Trap',
  'Drill',
  'Soul',
  'Pop',
  'Country',
  'Afrobeats',
  'Electronic / Dance',
  'Rock / Alternative',
  'Instrumental / Beat',
  'Other',
];

interface UploadTrackModalProps {
  isOpen: boolean;
  onClose: () => void;
  onTrackAdded: (newTrack: any) => void;
  userTier: string;
  currentTrackCount: number;
  artistHandle?: string;
  parentLabelId?: string;
  rosterArtists?: Array<any>;
  existingAlbums?: Array<string>;
}

function getDefaultScheduleInputValue() {
  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
  tomorrow.setMinutes(0, 0, 0);
  const offsetMs = tomorrow.getTimezoneOffset() * 60 * 1000;
  return new Date(tomorrow.getTime() - offsetMs).toISOString().slice(0, 16);
}

export default function UploadTrackModal({
  isOpen,
  onClose,
  onTrackAdded,
  userTier,
  currentTrackCount,
  artistHandle,
  parentLabelId,
  rosterArtists = [],
  existingAlbums = [],
}: UploadTrackModalProps) {
  const [title, setTitle] = useState('');
  const [genre, setGenre] = useState('Hip-Hop');
  const [price, setPrice] = useState('1.29');
  const [acknowledgedLowPrice, setAcknowledgedLowPrice] = useState(false);

  // Visibility & schedule release state (Artist & Label tiers)
  const [isPublic, setIsPublic] = useState(true);
  const [scheduleRelease, setScheduleRelease] = useState(false);
  const [releaseDateTime, setReleaseDateTime] = useState(getDefaultScheduleInputValue);

  // Album selection mode state
  const [albumMode, setAlbumMode] = useState<'none' | 'existing' | 'new'>('none');
  const [selectedExistingAlbum, setSelectedExistingAlbum] = useState('');
  const [customAlbumName, setCustomAlbumName] = useState('');
  const [albumPrice, setAlbumPrice] = useState('7.99');
  const [albumArtworkFile, setAlbumArtworkFile] = useState<File | null>(null);

  const [uploadMode, setUploadMode] = useState<'single' | 'batch'>('single');
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [batchItems, setBatchItems] = useState<Array<{ id: string; file: File; title: string }>>([]);
  const [uploadProgressText, setUploadProgressText] = useState<string | null>(null);
  const [artworkFile, setArtworkFile] = useState<File | null>(null);

  // Streaming platform URLs
  const [spotifyUrl, setSpotifyUrl] = useState('');
  const [appleMusicUrl, setAppleMusicUrl] = useState('');
  const [tidalUrl, setTidalUrl] = useState('');
  const [youtubeUrl, setYoutubeUrl] = useState('');
  const [pandoraUrl, setPandoraUrl] = useState('');

  const [selectedArtistHandle, setSelectedArtistHandle] = useState<string>(artistHandle || '');
  const [agreedToCopyrightWarranty, setAgreedToCopyrightWarranty] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const canScheduleRelease = userTier === 'artist' || userTier === 'label';

  const normalizedRosterOptions = Array.from(
    new Map(
      (rosterArtists || [])
        .map((artist) => {
          const handleValue = (artist?.artist_handle || artist?.handle || '').trim();
          if (!handleValue) return null;
          const displayArtistName =
            artist?.stage_name?.trim() ||
            artist?.name?.trim() ||
            handleValue;
          const isMain =
            Boolean(artistHandle) &&
            handleValue.toLowerCase() === artistHandle!.trim().toLowerCase();
          return [
            handleValue.toLowerCase(),
            {
              key: artist.id || handleValue,
              value: handleValue,
              label: `${displayArtistName} (@${handleValue})${isMain ? ' • Main' : ''}`,
            },
          ] as const;
        })
        .filter(Boolean) as Array<readonly [string, { key: string; value: string; label: string }]>
    ).values()
  );

  const formatTitleFromFilename = (fileName: string) => {
    const withoutExt = fileName.replace(/\.[^/.]+$/, '');
    const cleaned = withoutExt
      .replace(/^[\d\s._-]+/, '')
      .replace(/[_-]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    return cleaned || withoutExt;
  };

  const isMp3File = (file: File) =>
    file.name.toLowerCase().endsWith('.mp3') ||
    file.type === 'audio/mpeg' ||
    file.type === 'audio/mp3';

  const isJpegFile = (file: File) => {
    const lowerName = file.name.toLowerCase();
    return (
      lowerName.endsWith('.jpg') ||
      lowerName.endsWith('.jpeg') ||
      file.type === 'image/jpeg'
    );
  };

  const MAX_ARTWORK_BYTES = 5 * 1024 * 1024;

  const handleArtworkFileSelected = (file: File | null) => {
    if (!file) {
      setArtworkFile(null);
      return;
    }
    if (!isJpegFile(file)) {
      setArtworkFile(null);
      setErrorMsg('Please select a .jpg or .jpeg artwork image.');
      return;
    }
    if (file.size > MAX_ARTWORK_BYTES) {
      setArtworkFile(null);
      setErrorMsg('Artwork must be 5 MB or smaller (.jpg or .jpeg).');
      return;
    }
    setErrorMsg(null);
    setArtworkFile(file);
  };

  const handleAlbumArtworkFileSelected = (file: File | null) => {
    if (!file) {
      setAlbumArtworkFile(null);
      return;
    }
    if (!isJpegFile(file)) {
      setAlbumArtworkFile(null);
      setErrorMsg('Please select a .jpg or .jpeg album cover image.');
      return;
    }
    if (file.size > MAX_ARTWORK_BYTES) {
      setAlbumArtworkFile(null);
      setErrorMsg('Album cover must be 5 MB or smaller (.jpg or .jpeg).');
      return;
    }
    setErrorMsg(null);
    setAlbumArtworkFile(file);
  };

  const handleSingleFileSelected = (file: File | null) => {
    if (!file) {
      setAudioFile(null);
      return;
    }
    if (!isMp3File(file)) {
      setAudioFile(null);
      setErrorMsg('Please select an .mp3 audio file.');
      return;
    }
    setErrorMsg(null);
    setAudioFile(file);
  };

  const handleBatchFilesSelected = (filesList: FileList | null) => {
    if (!filesList || filesList.length === 0) {
      setBatchItems([]);
      return;
    }

    const validFiles = Array.from(filesList).filter(isMp3File);
    if (validFiles.length !== filesList.length) {
      setErrorMsg('Only .mp3 files are allowed. Non-MP3 files were skipped.');
    } else {
      setErrorMsg(null);
    }

    const nextItems = validFiles.map((file, idx) => ({
      id: `${Date.now()}-${idx}-${file.name}`,
      file,
      title: formatTitleFromFilename(file.name),
    }));
    setBatchItems(nextItems);
  };

  const handleBatchTitleChange = (id: string, nextTitle: string) => {
    setBatchItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, title: nextTitle } : item))
    );
  };

  const removeBatchItem = (id: string) => {
    setBatchItems((prev) => prev.filter((item) => item.id !== id));
  };

  const artistStorageKey = parentLabelId
    ? `mm_upload_artist_${parentLabelId}`
    : 'mm_upload_artist_default';

  useEffect(() => {
    if (isOpen) {
      let savedHandle = '';
      try {
        savedHandle = localStorage.getItem(artistStorageKey)?.trim() || '';
      } catch {
        savedHandle = '';
      }

      const matchedSavedOption = normalizedRosterOptions.find(
        (opt) => opt.value.toLowerCase() === savedHandle.toLowerCase()
      );

      const preferred =
        matchedSavedOption?.value ||
        artistHandle?.trim() ||
        normalizedRosterOptions[0]?.value ||
        '';

      setSelectedArtistHandle(preferred);
      if (preferred) {
        try {
          localStorage.setItem(artistStorageKey, preferred);
        } catch {
          // Ignore storage quota/private-mode errors
        }
      }

      setErrorMsg(null);
      setUploadProgressText(null);
      setAcknowledgedLowPrice(false);
      setIsPublic(true);
      if (userTier === 'free') {
        setUploadMode('single');
        setBatchItems([]);
        setScheduleRelease(false);
      }
    }
  }, [isOpen, artistHandle, parentLabelId, rosterArtists, userTier]);

  useEffect(() => {
    if (!isOpen || typeof document === 'undefined') return;

    const previousBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      document.body.style.overflow = previousBodyOverflow;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const finalAlbumName =
    albumMode === 'existing'
      ? selectedExistingAlbum
      : albumMode === 'new'
      ? customAlbumName.trim()
      : '';

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();

    if (userTier === 'free' && currentTrackCount >= 10) {
      alert('Free tier track limit reached (10 tracks max). Please upgrade to upload more.');
      return;
    }

    if (userTier === 'label' && !selectedArtistHandle) {
      setErrorMsg('Please assign the track to a roster artist before publishing.');
      return;
    }

    const isPaidBatch =
      (userTier === 'artist' || userTier === 'label') && uploadMode === 'batch';

    if (isPaidBatch) {
      if (batchItems.length === 0) {
        setErrorMsg('Please select one or more audio files for batch upload.');
        return;
      }
      if (batchItems.some((item) => !item.title.trim())) {
        setErrorMsg('Please make sure every track in your batch has a title.');
        return;
      }
    } else {
      if (!title.trim()) {
        setErrorMsg('Please enter a track title.');
        return;
      }
      if (!audioFile) {
        setErrorMsg('Please select an audio file to upload.');
        return;
      }
    }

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

    if (artworkFile && !isJpegFile(artworkFile)) {
      setArtworkFile(null);
      setErrorMsg('Artwork must be a .jpg or .jpeg file.');
      return;
    }
    if (artworkFile && artworkFile.size > MAX_ARTWORK_BYTES) {
      setArtworkFile(null);
      setErrorMsg('Artwork must be 5 MB or smaller (.jpg or .jpeg).');
      return;
    }

    if (albumMode === 'new' && albumArtworkFile) {
      if (!isJpegFile(albumArtworkFile)) {
        setAlbumArtworkFile(null);
        setErrorMsg('Album cover must be a .jpg or .jpeg file.');
        return;
      }
      if (albumArtworkFile.size > MAX_ARTWORK_BYTES) {
        setAlbumArtworkFile(null);
        setErrorMsg('Album cover must be 5 MB or smaller (.jpg or .jpeg).');
        return;
      }
    }

    if (!agreedToCopyrightWarranty) {
      setErrorMsg('You must warrant that you own or hold valid licenses for this audio and instrumental before publishing.');
      return;
    }

    setUploading(true);
    setErrorMsg(null);
    setUploadProgressText(null);

    try {
      const { data: { session } } = await _supabase.auth.getSession();
      const userId = session?.user?.id;

      let artworkPath = null;
      if (artworkFile) {
        const artworkFileName = `art-${Date.now()}-${artworkFile.name}`;
        const { data: artUpload, error: artError } = await _supabase.storage
          .from('v2-cover-art')
          .upload(artworkFileName, artworkFile);
        if (!artError && artUpload) {
          artworkPath = artUpload.path;
        }
      }

      const resolvedHandle =
        userTier === 'label'
          ? selectedArtistHandle.trim() || null
          : artistHandle?.trim() || normalizedRosterOptions[0]?.value || null;

      if ((userTier === 'artist' || userTier === 'label') && albumMode === 'new' && finalAlbumName) {
        let albumArtPath: string | null = null;

        if (albumArtworkFile) {
          const safeAlbumArtName = albumArtworkFile.name.replace(/[^a-zA-Z0-9._-]/g, '_');
          const albumArtFileName = `album-master-${Date.now()}-${safeAlbumArtName}`;
          const { data: albumArtUpload, error: albumArtError } = await _supabase.storage
            .from('v2-cover-art')
            .upload(albumArtFileName, albumArtworkFile);

          if (albumArtError) throw albumArtError;
          albumArtPath = albumArtUpload?.path || albumArtFileName;
        }

        const albumMetaFields: Record<string, any> = {
          artist_handle: resolvedHandle,
          album_name: finalAlbumName,
          album_price: parseFloat(albumPrice) || 7.99,
          user_id: userId,
        };

        if (albumArtPath) {
          albumMetaFields.artwork_file_path = albumArtPath;
        }

        if (isScheduledDrop && scheduledIso) {
          albumMetaFields.release_at = scheduledIso;
        }

        const existingMatchQuery = _supabase
          .from('albums_meta')
          .select('id')
          .ilike('album_name', finalAlbumName);

        const { data: matchedMetaRows, error: lookupError } = resolvedHandle
          ? await existingMatchQuery.ilike('artist_handle', resolvedHandle)
          : await existingMatchQuery;

        if (lookupError) throw lookupError;

        if (matchedMetaRows && matchedMetaRows.length > 0) {
          const { error: updateMetaError } = await _supabase
            .from('albums_meta')
            .update(albumMetaFields)
            .eq('id', matchedMetaRows[0].id);

          if (updateMetaError) throw updateMetaError;
        } else {
          const { error: insertMetaError } = await _supabase
            .from('albums_meta')
            .insert([
              {
                ...albumMetaFields,
                created_at: new Date().toISOString(),
              },
            ]);

          if (insertMetaError) throw insertMetaError;
        }
      }

      const itemsToPublish = isPaidBatch
        ? batchItems.map((item, idx) => ({
            file: item.file,
            trackTitle: item.title.trim(),
            batchIndex: idx,
          }))
        : [
            {
              file: audioFile!,
              trackTitle: title.trim(),
              batchIndex: 0,
            },
          ];

      const publishedTitles: string[] = [];

      for (let i = 0; i < itemsToPublish.length; i++) {
        const entry = itemsToPublish[i];
        setUploadProgressText(
          itemsToPublish.length > 1
            ? `${isScheduledDrop ? 'Scheduling' : 'Uploading'} ${i + 1} of ${itemsToPublish.length}: "${entry.trackTitle}"...`
            : `${isScheduledDrop ? 'Scheduling' : 'Uploading'} "${entry.trackTitle}" to audio vault...`
        );

        const audioFileName = `${Date.now()}-${i}-${entry.file.name}`;
        const { data: audioUpload, error: audioError } = await _supabase.storage
          .from('v2-audio-vault')
          .upload(audioFileName, entry.file);

        if (audioError) throw audioError;
        const audioPath = audioUpload?.path || audioFileName;

        const trackPayload: any = {
          title: entry.trackTitle,
          genre,
          price: parseFloat(price) || 0,
          audio_file_path: audioPath,
          artwork_file_path: artworkPath,
          artist_handle: resolvedHandle,
          user_id: userId,
          copyright_warranted: true,
          is_public: isPublic,
          is_scheduled: isScheduledDrop,
          release_at: scheduledIso,
          created_at: new Date().toISOString(),
        };

        if (userTier === 'artist' || userTier === 'label') {
          trackPayload.album_name = finalAlbumName || null;
          trackPayload.album_price = finalAlbumName ? (parseFloat(albumPrice) || 7.99) : null;

          if (albumMode === 'new' && finalAlbumName) {
            trackPayload.album_index = existingAlbums.length;
          }

          trackPayload.spotify_url = spotifyUrl || null;
          trackPayload.apple_music_url = appleMusicUrl || null;
          trackPayload.tidal_url = tidalUrl || null;
          trackPayload.youtube_url = youtubeUrl || null;
          trackPayload.pandora_url = pandoraUrl || null;
        }

        const { data: insertedTrack, error: insertError } = await _supabase
          .from('tracks_pro')
          .insert([trackPayload])
          .select('*')
          .single();

        if (insertError) throw insertError;
        if (!insertedTrack) throw new Error('No track data returned from database insert.');

        onTrackAdded(insertedTrack);
        publishedTitles.push(entry.trackTitle);
      }

      const formattedReleaseLabel = scheduledIso
        ? new Date(scheduledIso).toLocaleString([], {
            dateStyle: 'medium',
            timeStyle: 'short',
          })
        : '';

      if (publishedTitles.length > 1) {
        alert(
          isScheduledDrop
            ? `Scheduled ${publishedTitles.length} tracks for ${formattedReleaseLabel}!`
            : `Success! Published ${publishedTitles.length} tracks to your catalogue.`
        );
      } else {
        alert(
          isScheduledDrop
            ? `Scheduled "${publishedTitles[0]}" for ${formattedReleaseLabel}!`
            : `Success! "${publishedTitles[0]}" was published to your catalogue.`
        );
      }

      // Reset form
      setUploadMode('single');
      setTitle('');
      setBatchItems([]);
      setUploadProgressText(null);
      setGenre('Hip-Hop');
      setPrice('1.29');
      setAcknowledgedLowPrice(false);
      setIsPublic(true);
      setScheduleRelease(false);
      setReleaseDateTime(getDefaultScheduleInputValue());
      setAlbumMode('none');
      setSelectedExistingAlbum('');
      setCustomAlbumName('');
      setAlbumPrice('7.99');
      setAlbumArtworkFile(null);
      setAudioFile(null);
      setArtworkFile(null);
      setSpotifyUrl('');
      setAppleMusicUrl('');
      setTidalUrl('');
      setYoutubeUrl('');
      setPandoraUrl('');
      setAgreedToCopyrightWarranty(false);
      onClose();
    } catch (err: any) {
      console.error('Upload error:', err);
      setErrorMsg(err.message || 'Failed to upload track.');
    } finally {
      setUploading(false);
      setUploadProgressText(null);
    }
  };

  return (
    <div className="fixed inset-0 h-[100dvh] w-full bg-neutral-950/80 backdrop-blur-sm flex items-start sm:items-center justify-center z-50 p-3 sm:p-4 overflow-y-auto overscroll-y-contain touch-manipulation">
      <div className="bg-neutral-900 border border-neutral-800 rounded-3xl w-full max-w-lg p-4 sm:p-6 my-auto space-y-5 sm:space-y-6 text-left shadow-2xl max-h-[88dvh] overflow-y-auto overscroll-y-contain touch-manipulation">
        <div className="flex justify-between items-center border-b border-neutral-800 pb-4">
          <div>
            <h3 className="font-extrabold text-xl text-white">Upload New Track</h3>
            <p className="text-xs text-neutral-400 mt-0.5">
              {userTier === 'free' && 'Free Tier: Core track upload and pricing.'}
              {userTier === 'artist' && 'Artist Tier: Core upload + scheduled drops, streaming links & project metadata.'}
              {userTier === 'label' && 'Label Executive: Full suite + scheduled drops & roster artist assignment.'}
            </p>
          </div>
          <button onClick={onClose} className="text-neutral-500 hover:text-white font-bold text-lg cursor-pointer">✕</button>
        </div>

        {(userTier === 'artist' || userTier === 'label') && (
          <div className="flex items-center gap-2 bg-neutral-950 p-1 rounded-xl border border-neutral-800">
            <button
              type="button"
              onClick={() => {
                setUploadMode('single');
                if (albumMode === 'new') {
                  setAlbumMode('none');
                }
                setErrorMsg(null);
              }}
              className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                uploadMode === 'single'
                  ? 'bg-[#ff8c00] text-neutral-950'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              Single Track
            </button>

            <button
              type="button"
              onClick={() => {
                setUploadMode('batch');
                if (albumMode === 'none') {
                  setAlbumMode('new');
                }
                setErrorMsg(null);
              }}
              className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                uploadMode === 'batch'
                  ? 'bg-[#ff8c00] text-neutral-950'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              <span>Multi-Track Batch</span>
              <span className="text-[10px] uppercase px-1.5 py-0.2 rounded bg-black/20">Album</span>
            </button>
          </div>
        )}

        {uploadProgressText && (
          <div className="p-3 bg-[#ff8c00]/10 border border-[#ff8c00]/40 rounded-xl text-[#ff8c00] text-xs font-bold">
            {uploadProgressText}
          </div>
        )}

        {errorMsg && (
          <div className="p-3 bg-red-500/10 border border-red-500/30 rounded-xl text-red-400 text-xs">
            {errorMsg}
          </div>
        )}

        <form onSubmit={handleUpload} className="space-y-4">
          {userTier === 'label' && (
            <div className="space-y-1.5 p-3 bg-neutral-950 border border-[#ff8c00]/30 rounded-xl">
              <label className="text-xs font-bold text-[#ff8c00] uppercase tracking-wider block">Assign Track To Roster Artist *</label>
              <select
                required
                value={selectedArtistHandle}
                onChange={(e) => {
                  const nextHandle = e.target.value;
                  setSelectedArtistHandle(nextHandle);
                  try {
                    if (nextHandle) {
                      localStorage.setItem(artistStorageKey, nextHandle);
                    } else {
                      localStorage.removeItem(artistStorageKey);
                    }
                  } catch {
                    // Ignore storage quota/private-mode errors
                  }
                }}
                className="w-full bg-neutral-900 border border-neutral-800 rounded-xl px-4 py-2.5 text-base sm:text-sm text-white focus:outline-none focus:border-[#ff8c00]"
              >
                <option value="">-- Select Roster Artist --</option>
                {normalizedRosterOptions.map((opt) => (
                  <option key={opt.key} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {(userTier === 'artist' || userTier === 'label') && uploadMode === 'batch' ? (
              <div className="space-y-1.5 flex flex-col justify-center bg-neutral-950 border border-neutral-800 rounded-xl px-3.5 py-2">
                <span className="text-xs font-bold text-[#ff8c00]">Batch Queue ({batchItems.length} tracks)</span>
                <span className="text-[11px] text-neutral-400">
                  Titles auto-fill from filenames below and stay editable.
                </span>
              </div>
            ) : (
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-neutral-300">Track Title *</label>
                <input
                  type="text"
                  required={uploadMode === 'single' || userTier === 'free'}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Midnight Vibes"
                  className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-4 py-2.5 text-base sm:text-sm text-white focus:outline-none focus:border-[#ff8c00]"
                />
              </div>
            )}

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
                min="0"
                required
                value={price}
                onChange={(e) => {
                  const nextPriceValue = e.target.value;
                  setPrice(nextPriceValue);
                  setAcknowledgedLowPrice(false);
                  if (parseFloat(nextPriceValue) === 0) {
                    setAgreedToCopyrightWarranty(false);
                  }
                }}
                className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-4 py-2.5 text-base sm:text-sm text-white focus:outline-none focus:border-[#ff8c00]"
              />
            </div>

            {userTier === 'artist' || userTier === 'label' ? (
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-neutral-300">Project / Album Assignment</label>
                <select
                  value={albumMode}
                  onChange={(e) => setAlbumMode(e.target.value as any)}
                  className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2.5 text-base sm:text-sm text-white focus:outline-none focus:border-[#ff8c00] cursor-pointer"
                >
                  <option value="none">-- Standalone Single (No Album) --</option>
                  {existingAlbums.length > 0 && <option value="existing">Add to Existing Album</option>}
                  <option value="new">+ Create New Album</option>
                </select>
              </div>
            ) : (
              <div className="space-y-1.5 opacity-40">
                <label className="text-xs font-semibold text-neutral-500">Album Assignment (Artist+)</label>
                <input
                  type="text"
                  disabled
                  placeholder="Upgrade to unlock"
                  className="w-full bg-neutral-950 border border-neutral-900 rounded-xl px-4 py-2.5 text-sm text-neutral-600 cursor-not-allowed"
                />
              </div>
            )}
          </div>

          {/* Soft Floor Warning Below $1.29 */}
          {(() => {
            const parsedPrice = parseFloat(price);
            if (!Number.isFinite(parsedPrice) || parsedPrice <= 0 || parsedPrice >= 1.29) {
              return null;
            }

            const platformRate =
              userTier === 'label' ? 0.05 : userTier === 'artist' ? 0.10 : 0.15;
            const platformCut = parsedPrice * platformRate;
            const stripeEst = parsedPrice * 0.029 + 0.30;
            const estNet = Math.max(0, parsedPrice - platformCut - stripeEst);

            return (
              <div className="p-3.5 bg-amber-500/10 border border-amber-500/40 rounded-xl space-y-2.5">
                <div>
                  <p className="text-xs font-extrabold text-amber-300">
                    Heads up: Singles under $1.29 get squeezed by fixed fees
                  </p>
                  <p className="text-[11px] text-neutral-300 leading-relaxed mt-1">
                    At <span className="font-bold text-white">${parsedPrice.toFixed(2)}</span>, est. Stripe processing (~2.9% + $0.30 = <span className="text-neutral-200 font-semibold">${stripeEst.toFixed(2)}</span>) +{' '}
                    <span className="text-neutral-200 font-semibold">{Math.round(platformRate * 100)}%</span> platform fee (<span className="text-neutral-200 font-semibold">${platformCut.toFixed(2)}</span>) leaves an estimated{' '}
                    <span className="text-emerald-400 font-extrabold">${estNet.toFixed(2)} net</span> per sale. Your single includes a permanent download locker, stream links &amp; ringtones—pricing at $1.29+ protects your margin.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      setPrice('1.29');
                      setAcknowledgedLowPrice(false);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#ff8c00] hover:bg-[#e07b00] text-neutral-950 text-[11px] font-extrabold cursor-pointer transition-colors"
                  >
                    Bump to $1.29
                  </button>
                  <button
                    type="button"
                    onClick={() => setAcknowledgedLowPrice(true)}
                    className={`px-3 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer transition-colors border ${
                      acknowledgedLowPrice
                        ? 'bg-neutral-800 border-emerald-500/50 text-emerald-300'
                        : 'bg-neutral-950 border-neutral-700 text-neutral-300 hover:text-white'
                    }`}
                  >
                    {acknowledgedLowPrice ? '✓ Low Price Confirmed' : `Keep $${parsedPrice.toFixed(2)} Anyway`}
                  </button>
                </div>
              </div>
            );
          })()}

          {/* Visibility Toggle (Public / Private) */}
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

          {/* Schedule Release Toggle & Date/Time Picker */}
          {canScheduleRelease && isPublic ? (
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
                <div className="space-y-1.5 pt-2 border-t border-neutral-800 min-w-0 animate-fadeIn">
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
                  {uploadMode === 'batch' && (
                    <p className="text-[11px] text-neutral-400">
                      Applies this release date and time to all tracks in the batch.
                    </p>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="p-3 bg-neutral-950/60 border border-neutral-800/80 rounded-xl flex items-center justify-between gap-2 opacity-70">
              <div>
                <span className="text-xs font-bold text-neutral-400 block">Schedule Release (Artist+)</span>
                <span className="text-[11px] text-neutral-500">
                  Free tier tracks publish immediately; upgrade to Artist or Label to schedule drops.
                </span>
              </div>
            </div>
          )}

          {/* Conditional Album Sub-inputs */}
          {albumMode === 'existing' && (
            <div className="space-y-1.5 p-3 bg-neutral-950 border border-neutral-800 rounded-xl animate-fadeIn">
              <label className="text-xs font-bold text-[#ff8c00]">Select Existing Album</label>
              <select
                required
                value={selectedExistingAlbum}
                onChange={(e) => setSelectedExistingAlbum(e.target.value)}
                className="w-full bg-neutral-900 border border-neutral-800 rounded-xl px-4 py-2 text-base sm:text-sm text-white focus:outline-none focus:border-[#ff8c00]"
              >
                <option value="">-- Choose Album --</option>
                {existingAlbums.map((alb) => (
                  <option key={alb} value={alb}>{alb}</option>
                ))}
              </select>
            </div>
          )}

          {albumMode === 'new' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 bg-neutral-950 border border-[#ff8c00]/40 rounded-xl animate-fadeIn">
              <div className="space-y-1">
                <label className="text-xs font-bold text-[#ff8c00]">New Album Name *</label>
                <input
                  type="text"
                  required
                  value={customAlbumName}
                  onChange={(e) => setCustomAlbumName(e.target.value)}
                  placeholder="e.g. Deluxe EP"
                  className="w-full bg-neutral-900 border border-neutral-800 rounded-xl px-4 py-2 text-base sm:text-sm text-white focus:outline-none focus:border-[#ff8c00]"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-[#ff8c00]">Bundle Price ($)</label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={albumPrice}
                  onChange={(e) => setAlbumPrice(e.target.value)}
                  placeholder="7.99"
                  className="w-full bg-neutral-900 border border-neutral-800 rounded-xl px-4 py-2 text-base sm:text-sm text-white focus:outline-none focus:border-[#ff8c00]"
                />
              </div>
              <div className="sm:col-span-2 space-y-1.5 pt-1 border-t border-neutral-800/80">
                <label className="text-xs font-bold text-[#ff8c00] block">
                  Album Cover Artwork (.jpg/.jpeg, max 5MB)
                </label>
                <input
                  type="file"
                  accept=".jpg,.jpeg,image/jpeg"
                  onChange={(e) => {
                    handleAlbumArtworkFileSelected(e.target.files?.[0] || null);
                    e.target.value = '';
                  }}
                  className="w-full text-xs text-neutral-400 file:mr-2 file:py-2 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-[#ff8c00] file:text-neutral-950 hover:file:bg-[#e07b00] cursor-pointer"
                />
                {albumArtworkFile ? (
                  <div className="flex items-center justify-between gap-2 bg-neutral-900 border border-neutral-800 rounded-lg px-2.5 py-1.5 text-[11px]">
                    <span className="text-emerald-400 font-semibold truncate">
                      ✓ {albumArtworkFile.name} ({(albumArtworkFile.size / (1024 * 1024)).toFixed(1)} MB)
                    </span>
                    <button
                      type="button"
                      onClick={() => setAlbumArtworkFile(null)}
                      className="text-neutral-400 hover:text-red-400 font-bold text-xs cursor-pointer flex-shrink-0"
                      title="Remove album cover"
                    >
                      ✕
                    </button>
                  </div>
                ) : (
                  <p className="text-[10px] text-neutral-400">
                    Sets the dedicated cover art for this album project so it doesn&apos;t borrow single artwork.
                  </p>
                )}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {(userTier === 'artist' || userTier === 'label') && uploadMode === 'batch' ? (
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-neutral-300">Audio Master Files (.mp3) *</label>
                <input
                  type="file"
                  multiple
                  required={batchItems.length === 0}
                  onChange={(e) => handleBatchFilesSelected(e.target.files)}
                  className="w-full text-xs text-neutral-400 file:mr-2 file:py-2 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-[#ff8c00] file:text-neutral-950 hover:file:bg-[#e07b00] cursor-pointer"
                />
              </div>
            ) : (
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-neutral-300">Audio Master File (.mp3) *</label>
                <input
                  type="file"
                  accept=".mp3,audio/mpeg,audio/mp3"
                  required={(uploadMode === 'single' || userTier === 'free') && !audioFile}
                  onChange={(e) => {
                    handleSingleFileSelected(e.target.files?.[0] || null);
                    e.target.value = '';
                  }}
                  className="w-full text-xs text-neutral-400 file:mr-2 file:py-2 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-[#ff8c00] file:text-neutral-950 hover:file:bg-[#e07b00] cursor-pointer"
                />
                {audioFile && (
                  <div className="flex items-center justify-between gap-2 bg-neutral-950 border border-neutral-800 rounded-lg px-2.5 py-1.5 text-[11px]">
                    <span className="text-emerald-400 font-semibold truncate">
                      ✓ {audioFile.name} ({(audioFile.size / (1024 * 1024)).toFixed(1)} MB)
                    </span>
                    <button
                      type="button"
                      onClick={() => setAudioFile(null)}
                      className="text-neutral-400 hover:text-red-400 font-bold text-xs cursor-pointer flex-shrink-0"
                      title="Remove selected audio file"
                    >
                      ✕
                    </button>
                  </div>
                )}
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-neutral-300">
                {(userTier === 'artist' || userTier === 'label') && uploadMode === 'batch'
                  ? 'Shared Track Artwork (.jpg/.jpeg, max 5MB)'
                  : 'Track Artwork (.jpg/.jpeg, max 5MB)'}
              </label>
              <input
                type="file"
                accept=".jpg,.jpeg,image/jpeg"
                onChange={(e) => {
                  handleArtworkFileSelected(e.target.files?.[0] || null);
                  e.target.value = '';
                }}
                className="w-full text-xs text-neutral-400 file:mr-2 file:py-2 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-neutral-800 file:text-neutral-200 hover:file:bg-neutral-700 cursor-pointer"
              />
              {artworkFile && (
                <div className="flex items-center justify-between gap-2 bg-neutral-950 border border-neutral-800 rounded-lg px-2.5 py-1.5 text-[11px]">
                  <span className="text-emerald-400 font-semibold truncate">
                    ✓ {artworkFile.name} ({(artworkFile.size / (1024 * 1024)).toFixed(1)} MB)
                  </span>
                  <button
                    type="button"
                    onClick={() => setArtworkFile(null)}
                    className="text-neutral-400 hover:text-red-400 font-bold text-xs cursor-pointer flex-shrink-0"
                    title="Remove selected artwork"
                  >
                    ✕
                  </button>
                </div>
              )}
            </div>
          </div>

          {(userTier === 'artist' || userTier === 'label') && uploadMode === 'batch' && batchItems.length > 0 && (
            <div className="space-y-2 p-3 bg-neutral-950 border border-neutral-800 rounded-xl max-h-48 overflow-y-auto">
              <div className="flex justify-between items-center">
                <span className="text-[11px] font-bold text-[#ff8c00] uppercase tracking-wider">
                  Tracks to Publish ({batchItems.length})
                </span>
                <span className="text-[10px] text-neutral-500">Edit titles as needed</span>
              </div>
              {batchItems.map((item, idx) => (
                <div key={item.id} className="flex items-center gap-2 bg-neutral-900 border border-neutral-800 rounded-lg px-2.5 py-2">
                  <span className="text-[11px] font-bold text-neutral-500 w-5">{idx + 1}.</span>
                  <input
                    type="text"
                    value={item.title}
                    onChange={(e) => handleBatchTitleChange(item.id, e.target.value)}
                    placeholder="Track title"
                    className="flex-1 min-w-0 bg-neutral-950 border border-neutral-800 focus:border-[#ff8c00] rounded-lg px-2.5 py-1.5 text-base sm:text-xs text-white outline-none"
                  />
                  <span className="text-[10px] font-semibold text-neutral-400 flex-shrink-0">
                    {(item.file.size / (1024 * 1024)).toFixed(1)} MB
                  </span>
                  <button
                    type="button"
                    onClick={() => removeBatchItem(item.id)}
                    className="text-red-400 hover:text-red-300 text-xs font-bold px-2 py-1 cursor-pointer flex-shrink-0"
                    title="Remove from batch"
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>
          )}

          {(userTier === 'artist' || userTier === 'label') && (
            <div className="border-t border-neutral-800 pt-4 space-y-3">
              <div className="space-y-1">
                <span className="text-xs font-bold text-[#ff8c00] uppercase tracking-wider block">Streaming Platform Links</span>
                {uploadMode === 'batch' && (
                  <p className="text-[11px] text-neutral-400">
                    Any links entered here apply to all tracks in this batch—leave blank to add individual song links via <span className="text-white font-semibold">Edit</span> afterward.
                  </p>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="url"
                  value={spotifyUrl}
                  onChange={(e) => setSpotifyUrl(e.target.value)}
                  placeholder="Spotify URL"
                  className="bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 text-base sm:text-xs text-white focus:outline-none focus:border-[#ff8c00]"
                />
                <input
                  type="url"
                  value={appleMusicUrl}
                  onChange={(e) => setAppleMusicUrl(e.target.value)}
                  placeholder="Apple Music URL"
                  className="bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 text-base sm:text-xs text-white focus:outline-none focus:border-[#ff8c00]"
                />
                <input
                  type="url"
                  value={tidalUrl}
                  onChange={(e) => setTidalUrl(e.target.value)}
                  placeholder="Tidal URL"
                  className="bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 text-base sm:text-xs text-white focus:outline-none focus:border-[#ff8c00]"
                />
                <input
                  type="url"
                  value={youtubeUrl}
                  onChange={(e) => setYoutubeUrl(e.target.value)}
                  placeholder="YouTube URL"
                  className="bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 text-base sm:text-xs text-white focus:outline-none focus:border-[#ff8c00]"
                />
                <input
                  type="url"
                  value={pandoraUrl}
                  onChange={(e) => setPandoraUrl(e.target.value)}
                  placeholder="Pandora URL"
                  className="bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 text-base sm:text-xs text-white focus:outline-none focus:border-[#ff8c00]"
                />
              </div>
            </div>
          )}

          {parseFloat(price) !== 0 && (
            <div className="border-t border-neutral-800 pt-4 flex items-start gap-3 text-left">
              <input
                type="checkbox"
                id="uploadWarranty"
                required={parseFloat(price) !== 0}
                checked={agreedToCopyrightWarranty}
                onChange={(e) => setAgreedToCopyrightWarranty(e.target.checked)}
                className="mt-1 w-4 h-4 rounded border-neutral-800 bg-neutral-950 text-[#ff8c00] focus:ring-[#ff8c00] cursor-pointer accent-[#ff8c00] flex-shrink-0"
              />
              <label htmlFor="uploadWarranty" className="text-[11px] text-neutral-400 leading-relaxed cursor-pointer">
                I warrant that I own 100% of the rights or hold explicit, valid licenses for this master audio and instrumental. I agree to indemnify and hold harmless <span className="text-white font-medium">2G Entertainment</span> and <span className="text-white font-medium">Music Market</span> from any copyright infringement claims, damages, or liabilities arising from this upload.
              </label>
            </div>
          )}

          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 bg-neutral-800 hover:bg-neutral-700 text-white font-bold py-2.5 rounded-xl text-xs cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={uploading}
              className="flex-1 bg-[#ff8c00] hover:bg-[#e07b00] text-neutral-950 font-extrabold py-2.5 rounded-xl text-xs cursor-pointer disabled:opacity-50"
            >
              {uploading
                ? isPublic && scheduleRelease && canScheduleRelease
                  ? 'Scheduling...'
                  : 'Uploading...'
                : isPublic && scheduleRelease && canScheduleRelease
                ? (userTier === 'artist' || userTier === 'label') && uploadMode === 'batch'
                  ? `Schedule ${batchItems.length > 0 ? `${batchItems.length} Tracks` : 'Batch'}`
                  : 'Schedule Release'
                : (userTier === 'artist' || userTier === 'label') && uploadMode === 'batch'
                ? `Publish ${batchItems.length > 0 ? `${batchItems.length} Tracks` : 'Batch'}`
                : isPublic
                ? 'Publish Track'
                : 'Save Private Track'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
