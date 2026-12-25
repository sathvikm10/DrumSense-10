import React, { useMemo, useState } from 'react';
import {
  ScrollText,
  Search,
  Copy,
  Download,
  Trash2,
  Mic,
  Keyboard,
  Music,
  Check,
  Pause,
  Play,
  Layers,
  List,
  ChevronDown,
  ChevronRight,
  AlertTriangle,
  X,
  FileSpreadsheet
} from 'lucide-react';
import {
  DrumInstrument,
  TimingRating,
  TranscriptContext,
  TranscriptEntry
} from '../types/drum';
import { ALL_DRUM_PARTS, DRUM_PART_META } from '../utils/drumMetadata';

interface TranscriptHistoryProps {
  entries: TranscriptEntry[];
  isRecording: boolean;
  onToggleRecording: () => void;
  onDeleteEntry: (id: string) => void;
  onClearAll: () => void;
  selectedSessionFilter?: string | null;
  onClearSessionFilter?: () => void;
}

const CONTEXT_LABELS: Record<TranscriptContext, string> = {
  practice: 'Practice',
  rudiment: 'Rudiment',
  kit: 'Virtual Kit',
  mic_listen: 'Free Mic'
};

const CONTEXT_STYLES: Record<TranscriptContext, string> = {
  practice: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  rudiment: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
  kit: 'bg-purple-500/15 text-purple-300 border-purple-500/30',
  mic_listen: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
};

const RATING_STYLES: Record<TimingRating, string> = {
  perfect: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
  great: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/40',
  good: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
  early: 'bg-orange-500/15 text-orange-300 border-orange-500/40',
  late: 'bg-rose-500/15 text-rose-300 border-rose-500/40',
  missed: 'bg-slate-800 text-rose-400 border-rose-500/30',
  extra: 'bg-slate-800 text-slate-300 border-slate-700'
};

function formatTimeWithMs(epochMs: number): string {
  const d = new Date(epochMs);
  const base = d.toLocaleTimeString([], {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  });
  const ms = String(d.getMilliseconds()).padStart(3, '0');
  return `${base}.${ms}`;
}

function formatDateLabel(epochMs: number): string {
  return new Date(epochMs).toLocaleDateString([], {
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  });
}

function formatPlainTextLine(e: TranscriptEntry): string {
  const time = `${formatDateLabel(e.timestamp)} ${formatTimeWithMs(e.timestamp)}`;
  const part = DRUM_PART_META[e.instrument].shortName;
  const expected = e.expectedInstrument
    ? ` | Expected: ${DRUM_PART_META[e.expectedInstrument].shortName}${e.wrongInstrument ? ' (MISMATCH)' : ''}`
    : '';
  const rating = e.rating ? ` | ${e.rating.toUpperCase()}` : '';
  const delta =
    e.deltaMs !== undefined && e.rating !== 'missed' && e.rating !== 'extra'
      ? ` (${e.deltaMs > 0 ? `+${e.deltaMs}` : e.deltaMs}ms)`
      : '';
  const sticking = e.sticking ? ` [${e.sticking}]` : '';
  const acoustic =
    e.rating === 'missed'
      ? ''
      : ` | ${e.confidence}% | ${e.peakFreqHz} Hz peak | ${e.centroidHz} Hz centroid | ${e.peakDb} dB`;
  return `[${time}] ${CONTEXT_LABELS[e.context]} — ${e.sessionTitle} | ${part}${sticking}${expected}${rating}${delta} | ${e.source.toUpperCase()}${acoustic}`;
}

