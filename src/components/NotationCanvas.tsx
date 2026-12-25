import React, { useEffect, useRef } from 'react';
import { EvaluatedHit, NoteEvent } from '../types/drum';

interface NotationCanvasProps {
  notes: NoteEvent[];
  currentPlayTime: number; // in seconds
  bpm: number;
  lastHit: EvaluatedHit | null;
  isPlaying: boolean;
  timeSignature: [number, number];
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  alpha: number;
}

export const NotationCanvas: React.FC<NotationCanvasProps> = ({
  notes,
  currentPlayTime,
  bpm,
  lastHit,
  isPlaying,
  timeSignature: [beatsPerMeasure]
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const particlesRef = useRef<Particle[]>([]);
  const lastProcessedHitRef = useRef<string | null>(null);

  const notesRef = useRef(notes);
  notesRef.current = notes;
  const currentPlayTimeRef = useRef(currentPlayTime);
  currentPlayTimeRef.current = currentPlayTime;
  const bpmRef = useRef(bpm);
  bpmRef.current = bpm;
  const isPlayingRef = useRef(isPlaying);
  isPlayingRef.current = isPlaying;
  const beatsPerMeasureRef = useRef(beatsPerMeasure);
  beatsPerMeasureRef.current = beatsPerMeasure;

  // Trigger burst particles on hit
  useEffect(() => {
    if (lastHit && lastHit.id !== lastProcessedHitRef.current && lastHit.rating !== 'missed') {
      lastProcessedHitRef.current = lastHit.id;

      const canvas = canvasRef.current;
      if (!canvas) return;

      const targetX = 140; // Target strike line X coordinate
      let targetY = canvas.height * 0.6; // default snare
      if (lastHit.instrument === 'kick') targetY = canvas.height * 0.85;
      if (lastHit.instrument === 'hihatClosed' || lastHit.instrument === 'hihatOpen') targetY = canvas.height * 0.35;
      if (lastHit.instrument === 'crash' || lastHit.instrument === 'ride') targetY = canvas.height * 0.15;

      const color = 
        lastHit.rating === 'perfect' ? '#10b981' :
        lastHit.rating === 'great' ? '#06b6d4' :
        lastHit.rating === 'good' ? '#f59e0b' : '#f43f5e';

      for (let i = 0; i < 18; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = Math.random() * 4 + 2;
        particlesRef.current.push({
          x: targetX,
          y: targetY,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          radius: Math.random() * 3 + 1.5,
          color,
          alpha: 1.0
        });
      }
    }
  }, [lastHit]);

  // Main canvas rendering loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId: number;

    const render = () => {
      const width = canvas.width;
      const height = canvas.height;
      const curNotes = notesRef.current;
      const curTime = currentPlayTimeRef.current;
      const curBpm = bpmRef.current;
      const curPlaying = isPlayingRef.current;
      const curBeatsPerMeasure = beatsPerMeasureRef.current;

      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';

      // Clear with dark studio background
      ctx.fillStyle = '#090d16';
      ctx.fillRect(0, 0, width, height);

      // Lanes Configuration
      const lanes = [
        { name: 'CYMBALS', key: 'C / R', y: height * 0.16, color: '#38bdf8', inst: ['crash', 'ride'] },
        { name: 'HI-HAT', key: 'H / O', y: height * 0.38, color: '#facc15', inst: ['hihatClosed', 'hihatOpen'] },
        { name: 'SNARE / TOM', key: 'S / T', y: height * 0.62, color: '#f43f5e', inst: ['snare', 'tomHigh', 'tomLow'] },
        { name: 'KICK DRUM', key: 'B / Space', y: height * 0.84, color: '#10b981', inst: ['kick'] }
      ];

      // Draw horizontal track lanes
      lanes.forEach((lane) => {
        // Lane line
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(140, lane.y);
        ctx.lineTo(width, lane.y);
        ctx.stroke();

        // Left track legend badge
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(4, lane.y - 14, 124, 28);
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 1;
        ctx.strokeRect(4, lane.y - 14, 124, 28);

        ctx.fillStyle = lane.color;
        ctx.font = 'bold 10px JetBrains Mono, monospace';
        ctx.fillText(lane.name, 12, lane.y - 1);

        ctx.fillStyle = '#94a3b8';
        ctx.font = '9px Plus Jakarta Sans, sans-serif';
        ctx.fillText(`Key: ${lane.key}`, 12, lane.y + 10);
      });

      // Target Strike Line
      const targetX = 140;
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(targetX, 0);
      ctx.lineTo(targetX, height);
      ctx.stroke();

      // Glowing Receptors on target line
      lanes.forEach(lane => {
        ctx.fillStyle = '#1e293b';
        ctx.strokeStyle = lane.color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(targetX, lane.y, 14, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Center dot
        ctx.fillStyle = lane.color;
        ctx.beginPath();
        ctx.arc(targetX, lane.y, 3, 0, Math.PI * 2);
        ctx.fill();
      });

      // Speed calculation: pixels per second
      // At 60 BPM (1 beat/sec), 1 beat is ~240px
      const pixelsPerSecond = (curBpm / 60) * 220;

      // Draw Measure Grid Lines & Numbers
      const secondsPerBeat = 60 / curBpm;
      const secondsPerMeasure = secondsPerBeat * curBeatsPerMeasure;
      const totalMeasuresToDraw = 12;

      for (let m = 0; m < totalMeasuresToDraw; m++) {
        const measureTime = m * secondsPerMeasure;
        const measureX = targetX + (measureTime - curTime) * pixelsPerSecond;

        if (measureX >= 135 && measureX <= width + 50) {
          // Measure Bar Line
          ctx.strokeStyle = '#475569';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(measureX, 0);
          ctx.lineTo(measureX, height);
          ctx.stroke();

          // Measure Number
          ctx.fillStyle = '#94a3b8';
          ctx.font = 'bold 11px JetBrains Mono, monospace';
          ctx.fillText(`BAR ${m + 1}`, measureX + 6, 14);

          // Sub-beat ticks within this measure
          for (let b = 1; b < curBeatsPerMeasure; b++) {
            const beatTime = measureTime + (b * secondsPerBeat);
            const beatX = targetX + (beatTime - curTime) * pixelsPerSecond;
            if (beatX >= 135 && beatX <= width) {
              ctx.strokeStyle = '#1e293b';
              ctx.lineWidth = 1;
              ctx.beginPath();
              ctx.moveTo(beatX, 15);
              ctx.lineTo(beatX, height);
              ctx.stroke();
            }
          }
        }
      }

      // Draw Scrolling Target Notes
      curNotes.forEach(note => {
        const timeDiff = note.timeSeconds - curTime;
        const noteX = targetX + (timeDiff * pixelsPerSecond);

        // Render if within canvas visible range
        if (noteX >= 110 && noteX <= width + 40) {
          let noteY = height * 0.62; // Snare default
          let noteColor = '#f43f5e';

          if (note.instrument === 'kick') {
            noteY = height * 0.84;
            noteColor = '#10b981';
          } else if (note.instrument === 'hihatClosed' || note.instrument === 'hihatOpen') {
            noteY = height * 0.38;
            noteColor = '#facc15';
          } else if (note.instrument === 'crash' || note.instrument === 'ride') {
            noteY = height * 0.16;
            noteColor = '#38bdf8';
          } else if (note.instrument === 'tomHigh' || note.instrument === 'tomLow') {
            noteY = height * 0.62;
            noteColor = '#c084fc';
          }

          const radius = note.accent ? 13 : 11;

          // Note Circle with outer rim
          ctx.fillStyle = noteColor;
          ctx.beginPath();
          ctx.arc(noteX, noteY, radius, 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = note.accent ? 2 : 1;
          ctx.stroke();

          // Sticking Text (R / L / K)
          if (note.sticking) {
            ctx.fillStyle = '#030712';
            ctx.font = 'bold 10px JetBrains Mono, monospace';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(note.sticking, noteX, noteY);
          }

          // Accent indicator mark above note
          if (note.accent) {
            ctx.fillStyle = '#f59e0b';
            ctx.font = 'bold 12px sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText('>', noteX, noteY - 14);
          }
        }
      });

      // Update & Render Particle Sparks
      for (let i = particlesRef.current.length - 1; i >= 0; i--) {
        const p = particlesRef.current[i];
        p.x += p.vx;
        p.y += p.vy;
        p.alpha -= 0.035;

        if (p.alpha <= 0) {
          particlesRef.current.splice(i, 1);
          continue;
        }

        ctx.fillStyle = p.color;
        ctx.globalAlpha = p.alpha;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1.0;
      }

      // Receptors pulse if active
      if (curPlaying) {
        ctx.strokeStyle = 'rgba(245, 158, 11, 0.2)';
        ctx.lineWidth = 1;
        ctx.strokeRect(targetX - 16, 0, 32, height);
      }

      animId = requestAnimationFrame(render);
    };

    render();

    return () => {
      cancelAnimationFrame(animId);
    };
  }, []);

  return (
    <div className="relative w-full bg-slate-950 rounded-xl overflow-hidden border border-slate-800 shadow-2xl">
      <canvas
        ref={canvasRef}
        width={960}
        height={320}
        className="w-full h-56 sm:h-72 block select-none"
      />
    </div>
  );
};
