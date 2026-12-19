'use client';

import React, { useEffect, useRef, useState } from 'react';
import SupportModal from '@/components/SupportModal';

const SUPABASE_URL =
  process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://chhwujiajdhaihupvuix.supabase.co';

function getTrackArtworkUrl(track: any): string | null {
  if (track?.artwork_url) return track.artwork_url;
  if (track?.artwork_file_path) {
    return `${SUPABASE_URL}/storage/v1/object/public/v2-cover-art/${track.artwork_file_path}`;
  }
  return null;
}

function getTrackAudioUrl(track: any): string | null {
  if (!track?.audio_file_path) return null;
  return `${SUPABASE_URL}/storage/v1/object/public/v2-audio-vault/${track.audio_file_path}`;
}

function formatSeconds(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const mins = Math.floor(safe / 60);
  const rem = safe % 60;
  return `${mins}:${rem.toString().padStart(2, '0')}`;
}

function sanitizeFileName(name?: string): string {
  const base = String(name || 'ringtone-clip')
    .trim()
    .replace(/[^a-zA-Z0-9-_]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return base || 'ringtone-clip';
}

function writeAsciiString(view: DataView, offset: number, str: string) {
  for (let i = 0; i < str.length; i++) {
    view.setUint8(offset + i, str.charCodeAt(i));
  }
}

function audioBufferToWavBlob(buffer: AudioBuffer): Blob {
  const numChannels = Math.min(2, buffer.numberOfChannels || 1);
  const sampleRate = buffer.sampleRate;
  const numSamples = buffer.length;
  const bytesPerSample = 2; // 16-bit PCM
  const blockAlign = numChannels * bytesPerSample;
  const byteRate = sampleRate * blockAlign;
  const dataSize = numSamples * blockAlign;
  const arrayBuffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(arrayBuffer);

  // RIFF chunk descriptor
  writeAsciiString(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeAsciiString(view, 8, 'WAVE');

  // fmt sub-chunk
  writeAsciiString(view, 12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // Audio format: 1 = PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true); // Bits per sample

  // data sub-chunk
  writeAsciiString(view, 36, 'data');
  view.setUint32(40, dataSize, true);

  const channels: Float32Array[] = [];
  for (let ch = 0; ch < numChannels; ch++) {
    channels.push(buffer.getChannelData(ch));
  }

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const rawSample = channels[ch][i] ?? 0;
      const clamped = Math.max(-1, Math.min(1, rawSample));
      const intSample = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
      view.setInt16(offset, intSample, true);
      offset += 2;
    }
  }

  return new Blob([arrayBuffer], { type: 'audio/wav' });
}

type PlatformKey = 'spotify' | 'apple' | 'youtube' | 'tidal' | 'pandora';

interface StreamingPlatformOption {
  key: PlatformKey;
  name: string;
  url: string;
  accentClass: string;
}

function PlatformBrandIcon({ platform }: { platform: PlatformKey }) {
  switch (platform) {
    case 'spotify':
      return (
        <svg className="w-4 h-4 text-[#1DB954] flex-shrink-0" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.66 0 12 0zm5.521 17.34c-.24.359-.66.48-1.021.24-2.82-1.74-6.36-2.101-10.561-1.141-.418.122-.779-.179-.899-.539-.12-.421.18-.78.54-.9 4.56-1.021 8.52-.6 11.64 1.32.42.18.479.659.301 1.02zm1.44-3.3c-.301.42-.841.6-1.262.3-3.239-1.98-8.159-2.58-11.939-1.38-.479.12-1.02-.12-1.14-.6-.12-.48.12-1.021.6-1.141C9.6 9.9 15 10.561 18.72 12.84c.361.181.54.78.241 1.2zm.12-3.36C15.24 8.4 8.82 8.16 5.16 9.301c-.6.179-1.2-.181-1.38-.721-.18-.601.18-1.2.72-1.381 4.26-1.26 11.28-1.02 15.721 1.621.539.3.719 1.02.419 1.56-.299.421-1.02.599-1.559.3z" />
        </svg>
      );
    case 'apple':
      return (
        <svg className="w-4 h-4 text-[#FA243C] flex-shrink-0" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M15.96 6.32c.67-.81 1.12-1.94 1-3.07-.96.04-2.13.64-2.82 1.45-.61.7-.115 1.85-1.01 2.96 1.08.08 2.16-.53 2.83-1.34" />
        </svg>
      );
    case 'youtube':
      return (
        <svg className="w-4 h-4 text-[#FF0000] flex-shrink-0" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
        </svg>
      );
    case 'tidal':
      return (
        <svg className="w-4 h-4 text-white flex-shrink-0" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M12.012 3.992L8.008 7.996 4.004 3.992 0 7.996 4.004 12l4.004-4.004L12.012 12l-4.004 4.004 4.004 4.004 4.004-4.004L12.012 12l4.004-4.004-4.004-4.004zm4.004 4.004l4.004-4.004L24.024 7.996 20.02 12l-4.004-4.004z" />
        </svg>
      );
    case 'pandora':
      return (
        <svg className="w-4 h-4 text-[#3668FF] flex-shrink-0" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M13.38 2H5v20h4.72v-6.12h3.48c4.66 0 7.8-2.66 7.8-6.96C21 4.62 17.94 2 13.38 2zm-.34 10.12H9.72V5.74h3.32c2.18 0 3.44 1.16 3.44 3.18 0 2.04-1.26 3.2-3.44 3.2z" />
        </svg>
      );
  }
}

function getStreamingPlatforms(track: any): StreamingPlatformOption[] {
  const candidates: Array<{
    key: PlatformKey;
    name: string;
    url?: string | null;
    accentClass: string;
  }> = [
    {
      key: 'spotify',
      name: 'Spotify',
      url: track?.spotify_url,
      accentClass: 'border-[#1DB954]/30 hover:border-[#1DB954]',
    },
    {
      key: 'apple',
      name: 'Apple Music',
      url: track?.apple_music_url,
      accentClass: 'border-[#FA243C]/30 hover:border-[#FA243C]',
    },
    {
      key: 'youtube',
      name: 'YouTube',
      url: track?.youtube_url,
      accentClass: 'border-[#FF0000]/30 hover:border-[#FF0000]',
    },
    {
      key: 'tidal',
      name: 'TIDAL',
      url: track?.tidal_url,
      accentClass: 'border-white/25 hover:border-white',
    },
    {
      key: 'pandora',
      name: 'Pandora',
      url: track?.pandora_url,
      accentClass: 'border-[#3668FF]/30 hover:border-[#3668FF]',
    },
  ];

  return candidates
    .filter((item) => typeof item.url === 'string' && item.url.trim().length > 0)
    .map((item) => ({
      key: item.key,
      name: item.name,
      url: item.url!.trim(),
      accentClass: item.accentClass,
    }));
}

export default function VaultPage() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [tracks, setTracks] = useState<Array<any> | null>(null);
  const [albums, setAlbums] = useState<Array<any>>([]);
  const [viewMode, setViewMode] = useState<'singles' | 'albums'>('singles');
  const [expandedAlbumKeys, setExpandedAlbumKeys] = useState<Set<string>>(new Set());
  const [isSupportModalOpen, setIsSupportModalOpen] = useState(false);
  const [streamModalTrack, setStreamModalTrack] = useState<any | null>(null);
  const [checkoutLoadingKey, setCheckoutLoadingKey] = useState<string | null>(null);
  const [downloadingTrackKey, setDownloadingTrackKey] = useState<string | null>(null);

  // Vault full-track & snippet playback state
  const [playingTrackId, setPlayingTrackId] = useState<string | null>(null);
  const [playingMode, setPlayingMode] = useState<'full' | 'snippet' | null>(null);
  const vaultAudioRef = useRef<HTMLAudioElement | null>(null);
  const snippetTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Ringtone Clipper state
  const [ringtoneModalTrack, setRingtoneModalTrack] = useState<any | null>(null);
  const [clipStartSec, setClipStartSec] = useState<number>(0);
  const [clipDurationSec, setClipDurationSec] = useState<number>(20);
  const [trackDurationSec, setTrackDurationSec] = useState<number>(180);
  const [decodingStatus, setDecodingStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [clipperError, setClipperError] = useState<string>('');
  const [isPreviewPlaying, setIsPreviewPlaying] = useState<boolean>(false);
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [exportStatusMsg, setExportStatusMsg] = useState<string>('');

  const audioCtxRef = useRef<AudioContext | null>(null);
  const decodedBufferRef = useRef<AudioBuffer | null>(null);
  const sourceNodeRef = useRef<AudioBufferSourceNode | null>(null);

  const stopPreviewPlayback = () => {
    if (sourceNodeRef.current) {
      try {
        sourceNodeRef.current.stop();
      } catch {
        // Ignore already stopped source node
      }
      sourceNodeRef.current.disconnect();
      sourceNodeRef.current = null;
    }
    setIsPreviewPlaying(false);
  };

  const resetClipperSession = () => {
    stopPreviewPlayback();
    decodedBufferRef.current = null;
    setClipStartSec(0);
    setClipDurationSec(20);
    setTrackDurationSec(180);
    setDecodingStatus('idle');
    setClipperError('');
    setExportStatusMsg('');
  };

  const closeRingtoneModal = () => {
    resetClipperSession();
    setRingtoneModalTrack(null);
  };

  const loadAndDecodeTrack = async (track: any) => {
    const audioUrl = getTrackAudioUrl(track);
    if (!audioUrl) {
      setDecodingStatus('error');
      setClipperError('No audio file path found for this track.');
      return;
    }

    setDecodingStatus('loading');
    setClipperError('');
    setExportStatusMsg('');
    decodedBufferRef.current = null;

    try {
      const response = await fetch(audioUrl, { mode: 'cors' });
      if (!response.ok) {
        throw new Error(`Could not fetch track audio (HTTP ${response.status}).`);
      }

      const arrayBuffer = await response.arrayBuffer();
      const AudioContextCtor =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;

      if (!audioCtxRef.current) {
        audioCtxRef.current = new AudioContextCtor();
      }
      if (audioCtxRef.current.state === 'suspended') {
        await audioCtxRef.current.resume();
      }

      const decoded = await audioCtxRef.current.decodeAudioData(arrayBuffer.slice(0));
      decodedBufferRef.current = decoded;
      const totalSec = Math.max(1, Math.floor(decoded.duration));
      setTrackDurationSec(totalSec);
      setClipStartSec((prev) => Math.min(prev, Math.max(0, totalSec - clipDurationSec)));
      setDecodingStatus('ready');
    } catch (err: any) {
      console.error('Ringtone decode error:', err);
      setDecodingStatus('error');
      setClipperError(
        err?.message ||
          'Unable to load or decode audio in the browser. Check that CORS is enabled on the v2-audio-vault bucket.'
      );
    }
  };

  const openRingtoneModal = (track: any) => {
    resetClipperSession();
    setRingtoneModalTrack(track);
    void loadAndDecodeTrack(track);
  };

  const stopVaultAudioPlayback = () => {
    if (snippetTimeoutRef.current) {
      clearTimeout(snippetTimeoutRef.current);
      snippetTimeoutRef.current = null;
    }
    if (vaultAudioRef.current) {
      vaultAudioRef.current.pause();
      vaultAudioRef.current.currentTime = 0;
    }
    setPlayingTrackId(null);
    setPlayingMode(null);
  };

  const handleToggleVaultPlayback = async (track: any, mode: 'full' | 'snippet') => {
    const trackKey = String(track?.id || track?.title || '');
    if (!trackKey) return;

    if (playingTrackId === trackKey && playingMode === mode) {
      stopVaultAudioPlayback();
      return;
    }

    const audioUrl = getTrackAudioUrl(track);
    if (!audioUrl) {
      setError('No audio file available for playback on this record.');
      return;
    }

    stopVaultAudioPlayback();
    setError('');

    if (!vaultAudioRef.current) {
      vaultAudioRef.current = new Audio();
      vaultAudioRef.current.preload = 'auto';
      vaultAudioRef.current.onended = () => {
        stopVaultAudioPlayback();
      };
    }

    const audioEl = vaultAudioRef.current;
    audioEl.src = audioUrl;

    try {
      await audioEl.play();
      setPlayingTrackId(trackKey);
      setPlayingMode(mode);

      if (mode === 'snippet') {
        snippetTimeoutRef.current = setTimeout(() => {
          stopVaultAudioPlayback();
        }, 25000);
      }
    } catch (err: any) {
      console.error('Vault playback error:', err);
      setError(err?.message || 'Unable to start audio playback.');
      stopVaultAudioPlayback();
    }
  };

  const handleVaultUpsellCheckout = async (payload: {
    key: string;
    itemType: 'single' | 'album';
    title?: string;
    albumName?: string;
    trackId?: string;
    price: number;
    artistHandle?: string;
  }) => {
    setCheckoutLoadingKey(payload.key);
    setError('');

    try {
      const res = await fetch('/api/checkout/track', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          buyerEmail: email.trim() || undefined,
          items: [
            {
              itemType: payload.itemType,
              trackId: payload.trackId,
              id: payload.trackId,
              title: payload.title,
              albumName: payload.albumName,
              price: payload.price,
              artistHandle: payload.artistHandle,
            },
          ],
        }),
      });

      const data = await res.json();
      if (!res.ok || !data?.url) {
        throw new Error(data?.error || 'Could not start checkout session.');
      }

      window.location.href = data.url;
    } catch (err: any) {
      console.error('Vault upsell checkout error:', err);
      setError(err?.message || 'Unable to launch checkout.');
    } finally {
      setCheckoutLoadingKey(null);
    }
  };

  useEffect(() => {
    return () => {
      stopVaultAudioPlayback();
      stopPreviewPlayback();
      if (audioCtxRef.current) {
        void audioCtxRef.current.close();
        audioCtxRef.current = null;
      }
    };
  }, []);

  const createSlicedAudioBuffer = (startSec: number, durationSec: number): AudioBuffer | null => {
    const fullBuffer = decodedBufferRef.current;
    const ctx = audioCtxRef.current;
    if (!fullBuffer || !ctx) return null;

    const sampleRate = fullBuffer.sampleRate;
    const startSample = Math.max(0, Math.min(fullBuffer.length - 1, Math.floor(startSec * sampleRate)));
    const sliceSamples = Math.max(
      1,
      Math.min(fullBuffer.length - startSample, Math.floor(durationSec * sampleRate))
    );

    const slicedBuffer = ctx.createBuffer(fullBuffer.numberOfChannels, sliceSamples, sampleRate);
    for (let ch = 0; ch < fullBuffer.numberOfChannels; ch++) {
      const sourceChannel = fullBuffer.getChannelData(ch);
      const targetChannel = slicedBuffer.getChannelData(ch);
      targetChannel.set(sourceChannel.subarray(startSample, startSample + sliceSamples));
    }

    return slicedBuffer;
  };

  const handleTogglePreview = async () => {
    if (isPreviewPlaying) {
      stopPreviewPlayback();
      return;
    }

    const AudioContextCtor =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;

    if (!audioCtxRef.current) {
      audioCtxRef.current = new AudioContextCtor();
    }
    if (audioCtxRef.current.state === 'suspended') {
      await audioCtxRef.current.resume();
    }

    const sliced = createSlicedAudioBuffer(clipStartSec, clipDurationSec);
    if (!sliced || !audioCtxRef.current) {
      setClipperError('Clip audio is not ready yet.');
      return;
    }

    stopPreviewPlayback();

    const source = audioCtxRef.current.createBufferSource();
    source.buffer = sliced;
    source.connect(audioCtxRef.current.destination);
    source.onended = () => {
      setIsPreviewPlaying(false);
      sourceNodeRef.current = null;
    };

    sourceNodeRef.current = source;
    source.start();
    setIsPreviewPlaying(true);
  };

  const handleExportClip = async () => {
    if (!ringtoneModalTrack) return;
    setIsExporting(true);
    setExportStatusMsg('');
    setClipperError('');

    try {
      const sliced = createSlicedAudioBuffer(clipStartSec, clipDurationSec);
      if (!sliced) {
        throw new Error('Decoded track audio is not ready yet.');
      }

      const wavBlob = audioBufferToWavBlob(sliced);
      const fileName = `${sanitizeFileName(ringtoneModalTrack.title)}-${clipStartSec}s-${clipDurationSec}s.wav`;
      const clipFile = new File([wavBlob], fileName, { type: 'audio/wav' });

      // Use native mobile Share Sheet when files are supported (great for iOS Files / Voice Memos)
      if (
        typeof navigator !== 'undefined' &&
        typeof navigator.share === 'function' &&
        typeof navigator.canShare === 'function' &&
        navigator.canShare({ files: [clipFile] })
      ) {
        try {
          await navigator.share({
            files: [clipFile],
            title: `${ringtoneModalTrack.title} (${clipDurationSec}s Clip)`,
          });
          setExportStatusMsg(`Trimmed ${clipDurationSec}s clip (${fileName}) shared/saved.`);
          return;
        } catch (shareErr: any) {
          if (shareErr?.name === 'AbortError') {
            setExportStatusMsg('Share sheet closed before saving.');
            return;
          }
          // Fall through to standard file download if share sheet fails
        }
      }

      const objectUrl = URL.createObjectURL(wavBlob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(objectUrl), 4000);

      setExportStatusMsg(`Trimmed ${clipDurationSec}s clip (${fileName}) ready.`);
    } catch (err: any) {
      console.error('Clip export error:', err);
      setClipperError(err?.message || 'Could not export trimmed clip.');
    } finally {
      setIsExporting(false);
    }
  };

  const sanitizeDownloadSegment = (value: string) =>
    value
      .replace(/[\\/:*?"<>|]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

  const formatVaultArtistName = (track: any, fallbackHandle?: string) => {
    const rawHandle = String(track?.artist_handle || fallbackHandle || '')
      .trim()
      .replace(/^@+/, '');
    if (!rawHandle) return 'Independent';
    return rawHandle
      .replace(/[-_]+/g, ' ')
      .replace(/\b\w/g, (ch) => ch.toUpperCase());
  };

  const handleDownloadVaultTrack = async (
    track: any,
    downloadUrl: string,
    trackKey: string,
    fallbackHandle?: string
  ) => {
    if (downloadingTrackKey !== null) return;

    const rawExt = String(track?.audio_file_path || '')
      .split('?')[0]
      .split('.')
      .pop()
      ?.toLowerCase();
    const extension = rawExt && /^[a-z0-9]{2,5}$/.test(rawExt) ? rawExt : 'mp3';

    const cleanTitle =
      sanitizeDownloadSegment(track?.title || 'Untitled Track') || 'Untitled Track';
    const cleanArtist =
      sanitizeDownloadSegment(formatVaultArtistName(track, fallbackHandle)) || 'Independent';
    const filename = `${cleanTitle} - ${cleanArtist}.${extension}`;

    setDownloadingTrackKey(trackKey);
    try {
      const response = await fetch(downloadUrl);
      if (!response.ok) {
        throw new Error(`Download failed with status ${response.status}`);
      }

      const blob = await response.blob();
      const objectUrl = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => window.URL.revokeObjectURL(objectUrl), 1500);
    } catch (err) {
      console.error('Vault clean download fallback:', err);
      window.open(downloadUrl, '_blank', 'noopener,noreferrer');
    } finally {
      setDownloadingTrackKey(null);
    }
  };

  const handleVaultLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    setStreamModalTrack(null);
    closeRingtoneModal();

    try {
      const res = await fetch('/api/vault/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || 'Failed to retrieve vault access.');
      }

      stopVaultAudioPlayback();
      const loadedTracks = data.tracks || [];
      const loadedAlbums = data.albums || [];
      setTracks(loadedTracks);
      setAlbums(loadedAlbums);
      setViewMode(loadedAlbums.length > 0 ? 'albums' : 'singles');
      setExpandedAlbumKeys(new Set());
    } catch (err: any) {
      console.error('Vault lookup error:', err);
      setError(err.message || 'An unexpected error occurred.');
      setTracks(null);
      setAlbums([]);
    } finally {
      setLoading(false);
    }
  };

  const activeStreamPlatforms = streamModalTrack ? getStreamingPlatforms(streamModalTrack) : [];
  const ringtoneArtworkUrl = ringtoneModalTrack ? getTrackArtworkUrl(ringtoneModalTrack) : null;
  const maxStartSec = Math.max(0, trackDurationSec - clipDurationSec);
  const effectiveDuration = Math.min(clipDurationSec, trackDurationSec);

  return (
    <div className="min-h-screen bg-[#121212] text-white flex flex-col justify-between touch-manipulation selection:bg-[#ff8c00] selection:text-black">
      {/* Header */}
      <header className="w-full max-w-[1200px] mx-auto p-6 flex justify-between items-center">
        <div className="flex items-center gap-3">
          <div className="flex items-end gap-1 h-6">
            <span className="w-[2px] h-full bg-[#ff8c00]"></span>
            <span className="w-[2px] h-4 bg-[#ff8c00]"></span>
            <span className="w-[2px] h-3 bg-[#ff8c00]"></span>
            <span className="w-[2px] h-2 bg-[#ff8c00]"></span>
            <span className="w-[2px] h-3 bg-[#ff8c00]"></span>
            <span className="w-[2px] h-5 bg-[#2ecc71]"></span>
            <span className="w-[2px] h-full bg-[#ff8c00]"></span>
          </div>
          <span className="font-bold tracking-[1px] text-[15px]">Music Market Vault</span>
        </div>

        <div className="flex items-center gap-4">
          {/* Support Envelope Button */}
          <button
            onClick={() => setIsSupportModalOpen(true)}
            className="bg-[#1a1a1a] hover:bg-[#252525] border border-[#2e2e2e] hover:border-[#ff8c00] text-[#ff8c00] p-2.5 rounded-[10px] transition-all cursor-pointer flex items-center justify-center shadow-md"
            title="Contact Support"
          >
            <svg
              className="w-4 h-4"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              viewBox="0 0 24 24"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"></path>
              <polyline points="22,6 12,13 2,6"></polyline>
            </svg>
          </button>
        </div>
      </header>

      {/* Main Container */}
      <section className="w-full max-w-[680px] mx-auto px-6 pt-2 pb-10 sm:py-8 text-center flex flex-col items-center justify-center flex-1">
        <div className="w-[76px] h-[76px] mb-4 rounded-[20px] bg-black border border-[#262626] p-4 shadow-[0_8px_32px_rgba(0,0,0,0.8)] flex items-center justify-center">
          <svg
            className="w-8 h-8 text-[#ff8c00]"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            viewBox="0 0 24 24"
            xmlns="http://www.w3.org/2000/svg"
          >
            <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>
            <path d="M7 11V7a5 5 0 0 1 10 0v4"></path>
          </svg>
        </div>

        <h1 className="text-[32px] font-extrabold tracking-tight mb-2">Customer Download Vault</h1>
        <p className="text-[#aaa] text-[14px] max-w-[480px] mb-6 leading-relaxed">
          Enter the email address you used at checkout to stream on your favorite platforms or download your files 
(Your vault has been sent to your email for safe keeping).
        </p>

        {!tracks ? (
          <form
            onSubmit={handleVaultLookup}
            className="w-full max-w-[440px] mx-auto bg-[#161616] border border-[#262626] p-6 rounded-[20px] shadow-xl text-center space-y-4 flex flex-col items-center"
          >
            <div className="w-full flex flex-col items-center">
              <label className="block text-[12px] text-[#aaa] font-bold mb-1.5 text-center">Checkout Email Address</label>
              <input
                type="email"
                placeholder="fan@domain.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full bg-[#111] border border-[#2e2e2e] focus:border-[#ff8c00] px-4 py-3 rounded-[10px] text-base sm:text-[14px] text-white text-center placeholder:text-center outline-none"
                required
              />
            </div>

            {error && (
              <div className="p-3 bg-red-500/10 border border-red-500 text-red-400 text-xs rounded-lg">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-[#ff8c00] hover:bg-[#e07b00] text-black font-bold py-3.5 rounded-[10px] text-[14px] transition-all cursor-pointer shadow-[0_0_20px_rgba(255,140,0,0.2)] disabled:opacity-50"
            >
              {loading ? 'Searching Vault...' : 'Unlock My Files →'}
            </button>
          </form>
        ) : (
          <div className="w-full space-y-4 text-left">
            <div className="flex justify-between items-center bg-[#1a1a1a] border border-[#333] p-4 rounded-[14px]">
              <div>
                <span className="text-[12px] text-[#2ecc71] font-bold">● Vault Verified</span>
                <h3 className="text-[14px] text-white font-medium">{email}</h3>
              </div>
              <button
                onClick={() => {
                  stopVaultAudioPlayback();
                  setStreamModalTrack(null);
                  closeRingtoneModal();
                  setTracks(null);
                  setAlbums([]);
                }}
                className="text-xs text-[#aaa] hover:text-white underline cursor-pointer"
              >
                Search Different Email
              </button>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-2">
              <h3 className="text-[16px] font-bold text-white">
                {viewMode === 'albums'
                  ? `Album Containers (${albums.length})`
                  : `Your Purchased Masters (${tracks.length})`}
              </h3>

              <div className="inline-flex bg-[#161616] border border-[#2a2a2a] p-1 rounded-xl self-start sm:self-auto">
                <button
                  type="button"
                  onClick={() => {
                    stopVaultAudioPlayback();
                    setViewMode('singles');
                  }}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    viewMode === 'singles'
                      ? 'bg-[#ff8c00] text-black'
                      : 'text-[#aaa] hover:text-white'
                  }`}
                >
                  Singles ({tracks.length})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    stopVaultAudioPlayback();
                    setViewMode('albums');
                  }}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    viewMode === 'albums'
                      ? 'bg-[#ff8c00] text-black'
                      : 'text-[#aaa] hover:text-white'
                  }`}
                >
                  Albums ({albums.length})
                </button>
              </div>
            </div>

            {viewMode === 'albums' ? (
              albums.length === 0 ? (
                <div className="bg-[#161616] border border-[#262626] p-6 rounded-[16px] text-center text-[#888] text-xs">
                  None of your current purchases belong to an album project yet. Switch to Singles to play or download your tracks.
                </div>
              ) : (
                <div className="space-y-5">
                  {albums.map((album, albIdx) => {
                    const albumKey = `${album.artist_handle}-${album.album_name}-${albIdx}`;
                    const isExpanded = expandedAlbumKeys.has(albumKey);
                    const albumArtUrl =
                      album.artwork_url ||
                      (album.artwork_file_path
                        ? `${SUPABASE_URL}/storage/v1/object/public/v2-cover-art/${album.artwork_file_path}`
                        : null) ||
                      getTrackArtworkUrl(album.tracks?.[0]);
                    const albumPrice = Number(album.album_price ?? 7.99).toFixed(2);
                    const albumUpsellKey = `album-${album.artist_handle}-${album.album_name}`;

                    const handleToggleAlbumExpand = () => {
                      const next = new Set(expandedAlbumKeys);
                      if (next.has(albumKey)) {
                        const hasPlayingTrackInside = (album.tracks || []).some(
                          (t: any, i: number) =>
                            String(t.id || `${album.album_name}-${i}`) === playingTrackId
                        );
                        if (hasPlayingTrackInside) {
                          stopVaultAudioPlayback();
                        }
                        next.delete(albumKey);
                      } else {
                        next.add(albumKey);
                      }
                      setExpandedAlbumKeys(next);
                    };

                    return (
                      <div
                        key={albumKey}
                        className="bg-[#161616] border border-[#2a2a2a] rounded-[20px] p-4 sm:p-5 space-y-4 shadow-lg"
                      >
                        <div
                          className={`flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                            isExpanded ? 'border-b border-[#242424] pb-4' : ''
                          }`}
                        >
                          <div className="flex items-center gap-3.5 min-w-0">
                            <div className="w-16 h-16 rounded-2xl bg-black border border-[#303030] overflow-hidden flex-shrink-0 flex items-center justify-center">
                              {albumArtUrl ? (
                                <img
                                  src={albumArtUrl}
                                  alt={album.album_name || 'Album artwork'}
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <span className="text-[10px] font-extrabold text-[#ff8c00]">ALBUM</span>
                              )}
                            </div>

                            <div className="min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <h4 className="text-base font-extrabold text-white truncate">
                                  {album.album_name}
                                </h4>
                                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#222] text-[#ff8c00] border border-[#333]">
                                  {album.owned_count}/{album.total_count} Owned
                                </span>
                              </div>
                              <p className="text-xs text-[#888] truncate mt-0.5">
                                Artist: @{album.artist_handle || 'independent'} • Sequenced Tracklist
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 flex-wrap sm:justify-end">
                            {!album.is_complete && (
                              <button
                                type="button"
                                disabled={checkoutLoadingKey === albumUpsellKey}
                                onClick={() =>
                                  handleVaultUpsellCheckout({
                                    key: albumUpsellKey,
                                    itemType: 'album',
                                    albumName: album.album_name,
                                    title: album.album_name,
                                    price: Number(album.album_price ?? 7.99),
                                    artistHandle: album.artist_handle,
                                  })
                                }
                                className="bg-[#ff8c00] hover:bg-[#e07b00] disabled:opacity-50 text-black font-bold px-4 py-2.5 rounded-xl text-xs whitespace-nowrap transition-all cursor-pointer shadow-[0_0_16px_rgba(255,140,0,0.2)]"
                              >
                                {checkoutLoadingKey === albumUpsellKey
                                  ? 'Loading...'
                                  : `Get Full Album • $${albumPrice}`}
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={handleToggleAlbumExpand}
                              aria-expanded={isExpanded}
                              className="bg-[#222] hover:bg-[#2b2b2b] text-white border border-[#343434] font-bold px-3 py-2.5 rounded-xl text-xs whitespace-nowrap transition-all cursor-pointer flex items-center gap-1.5"
                            >
                              <span>{isExpanded ? 'Collapse' : 'Expand'}</span>
                              <svg
                                className={`w-3.5 h-3.5 text-[#aaa] transition-transform duration-200 ${
                                  isExpanded ? 'rotate-180' : ''
                                }`}
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2.4"
                                viewBox="0 0 24 24"
                                aria-hidden="true"
                              >
                                <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                              </svg>
                            </button>
                          </div>
                        </div>

                        {isExpanded && (
                        <div className="space-y-2.5">
                          {(album.tracks || []).map((track: any, tIdx: number) => {
                            const trackKey = String(track.id || `${album.album_name}-${tIdx}`);
                            const isOwned = Boolean(track.is_owned);
                            const isCurrentFull =
                              playingTrackId === trackKey && playingMode === 'full';
                            const isCurrentSnippet =
                              playingTrackId === trackKey && playingMode === 'snippet';
                            const downloadUrl = isOwned ? getTrackAudioUrl(track) : null;
                            const hasPaidMediaPerks =
                              isOwned &&
                              track?.can_stream !== false &&
                              track?.can_clip_ringtone !== false;
                            const trackPrice = Number(track.price ?? 0.99).toFixed(2);
                            const trackUpsellKey = `single-${track.id || tIdx}`;

                            return (
                              <div
                                key={trackKey}
                                className={`rounded-2xl p-3.5 border flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 transition-all ${
                                  isOwned
                                    ? 'bg-[#121212] border-[#262626]'
                                    : 'bg-[#141414]/80 border-[#222] border-dashed'
                                }`}
                              >
                                <div className="flex items-center gap-3 min-w-0">
                                  <span className="text-xs font-mono font-bold text-[#666] w-5 text-center flex-shrink-0">
                                    {(track.album_order ?? tIdx) + 1}
                                  </span>

                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleToggleVaultPlayback(
                                        track,
                                        isOwned ? 'full' : 'snippet'
                                      )
                                    }
                                    className={`w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0 transition-all cursor-pointer border ${
                                      isCurrentFull || isCurrentSnippet
                                        ? 'bg-[#ff8c00] text-black border-[#ff8c00]'
                                        : isOwned
                                        ? 'bg-[#1e1e1e] hover:bg-[#292929] text-white border-[#343434]'
                                        : 'bg-[#1b1b1b] hover:bg-[#262626] text-[#ff8c00] border-[#333]'
                                    }`}
                                    title={
                                      isOwned
                                        ? isCurrentFull
                                          ? 'Pause Full Track'
                                          : 'Play Full Track'
                                        : isCurrentSnippet
                                        ? 'Stop 25s Snippet'
                                        : 'Play 25s Snippet Preview'
                                    }
                                  >
                                    {isCurrentFull || isCurrentSnippet ? (
                                      <svg
                                        className="w-3.5 h-3.5"
                                        viewBox="0 0 24 24"
                                        fill="currentColor"
                                        aria-hidden="true"
                                      >
                                        <rect x="6" y="5" width="4" height="14" rx="1" />
                                        <rect x="14" y="5" width="4" height="14" rx="1" />
                                      </svg>
                                    ) : (
                                      <svg
                                        className="w-3.5 h-3.5 ml-0.5"
                                        viewBox="0 0 24 24"
                                        fill="currentColor"
                                        aria-hidden="true"
                                      >
                                        <path d="M8 5.5v13l11-6.5-11-6.5z" />
                                      </svg>
                                    )}
                                  </button>

                                  <div className="min-w-0">
                                    <div className="flex items-center gap-2">
                                      <h5 className="text-xs sm:text-sm font-bold text-white truncate">
                                        {track.title}
                                      </h5>
                                      {!isOwned && (
                                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#222] text-[#aaa] border border-[#303030] flex-shrink-0">
                                          Snippet
                                        </span>
                                      )}
                                    </div>
                                    <span className="text-[11px] text-[#888] truncate block">
                                      {isOwned
                                        ? isCurrentFull
                                          ? 'Playing full master'
                                          : 'Owned Master • Full Playback'
                                        : isCurrentSnippet
                                        ? 'Playing 25s preview'
                                        : `Preview available • $${trackPrice} single`}
                                    </span>
                                  </div>
                                </div>

                                <div className="flex items-center gap-2 flex-wrap sm:justify-end flex-shrink-0">
                                  {isOwned ? (
                                    <>
                                      {hasPaidMediaPerks && (
                                        <>
                                          <button
                                            type="button"
                                            onClick={() => setStreamModalTrack(track)}
                                            className="bg-[#222] hover:bg-[#2b2b2b] text-white border border-[#343434] font-bold px-2.5 py-1.5 rounded-lg text-[11px] cursor-pointer"
                                          >
                                            Stream
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => openRingtoneModal(track)}
                                            className="bg-[#191524] hover:bg-[#221c33] text-[#ddd6fe] border border-[#352b4a] font-bold px-2.5 py-1.5 rounded-lg text-[11px] cursor-pointer"
                                          >
                                            Ringtone
                                          </button>
                                        </>
                                      )}
                                      {downloadUrl && (
                                        <button
                                          type="button"
                                          disabled={downloadingTrackKey === trackKey}
                                          onClick={() =>
                                            handleDownloadVaultTrack(
                                              track,
                                              downloadUrl,
                                              trackKey,
                                              album.artist_handle
                                            )
                                          }
                                          className="bg-[#ff8c00] hover:bg-[#e07b00] disabled:opacity-50 text-black font-bold px-3 py-1.5 rounded-lg text-[11px] cursor-pointer"
                                        >
                                          {downloadingTrackKey === trackKey ? 'Saving...' : 'Download'}
                                        </button>
                                      )}
                                    </>
                                  ) : (
                                    <button
                                      type="button"
                                      disabled={checkoutLoadingKey === trackUpsellKey}
                                      onClick={() =>
                                        handleVaultUpsellCheckout({
                                          key: trackUpsellKey,
                                          itemType: 'single',
                                          trackId: track.id,
                                          title: track.title,
                                          albumName: album.album_name,
                                          price: Number(track.price ?? 0.99),
                                          artistHandle: track.artist_handle || album.artist_handle,
                                        })
                                      }
                                      className="bg-[#222] hover:bg-[#ff8c00] text-white hover:text-black border border-[#363636] hover:border-[#ff8c00] font-bold px-3 py-1.5 rounded-lg text-[11px] transition-all cursor-pointer disabled:opacity-50"
                                    >
                                      {checkoutLoadingKey === trackUpsellKey
                                        ? 'Loading...'
                                        : `Unlock Track • $${trackPrice}`}
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )
            ) : tracks.length === 0 ? (
              <div className="bg-[#161616] border border-[#262626] p-6 rounded-[16px] text-center text-[#888] text-xs">
                No completed purchase records found matching this email address.
              </div>
            ) : (
              <div className="space-y-3">
                {tracks.map((track, idx) => {
                  const artworkUrl = getTrackArtworkUrl(track);
                  const downloadUrl = getTrackAudioUrl(track);
                  const hasPaidMediaPerks =
                    track?.can_stream !== false && track?.can_clip_ringtone !== false;
                  const trackKey = String(track.id || idx);
                  const isCurrentFull =
                    playingTrackId === trackKey && playingMode === 'full';

                  return (
                    <div
                      key={track.id || idx}
                      className="bg-[#161616] border border-[#262626] p-4 rounded-[16px] flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <button
                          type="button"
                          onClick={() => handleToggleVaultPlayback(track, 'full')}
                          className="w-12 h-12 rounded-xl bg-black border border-[#2a2a2a] hover:border-[#ff8c00] overflow-hidden flex-shrink-0 flex items-center justify-center relative group cursor-pointer"
                          title={isCurrentFull ? 'Pause Track' : 'Play Full Track'}
                        >
                          {artworkUrl ? (
                            <img
                              src={artworkUrl}
                              alt={track.title || 'Track artwork'}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <svg
                              className="w-5 h-5 text-[#666]"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2"
                              viewBox="0 0 24 24"
                            >
                              <path d="M9 18V5l12-2v13" />
                              <circle cx="6" cy="18" r="3" />
                              <circle cx="18" cy="16" r="3" />
                            </svg>
                          )}
                          <span
                            className={`absolute inset-0 flex items-center justify-center transition-all duration-200 ${
                              isCurrentFull
                                ? 'bg-black/65 text-[#ff8c00]'
                                : 'bg-black/45 group-hover:bg-black/65 text-white group-hover:text-[#ff8c00]'
                            }`}
                          >
                            <span
                              className={`w-7 h-7 rounded-full flex items-center justify-center border transition-transform duration-200 ${
                                isCurrentFull
                                  ? 'bg-[#ff8c00]/20 border-[#ff8c00] scale-100'
                                  : 'bg-black/70 border-white/15 group-hover:border-[#ff8c00]/70 group-hover:scale-105'
                              }`}
                            >
                              {isCurrentFull ? (
                                <svg
                                  className="w-3.5 h-3.5"
                                  viewBox="0 0 24 24"
                                  fill="currentColor"
                                  aria-hidden="true"
                                >
                                  <rect x="6" y="5" width="4" height="14" rx="1.2" />
                                  <rect x="14" y="5" width="4" height="14" rx="1.2" />
                                </svg>
                              ) : (
                                <svg
                                  className="w-3.5 h-3.5 ml-0.5"
                                  viewBox="0 0 24 24"
                                  fill="currentColor"
                                  aria-hidden="true"
                                >
                                  <path d="M8 5.5v13l11-6.5-11-6.5z" />
                                </svg>
                              )}
                            </span>
                          </span>
                        </button>

                        <div className="min-w-0">
                          <h4 className="text-sm font-bold text-white truncate">{track.title}</h4>
                          <span className="text-xs text-[#888] truncate block">
                            Artist: @{track.artist_handle || 'independent'} •{' '}
                            {isCurrentFull ? 'Playing Full Master' : 'High-Quality Audio Master'}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-col gap-2 w-full sm:w-[220px] flex-shrink-0">
                        {hasPaidMediaPerks && (
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => setStreamModalTrack(track)}
                              className="bg-[#222] hover:bg-[#2b2b2b] text-white border border-[#343434] hover:border-[#ff8c00]/50 font-bold px-3 py-2 rounded-xl text-xs whitespace-nowrap transition-all cursor-pointer flex items-center justify-center gap-1.5"
                              title="Choose Streaming Platform"
                            >
                              <svg
                                className="w-3.5 h-3.5 text-[#ff8c00] flex-shrink-0"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2.2"
                                viewBox="0 0 24 24"
                                aria-hidden="true"
                              >
                                <path strokeLinecap="round" strokeLinejoin="round" d="M8.5 14.5a5 5 0 0 1 0-7" />
                                <path strokeLinecap="round" strokeLinejoin="round" d="M5.5 17.5a9 9 0 0 1 0-13" />
                                <path strokeLinecap="round" strokeLinejoin="round" d="M15.5 7.5a5 5 0 0 1 0 7" />
                                <path strokeLinecap="round" strokeLinejoin="round" d="M18.5 4.5a9 9 0 0 1 0 13" />
                                <circle cx="12" cy="11" r="1.5" fill="currentColor" />
                              </svg>
                              <span>Stream</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => openRingtoneModal(track)}
                              className="bg-[#191524] hover:bg-[#221c33] text-[#ddd6fe] border border-[#352b4a] hover:border-[#a78bfa]/60 font-bold px-3 py-2 rounded-xl text-xs whitespace-nowrap transition-all cursor-pointer flex items-center justify-center gap-1.5"
                              title="Slice & Export Ringtone Clip"
                            >
                              <svg
                                className="w-3.5 h-3.5 text-[#a78bfa] flex-shrink-0"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2.1"
                                viewBox="0 0 24 24"
                                aria-hidden="true"
                              >
                                <path
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  d="M15 17h5l-1.4-1.4A2 2 0 0 1 18 14.2V11a6 6 0 0 0-4-5.66V4a2 2 0 1 0-4 0v1.34A6 6 0 0 0 6 11v3.2a2 2 0 0 1-.6 1.4L4 17h5"
                                />
                                <path strokeLinecap="round" strokeLinejoin="round" d="M9.5 17a2.5 2.5 0 0 0 5 0" />
                                <path strokeLinecap="round" strokeLinejoin="round" d="M20 7.5a4.5 4.5 0 0 1 0 5" />
                              </svg>
                              <span>Ringtone</span>
                            </button>
                          </div>
                        )}

                        {downloadUrl && (
                          <button
                            type="button"
                            disabled={downloadingTrackKey === trackKey}
                            onClick={() => handleDownloadVaultTrack(track, downloadUrl, trackKey)}
                            className="w-full bg-[#ff8c00] hover:bg-[#e07b00] disabled:opacity-50 text-black font-bold px-3.5 py-2.5 rounded-xl text-xs whitespace-nowrap transition-all cursor-pointer flex items-center justify-center gap-1.5 shadow-[0_0_16px_rgba(255,140,0,0.18)]"
                            title="Download Audio Master"
                          >
                            <svg
                              className="w-3.5 h-3.5 text-black flex-shrink-0"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2.5"
                              viewBox="0 0 24 24"
                              aria-hidden="true"
                            >
                              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                              <polyline points="7 10 12 15 17 10" />
                              <line x1="12" y1="15" x2="12" y2="3" />
                            </svg>
                            <span>{downloadingTrackKey === trackKey ? 'Saving...' : 'Download'}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* ARTIST CONVERSION CARD (Appears right after successful vault retrieval) */}
            <div className="mt-8 relative overflow-hidden rounded-[20px] bg-gradient-to-r from-[#161616] via-[#1a1a1a] to-[#121212] border border-[#2a2a2a] p-6 shadow-xl">
              <div className="absolute -right-10 -top-10 w-40 h-40 bg-[#ff8c00]/10 rounded-full blur-2xl pointer-events-none"></div>

              <div className="relative z-10 flex flex-col sm:flex-row items-center justify-between gap-4 text-center sm:text-left">
                <div className="space-y-1">
                  <span className="text-[10px] text-[#ff8c00] font-bold uppercase tracking-wider">
                    Independent Creators
                  </span>
                  <h4 className="text-sm font-extrabold text-white">Are you an artist or label?</h4>
                  <p className="text-xs text-[#aaa] max-w-[280px]">
                    Launch your own automated music store and keep 100% of your leverage with direct Stripe payouts.
                  </p>
                </div>

                <a
                  href="/#pricing"
                  className="bg-[#ff8c00] hover:bg-[#e07b00] text-black font-bold px-5 py-3 rounded-[12px] text-xs whitespace-nowrap transition-all shadow-[0_0_15px_rgba(255,140,0,0.2)] cursor-pointer"
                >
                  Start Your Store →
                </a>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Ringtone Clipper Modal */}
      {ringtoneModalTrack && (
        <div
          onClick={closeRingtoneModal}
          className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-50 p-4 touch-manipulation"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-[#161616] border border-[#352b4a] rounded-3xl w-full max-w-md p-6 space-y-5 text-left shadow-2xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-start justify-between gap-4 border-b border-[#242424] pb-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-12 h-12 rounded-xl bg-black border border-[#352b4a] overflow-hidden flex-shrink-0 flex items-center justify-center">
                  {ringtoneArtworkUrl ? (
                    <img
                      src={ringtoneArtworkUrl}
                      alt={ringtoneModalTrack.title || 'Track artwork'}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="text-[10px] font-black text-[#a78bfa]">CLIP</span>
                  )}
                </div>
                <div className="min-w-0">
                  <span className="text-[10px] text-[#a78bfa] font-bold uppercase tracking-wider block">
                    Ringtone Clipper
                  </span>
                  <h3 className="font-extrabold text-base text-white truncate">
                    {ringtoneModalTrack.title}
                  </h3>
                  <p className="text-xs text-[#888] truncate">
                    @{ringtoneModalTrack.artist_handle || 'independent'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={closeRingtoneModal}
                className="text-[#888] hover:text-white font-bold text-lg cursor-pointer px-1"
                aria-label="Close ringtone modal"
              >
                ✕
              </button>
            </div>

            {decodingStatus === 'loading' && (
              <div className="bg-[#111] border border-[#262626] rounded-2xl p-4 text-center text-xs text-[#ddd6fe]">
                Decoding track audio for slicing...
              </div>
            )}

            {clipperError && (
              <div className="p-3 bg-red-500/10 border border-red-500 text-red-400 text-xs rounded-xl leading-relaxed">
                {clipperError}
              </div>
            )}

            {/* Clip Length & Start Timestamp */}
            <div className="bg-[#111] border border-[#242424] rounded-2xl p-4 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-[#ccc]">Clip Length</span>
                <div className="flex items-center gap-1.5">
                  {[15, 20, 30].map((len) => (
                    <button
                      key={len}
                      type="button"
                      disabled={decodingStatus !== 'ready'}
                      onClick={() => {
                        stopPreviewPlayback();
                        setClipDurationSec(len);
                        setClipStartSec((prev) => Math.min(prev, Math.max(0, trackDurationSec - len)));
                      }}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all cursor-pointer disabled:opacity-40 ${
                        clipDurationSec === len
                          ? 'bg-[#221c33] border-[#a78bfa] text-[#ddd6fe]'
                          : 'bg-[#161616] border-[#2a2a2a] text-[#888] hover:text-white'
                      }`}
                    >
                      {len}s
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-bold text-[#ccc]">Start Timestamp</span>
                  <span className="text-[#a78bfa] font-mono font-bold">
                    {formatSeconds(clipStartSec)} →{' '}
                    {formatSeconds(Math.min(trackDurationSec, clipStartSec + effectiveDuration))}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={maxStartSec}
                  step={1}
                  disabled={decodingStatus !== 'ready'}
                  value={Math.min(clipStartSec, maxStartSec)}
                  onChange={(e) => {
                    stopPreviewPlayback();
                    setClipStartSec(Number(e.target.value));
                  }}
                  className="w-full accent-[#a78bfa] cursor-pointer disabled:opacity-40"
                />
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1">
                                <button
                  type="button"
                  onClick={handleTogglePreview}
                  disabled={decodingStatus !== 'ready'}
                  className="bg-[#191524] hover:bg-[#221c33] disabled:opacity-40 text-[#ddd6fe] border border-[#352b4a] font-bold py-2.5 px-3 rounded-xl text-xs transition-all cursor-pointer flex items-center justify-center gap-1.5"
                >
                  {isPreviewPlaying ? (
                    <>
                      <svg
                        className="w-3.5 h-3.5 text-[#a78bfa] flex-shrink-0"
                        viewBox="0 0 24 24"
                        fill="currentColor"
                        aria-hidden="true"
                      >
                        <rect x="6" y="6" width="12" height="12" rx="2" />
                      </svg>
                      <span>Stop Slice</span>
                    </>
                  ) : (
                    <>
                      <svg
                        className="w-3.5 h-3.5 text-[#a78bfa] flex-shrink-0"
                        viewBox="0 0 24 24"
                        fill="currentColor"
                        aria-hidden="true"
                      >
                        <path d="M8 5.5v13l11-6.5-11-6.5z" />
                      </svg>
                      <span>Preview Slice</span>
                    </>
                  )}
                </button>


                <button
                  type="button"
                  onClick={handleExportClip}
                  disabled={decodingStatus !== 'ready' || isExporting}
                  className="bg-[#a78bfa] hover:bg-[#9370f7] disabled:opacity-40 text-black font-bold py-2.5 px-3 rounded-xl text-xs transition-all cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <span>{isExporting ? 'Slicing...' : 'Save / Share Clip'}</span>
                </button>
              </div>
            </div>

            {exportStatusMsg && (
              <div className="p-3 bg-[#191524] border border-[#a78bfa]/40 text-[#ddd6fe] text-xs rounded-xl">
                {exportStatusMsg}
              </div>
            )}

            {/* Device-Aware Save & Ringtone Guidance */}
            <div className="bg-[#111] border border-[#242424] rounded-2xl p-3.5 text-[11px] text-[#999] space-y-1.5 leading-relaxed">
              <p>
                <span className="text-white font-bold">iPhone / iOS:</span> Saves or shares the trimmed clip directly to <span className="text-[#ddd6fe] font-semibold">Files</span> or <span className="text-[#ddd6fe] font-semibold">Voice Memos</span>. If you want it as a live incoming call ringtone without a computer, Apple requires importing it into <span className="text-white font-semibold">GarageBand</span> and exporting as a ringtone.
              </p>
              <p>
                <span className="text-white font-bold">Android:</span> Saves/downloads the trimmed clip so you can pick it in your phone&apos;s <span className="text-white font-semibold">Sound / Ringtone</span> settings.
              </p>
            </div>

            <button
              type="button"
              onClick={closeRingtoneModal}
              className="w-full bg-[#222] hover:bg-[#2b2b2b] text-white font-bold py-2.5 rounded-xl text-xs cursor-pointer transition-all"
            >
              Done
            </button>
          </div>
        </div>
      )}

      {/* Streaming Platforms Pop-up Modal */}
      {streamModalTrack && (
        <div
          onClick={() => setStreamModalTrack(null)}
          className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-50 p-4 touch-manipulation"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-[#161616] border border-[#2a2a2a] rounded-3xl w-full max-w-md p-6 space-y-5 text-left shadow-2xl"
          >
            <div className="flex items-start justify-between gap-4 border-b border-[#242424] pb-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-12 h-12 rounded-xl bg-black border border-[#2a2a2a] overflow-hidden flex-shrink-0 flex items-center justify-center">
                  {getTrackArtworkUrl(streamModalTrack) ? (
                    <img
                      src={getTrackArtworkUrl(streamModalTrack)!}
                      alt={streamModalTrack.title || 'Track artwork'}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="text-[10px] font-black text-[#ff8c00]">DSP</span>
                  )}
                </div>
                <div className="min-w-0">
                  <span className="text-[10px] text-[#ff8c00] font-bold uppercase tracking-wider block">
                    Stream Platforms
                  </span>
                  <h3 className="font-extrabold text-base text-white truncate">
                    {streamModalTrack.title}
                  </h3>
                  <p className="text-xs text-[#888] truncate">
                    @{streamModalTrack.artist_handle || 'independent'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setStreamModalTrack(null)}
                className="text-[#888] hover:text-white font-bold text-lg cursor-pointer px-1"
                aria-label="Close streaming platforms modal"
              >
                ✕
              </button>
            </div>

            {activeStreamPlatforms.length === 0 ? (
              <div className="bg-[#111] border border-[#262626] rounded-2xl p-5 text-center space-y-2">
                <p className="text-xs font-bold text-white">No streaming links attached to this track yet.</p>
                <p className="text-[11px] text-[#888]">
                  You can still download your master file directly from the Vault.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {activeStreamPlatforms.map((platform) => (
                  <a
                    key={platform.key}
                    href={platform.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`w-full bg-[#111] hover:bg-[#1b1b1b] border ${platform.accentClass} px-4 py-3 rounded-xl text-xs font-bold flex items-center justify-between transition-all group`}
                  >
                    <span className="flex items-center gap-3">
                      <PlatformBrandIcon platform={platform.key} />
                      <span className="text-white">{platform.name}</span>
                    </span>
                    <span className="inline-flex items-center gap-1 text-[11px] text-[#aaa] group-hover:text-white transition-colors">
                      <span>Open</span>
                      <svg
                        className="w-3.5 h-3.5"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.2"
                        viewBox="0 0 24 24"
                        aria-hidden="true"
                      >
                        <path strokeLinecap="round" strokeLinejoin="round" d="M7 17L17 7M9 7h8v8" />
                      </svg>
                    </span>
                  </a>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={() => setStreamModalTrack(null)}
              className="w-full bg-[#222] hover:bg-[#2b2b2b] text-white font-bold py-2.5 rounded-xl text-xs cursor-pointer transition-all"
            >
              Done
            </button>
          </div>
        </div>
      )}

      {/* Footer */}
      <footer className="w-full border-t border-[#1f1f1f] py-6 text-center text-[12px] text-[#666]">
        &copy; {new Date().getFullYear()} Music Market. All rights reserved.
      </footer>

      {/* Support Modal */}
      <SupportModal
        isOpen={isSupportModalOpen}
        onClose={() => setIsSupportModalOpen(false)}
        userEmail={email || undefined}
      />
    </div>
  );
}