export const TranscriptHistory: React.FC<TranscriptHistoryProps> = ({
  entries,
  isRecording,
  onToggleRecording,
  onDeleteEntry,
  onClearAll,
  selectedSessionFilter,
  onClearSessionFilter
}) => {
  const [viewMode, setViewMode] = useState<'timeline' | 'sessions'>('timeline');
  const [searchQuery, setSearchQuery] = useState('');
  const [partFilter, setPartFilter] = useState<'all' | DrumInstrument>('all');
  const [contextFilter, setContextFilter] = useState<'all' | TranscriptContext>('all');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'mic' | 'pad' | 'keyboard'>('all');
  const [ratingFilter, setRatingFilter] = useState<'all' | TimingRating>('all');
  const [copied, setCopied] = useState(false);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set());

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return entries.filter((entry) => {
      if (selectedSessionFilter && entry.sessionId !== selectedSessionFilter) return false;
      if (partFilter !== 'all' && entry.instrument !== partFilter) return false;
      if (contextFilter !== 'all' && entry.context !== contextFilter) return false;
      if (sourceFilter !== 'all' && entry.source !== sourceFilter) return false;
      if (ratingFilter !== 'all' && entry.rating !== ratingFilter) return false;
      if (q) {
        const meta = DRUM_PART_META[entry.instrument];
        const expectedName = entry.expectedInstrument
          ? DRUM_PART_META[entry.expectedInstrument].name.toLowerCase()
          : '';
        const haystack = [
          entry.sessionTitle,
          meta.name,
          meta.shortName,
          expectedName,
          entry.context,
          CONTEXT_LABELS[entry.context],
          entry.source,
          entry.rating || '',
          `${entry.peakFreqHz}hz`,
          `${entry.peakFreqHz} hz`
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [
    entries,
    selectedSessionFilter,
    partFilter,
    contextFilter,
    sourceFilter,
    ratingFilter,
    searchQuery
  ]);

  // Summary metrics from filteredEntries
  const stats = useMemo(() => {
    const partCounts: Partial<Record<DrumInstrument, number>> = {};
    let micHits = 0;
    let ratedCount = 0;
    let onTimeCount = 0;
    let mismatchCount = 0;

    for (const e of filteredEntries) {
      if (e.rating !== 'missed') {
        partCounts[e.instrument] = (partCounts[e.instrument] || 0) + 1;
      }
      if (e.source === 'mic' && e.rating !== 'missed') micHits++;
      if (e.rating && e.rating !== 'extra') {
        ratedCount++;
        if (e.rating === 'perfect' || e.rating === 'great' || e.rating === 'good') {
          onTimeCount++;
        }
      }
      if (e.wrongInstrument) mismatchCount++;
    }

    let topPart: DrumInstrument | null = null;
    let topCount = 0;
    for (const part of ALL_DRUM_PARTS) {
      const count = partCounts[part] || 0;
      if (count > topCount) {
        topCount = count;
        topPart = part;
      }
    }

    return {
      total: filteredEntries.length,
      micHits,
      onTimePct: ratedCount > 0 ? Math.round((onTimeCount / ratedCount) * 100) : null,
      mismatchCount,
      topPart,
      topCount
    };
  }, [filteredEntries]);

  // Grouped view (group by sessionId when available, otherwise by context+title+hour bucket)
  const sessionGroups = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        title: string;
        context: TranscriptContext;
        startedAt: number;
        endedAt: number;
        entries: TranscriptEntry[];
        onTimeCount: number;
        ratedCount: number;
        partCounts: Partial<Record<DrumInstrument, number>>;
      }
    >();

    for (const e of filteredEntries) {
      const hourBucket = Math.floor(e.timestamp / 3600000);
      const key = e.sessionId || `${e.context}_${e.sessionTitle}_${hourBucket}`;
      let group = map.get(key);
      if (!group) {
        group = {
          key,
          title: e.sessionTitle,
          context: e.context,
          startedAt: e.timestamp,
          endedAt: e.timestamp,
          entries: [],
          onTimeCount: 0,
          ratedCount: 0,
          partCounts: {}
        };
        map.set(key, group);
      }
      group.entries.push(e);
      group.startedAt = Math.min(group.startedAt, e.timestamp);
      group.endedAt = Math.max(group.endedAt, e.timestamp);
      if (e.rating !== 'missed') {
        group.partCounts[e.instrument] = (group.partCounts[e.instrument] || 0) + 1;
      }
      if (e.rating && e.rating !== 'extra') {
        group.ratedCount++;
        if (e.rating === 'perfect' || e.rating === 'great' || e.rating === 'good') {
          group.onTimeCount++;
        }
      }
    }

    return Array.from(map.values()).sort((a, b) => b.endedAt - a.endedAt);
  }, [filteredEntries]);

  const toggleGroup = (key: string) => {
    setExpandedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const handleCopyText = async () => {
    const text = filteredEntries.map(formatPlainTextLine).join('\n');
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback textarea copy
      const el = document.createElement('textarea');
      el.value = text;
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  const downloadBlob = (content: string, filename: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleExportTxt = () => {
    const header = `DrumSense Transcript History (${filteredEntries.length} entries)\nExported: ${new Date().toLocaleString()}\n${'='.repeat(72)}\n`;
    const body = filteredEntries.map(formatPlainTextLine).join('\n');
    downloadBlob(`${header}${body}\n`, `drumsense-transcript-${Date.now()}.txt`, 'text/plain;charset=utf-8');
  };

  const handleExportCsv = () => {
    const cols = [
      'Timestamp',
      'Context',
      'Session',
      'Detected Part',
      'Expected Part',
      'Mismatch',
      'Rating',
      'Delta ms',
      'Sticking',
      'Source',
      'Confidence %',
      'Peak Hz',
      'Centroid Hz',
      'Peak dB',
      'Kit Match'
    ];
    const escape = (val: string | number | boolean | undefined) => {
      const s = val === undefined ? '' : String(val);
      return `"${s.replace(/"/g, '""')}"`;
    };
    const rows = filteredEntries.map((e) =>
      [
        new Date(e.timestamp).toISOString(),
        CONTEXT_LABELS[e.context],
        e.sessionTitle,
        DRUM_PART_META[e.instrument].name,
        e.expectedInstrument ? DRUM_PART_META[e.expectedInstrument].name : '',
        e.wrongInstrument ? 'Yes' : 'No',
        e.rating || '',
        e.deltaMs ?? '',
        e.sticking || '',
        e.source,
        e.confidence,
        e.peakFreqHz,
        e.centroidHz,
        e.peakDb,
        e.matchedTrainedProfile ? 'Yes' : 'No'
      ]
        .map(escape)
        .join(',')
    );
    downloadBlob([cols.join(','), ...rows].join('\n'), `drumsense-transcript-${Date.now()}.csv`, 'text/csv;charset=utf-8');
  };

  const hasActiveFilters =
    Boolean(selectedSessionFilter) ||
    partFilter !== 'all' ||
    contextFilter !== 'all' ||
    sourceFilter !== 'all' ||
    ratingFilter !== 'all' ||
    searchQuery.trim() !== '';

  const resetFilters = () => {
    setSearchQuery('');
    setPartFilter('all');
    setContextFilter('all');
    setSourceFilter('all');
    setRatingFilter('all');
    onClearSessionFilter?.();
  };

  const renderSourceBadge = (source: 'mic' | 'pad' | 'keyboard') => {
    if (source === 'mic') {
      return (
        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-300 border border-emerald-500/25 text-[10px] font-mono font-bold">
          <Mic className="w-2.5 h-2.5" />
          MIC
        </span>
      );
    }
    if (source === 'keyboard') {
      return (
        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-300 border border-amber-500/25 text-[10px] font-mono font-bold">
          <Keyboard className="w-2.5 h-2.5" />
          KEY
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-purple-500/10 text-purple-300 border border-purple-500/25 text-[10px] font-mono font-bold">
        <Music className="w-2.5 h-2.5" />
        PAD
      </span>
    );
  };

  const renderEntryRow = (entry: TranscriptEntry) => {
    const meta = DRUM_PART_META[entry.instrument];
    const expectedMeta = entry.expectedInstrument ? DRUM_PART_META[entry.expectedInstrument] : null;
    const isMissed = entry.rating === 'missed';

    return (
      <div
        key={entry.id}
        className="group bg-slate-950/70 hover:bg-slate-950 border border-slate-800/80 hover:border-slate-700 rounded-xl px-3 py-2.5 flex items-center justify-between flex-wrap gap-2 transition-colors"
      >
        <div className="flex items-center gap-2.5 min-w-0 flex-wrap">
          {/* Timestamp */}
          <div className="font-mono text-[10px] text-slate-400 shrink-0 w-[82px]">
            <div className="text-slate-200 font-bold">{formatTimeWithMs(entry.timestamp)}</div>
            <div className="text-[9px] text-slate-500">{formatDateLabel(entry.timestamp)}</div>
          </div>

          {/* Detected Drum Part Badge */}
          <span
            className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg border text-[11px] font-mono font-black shrink-0 ${meta.colorBg} ${meta.colorText} ${meta.colorBorder} ${
              isMissed ? 'opacity-60' : ''
            }`}
          >
            <span className={`w-1.5 h-1.5 rounded-full ${meta.dotColor}`} />
            {isMissed ? `MISSED ${meta.shortName}` : meta.shortName}
            {entry.sticking && (
              <span className="ml-0.5 px-1 rounded bg-black/40 text-[9px]">{entry.sticking}</span>
            )}
          </span>

          {/* Wrong Instrument Warning */}
          {entry.wrongInstrument && expectedMeta && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-rose-500/15 border border-rose-500/40 text-rose-300 text-[10px] font-mono font-bold">
              <AlertTriangle className="w-3 h-3" />
              Expected {expectedMeta.shortName}
            </span>
          )}

          {/* Timing Rating */}
          {entry.rating && (
            <span
              className={`px-2 py-0.5 rounded-lg border text-[10px] font-mono font-black uppercase ${RATING_STYLES[entry.rating]}`}
            >
              {entry.rating}
              {entry.deltaMs !== undefined && !isMissed && entry.rating !== 'extra'
                ? ` ${entry.deltaMs > 0 ? `+${entry.deltaMs}` : entry.deltaMs}ms`
                : ''}
            </span>
          )}

          {/* Context & Session Title */}
          <div className="flex items-center gap-1.5 min-w-0">
            <span
              className={`px-1.5 py-0.5 rounded border text-[9px] font-bold uppercase tracking-wide shrink-0 ${CONTEXT_STYLES[entry.context]}`}
            >
              {CONTEXT_LABELS[entry.context]}
            </span>
            <span className="text-xs text-slate-300 font-medium truncate max-w-[180px] sm:max-w-[240px]">
              {entry.sessionTitle}
            </span>
          </div>
        </div>

        {/* Right Acoustic Telemetry + Actions */}
        <div className="flex items-center gap-2 ml-auto font-mono text-[10px] text-slate-400">
          {renderSourceBadge(entry.source)}

          {!isMissed && (
            <div className="hidden md:flex items-center gap-2 text-slate-400">
              <span title="Classifier confidence">
                <strong className="text-slate-200">{entry.confidence}%</strong>
              </span>
              <span title="Peak frequency">
                <strong className="text-slate-200">{entry.peakFreqHz}</strong> Hz
              </span>
              <span title="Spectral centroid" className="hidden lg:inline">
                c:<strong className="text-slate-300">{entry.centroidHz}</strong>Hz
              </span>
              <span title="Peak loudness">{entry.peakDb} dB</span>
              {entry.matchedTrainedProfile && (
                <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 text-[9px] font-bold">
                  KIT MATCH
                </span>
              )}
            </div>
          )}

          <button
            onClick={() => onDeleteEntry(entry.id)}
            className="p-1 rounded-lg text-slate-600 hover:text-rose-400 hover:bg-rose-950/50 transition-colors cursor-pointer"
            title="Delete this transcript entry"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="max-w-6xl mx-auto space-y-5">
      {/* Header Banner */}
      <div className="bg-slate-900 border border-slate-800 rounded-3xl p-5 sm:p-6 shadow-2xl">
        <div className="flex items-start justify-between flex-wrap gap-4">
          <div>
            <div className="flex items-center gap-2.5 mb-1">
              <ScrollText className="w-6 h-6 text-amber-400" />
              <h1 className="text-xl sm:text-2xl font-black text-white">Transcript History</h1>
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border ${
                  isRecording
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                    : 'bg-slate-800 text-slate-400 border-slate-700'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    isRecording ? 'bg-emerald-400 animate-pulse' : 'bg-slate-500'
                  }`}
                />
                {isRecording ? 'Auto-Recording' : 'Paused'}
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Complete timestamped log of every detected drum hit, timing rating, expected part, and acoustic frequency reading. Stored locally in your browser.
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={onToggleRecording}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                isRecording
                  ? 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
                  : 'bg-emerald-600 hover:bg-emerald-500 text-white border-emerald-500'
              }`}
            >
              {isRecording ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{isRecording ? 'Pause Log' : 'Resume Log'}</span>
            </button>

            <button
              onClick={handleCopyText}
              disabled={filteredEntries.length === 0}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 border border-slate-700 text-xs font-semibold cursor-pointer"
              title="Copy filtered transcript as plain text"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>

            <button
              onClick={handleExportTxt}
              disabled={filteredEntries.length === 0}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 border border-slate-700 text-xs font-semibold cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>TXT</span>
            </button>

            <button
              onClick={handleExportCsv}
              disabled={filteredEntries.length === 0}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 border border-slate-700 text-xs font-semibold cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>CSV</span>
            </button>
          </div>
        </div>

        {/* Summary Stats */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-5">
          <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-3">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Logged Hits</div>
            <div className="text-2xl font-black font-mono text-white mt-0.5">{stats.total}</div>
            <div className="text-[10px] text-slate-500">
              {hasActiveFilters ? `of ${entries.length} total` : 'Stored locally (max 600)'}
            </div>
          </div>
          <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-3">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Mic Captures</div>
            <div className="text-2xl font-black font-mono text-emerald-400 mt-0.5">{stats.micHits}</div>
            <div className="text-[10px] text-slate-500">Real acoustic transients</div>
          </div>
          <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-3">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Most Hit Part</div>
            <div className="text-lg font-black font-mono text-amber-400 mt-1 truncate">
              {stats.topPart ? DRUM_PART_META[stats.topPart].name : '—'}
            </div>
            <div className="text-[10px] text-slate-500">
              {stats.topPart ? `${stats.topCount} hits` : 'No hits yet'}
            </div>
          </div>
          <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-3">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">On-Time Rate</div>
            <div className="text-2xl font-black font-mono text-cyan-400 mt-0.5">
              {stats.onTimePct !== null ? `${stats.onTimePct}%` : '—'}
            </div>
            <div className="text-[10px] text-slate-500">
              {stats.mismatchCount > 0 ? `${stats.mismatchCount} wrong-part hits` : 'From rated hits'}
            </div>
          </div>
        </div>
      </div>

      {/* Filters & View Switcher */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between flex-wrap gap-3">
          {/* Search */}
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search lesson, drum part, rating, frequency (e.g. snare, 210 Hz)..."
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-950 border border-slate-800 focus:border-amber-500/60 focus:outline-none text-xs text-slate-200 placeholder:text-slate-500"
            />
          </div>

          {/* View Mode */}
          <div className="flex items-center bg-slate-950 border border-slate-800 rounded-xl p-1 gap-1">
            <button
              onClick={() => setViewMode('timeline')}
              className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                viewMode === 'timeline'
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              <span>Timeline</span>
            </button>
            <button
              onClick={() => setViewMode('sessions')}
              className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                viewMode === 'sessions'
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>By Session ({sessionGroups.length})</span>
            </button>
          </div>
        </div>

        {/* Dropdown filters */}
        <div className="flex items-center flex-wrap gap-2">
          <select
            value={partFilter}
            onChange={(e) => setPartFilter(e.target.value as 'all' | DrumInstrument)}
            className="bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-amber-500/60"
          >
            <option value="all">All Drum Parts</option>
            {ALL_DRUM_PARTS.map((p) => (
              <option key={p} value={p}>
                {DRUM_PART_META[p].name}
              </option>
            ))}
          </select>

          <select
            value={contextFilter}
            onChange={(e) => setContextFilter(e.target.value as 'all' | TranscriptContext)}
            className="bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-amber-500/60"
          >
            <option value="all">All Modes</option>
            <option value="practice">Practice Studio</option>
            <option value="rudiment">Rudiment Gym</option>
            <option value="kit">Virtual Kit</option>
            <option value="mic_listen">Free Mic</option>
          </select>

          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value as 'all' | 'mic' | 'pad' | 'keyboard')}
            className="bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-amber-500/60"
          >
            <option value="all">All Sources</option>
            <option value="mic">Microphone</option>
            <option value="pad">Virtual Pad</option>
            <option value="keyboard">Keyboard</option>
          </select>

          <select
            value={ratingFilter}
            onChange={(e) => setRatingFilter(e.target.value as 'all' | TimingRating)}
            className="bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-amber-500/60"
          >
            <option value="all">All Ratings</option>
            <option value="perfect">Perfect</option>
            <option value="great">Great</option>
            <option value="good">Good</option>
            <option value="early">Early</option>
            <option value="late">Late</option>
            <option value="missed">Missed</option>
            <option value="extra">Extra</option>
          </select>

          {selectedSessionFilter && (
            <button
              onClick={onClearSessionFilter}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-amber-500/20 border border-amber-500/40 text-amber-300 text-xs font-bold cursor-pointer"
            >
              <span>Filtered: 1 Session</span>
              <X className="w-3 h-3" />
            </button>
          )}

          {hasActiveFilters && (
            <button
              onClick={resetFilters}
              className="text-xs text-slate-400 hover:text-amber-300 px-2 py-1 cursor-pointer"
            >
              Reset filters
            </button>
          )}

          {/* Clear Transcript */}
          <div className="ml-auto">
            {showClearConfirm ? (
              <div className="flex items-center gap-2 bg-rose-950/60 border border-rose-500/40 px-2.5 py-1 rounded-xl">
                <span className="text-[11px] text-rose-300">Clear all entries?</span>
                <button
                  onClick={() => {
                    onClearAll();
                    setShowClearConfirm(false);
                  }}
                  className="px-2 py-0.5 rounded bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold cursor-pointer"
                >
                  Confirm
                </button>
                <button
                  onClick={() => setShowClearConfirm(false)}
                  className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 text-[11px] cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                onClick={() => setShowClearConfirm(true)}
                disabled={entries.length === 0}
                className="flex items-center gap-1.5 text-xs text-slate-500 hover:text-rose-400 disabled:opacity-30 transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear History</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Transcript Content */}
      <div className="bg-slate-900 border border-slate-800 rounded-3xl p-4 sm:p-5 shadow-xl">
        {filteredEntries.length === 0 ? (
          <div className="text-center py-14 px-4">
            <ScrollText className="w-10 h-10 text-slate-700 mx-auto mb-3" />
            <h3 className="text-sm font-bold text-slate-300 mb-1">
              {entries.length === 0
                ? 'No transcript entries recorded yet'
                : 'No entries match your current filters'}
            </h3>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              {entries.length === 0
                ? 'Start a lesson in Practice Studio, practice a sticking pattern in Rudiment Gym, tap the Virtual Kit, or play into your active microphone to build a timestamped transcript automatically.'
                : 'Try adjusting the search text, drum part, mode, or rating filters above.'}
            </p>
          </div>
        ) : viewMode === 'timeline' ? (
          <div className="space-y-1.5 max-h-[600px] overflow-y-auto pr-1">
            {filteredEntries.map(renderEntryRow)}
          </div>
        ) : (
          <div className="space-y-3 max-h-[650px] overflow-y-auto pr-1">
            {sessionGroups.map((group) => {
              const isExpanded = expandedGroups.has(group.key) || sessionGroups.length === 1;
              const onTimePct =
                group.ratedCount > 0 ? Math.round((group.onTimeCount / group.ratedCount) * 100) : null;
              const orderedEntries = [...group.entries].sort((a, b) => a.timestamp - b.timestamp);

              return (
                <div
                  key={group.key}
                  className="bg-slate-950/60 border border-slate-800 rounded-2xl overflow-hidden"
                >
                  <button
                    onClick={() => toggleGroup(group.key)}
                    className="w-full px-4 py-3 flex items-center justify-between flex-wrap gap-3 hover:bg-slate-900/80 transition-colors cursor-pointer text-left"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {isExpanded ? (
                        <ChevronDown className="w-4 h-4 text-amber-400 shrink-0" />
                      ) : (
                        <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
                      )}
                      <span
                        className={`px-2 py-0.5 rounded border text-[10px] font-bold uppercase ${CONTEXT_STYLES[group.context]}`}
                      >
                        {CONTEXT_LABELS[group.context]}
                      </span>
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-white truncate">{group.title}</div>
                        <div className="text-[10px] font-mono text-slate-500">
                          {formatDateLabel(group.startedAt)} • {formatTimeWithMs(group.startedAt).slice(0, 8)} –{' '}
                          {formatTimeWithMs(group.endedAt).slice(0, 8)}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-mono text-slate-300 font-bold">
                        {group.entries.length} {group.entries.length === 1 ? 'event' : 'events'}
                      </span>
                      {onTimePct !== null && (
                        <span className="px-2 py-0.5 rounded-lg bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 text-[10px] font-mono font-bold">
                          {onTimePct}% On-Time
                        </span>
                      )}
                    </div>
                  </button>

                  {/* Compact part breakdown bar */}
                  <div className="px-4 pb-2.5 flex items-center gap-1.5 flex-wrap">
                    {ALL_DRUM_PARTS.filter((p) => (group.partCounts[p] || 0) > 0).map((part) => {
                      const meta = DRUM_PART_META[part];
                      return (
                        <span
                          key={part}
                          className={`px-2 py-0.5 rounded-full border text-[10px] font-mono font-bold ${meta.colorBg} ${meta.colorText} ${meta.colorBorder}`}
                        >
                          {meta.shortName} ×{group.partCounts[part]}
                        </span>
                      );
                    })}
                  </div>

                  {isExpanded && (
                    <div className="border-t border-slate-800/80 p-3 space-y-1.5 bg-slate-950/50">
                      {orderedEntries.map(renderEntryRow)}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
