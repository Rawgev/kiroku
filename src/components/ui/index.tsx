'use client';

import { useState, ReactNode, CSSProperties } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { C, STATUS_COLORS, STATUS_LABELS } from '@/constants/colors';
import type { AniListMedia, WatchStatus } from '@/types';

// ── AnimeCard ──────────────────────────────────────────────
interface AnimeCardProps {
  media: AniListMedia;
  w?: number;
  h?: number;
  onAdd?: (m: AniListMedia) => void;
}

export function AnimeCard({ media, w, onAdd }: AnimeCardProps) {
  const router = useRouter();
  const navigate = (path: string) => router.push(path);
  const title = media.title.english || media.title.romaji;
  const score = media.averageScore ? (media.averageScore / 10).toFixed(1) : '—';
  const sub = media.nextAiringEpisode
    ? `Ep ${media.nextAiringEpisode.episode} airing`
    : media.episodes
      ? `${media.episodes} eps`
      : media.chapters
        ? `${media.chapters} ch`
        : media.status || '';

  const handleClick = () => navigate(`/${media.type === 'MANGA' ? 'manga' : 'anime'}/${media.id}`);

  return (
    <motion.div
      whileHover={{ y: -4 }}
      transition={{ duration: 0.18, ease: 'easeOut' }}
      style={w ? { width: w, flexShrink: 0 } : undefined}
      className={`group cursor-pointer ${w ? '' : 'w-full'}`}
      onClick={handleClick}
    >
      <div className="relative w-full aspect-[2/3] rounded-xl overflow-hidden bg-[#13161F] border border-[#F5F5F2]/10 group-hover:border-[#F5F5F2]/25 transition-colors duration-200">
        {(media.coverImage?.extraLarge || media.coverImage?.large) && (
          <img
            src={media.coverImage.extraLarge || media.coverImage.large}
            alt={title}
            loading="lazy"
            className="w-full h-full object-cover block transition-transform duration-300 ease-out group-hover:scale-[1.03]"
          />
        )}

        {/* Subtle rating badge */}
        <div className="absolute top-2 left-2 bg-[#0B0D12]/75 backdrop-blur-md border border-[#F5F5F2]/10 px-2 py-0.5 rounded-md text-[11px] font-bold text-[#F5F5F2] flex items-center gap-1">
          <span className="text-[#F59E0B]">★</span>
          <span>{score}</span>
        </div>

        {/* Restrained hover action */}
        {onAdd && (
          <div className="absolute inset-x-0 bottom-0 p-2.5 pt-10 bg-gradient-to-t from-[#0B0D12]/90 via-[#0B0D12]/40 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-200 flex items-end">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onAdd(media);
              }}
              className="w-full py-1.5 rounded-full bg-[#F5F5F2] hover:bg-[#38BDF8] text-[#0B0D12] text-[11.5px] font-bold border-none cursor-pointer transition-colors duration-150"
            >
              + Add to List
            </button>
          </div>
        )}
      </div>

      <p className="text-[13px] font-bold text-[#F5F5F2]/90 group-hover:text-[#F5F5F2] mt-2 mb-0.5 truncate transition-colors duration-150">
        {title}
      </p>
      <p className="text-[11.5px] text-[#F5F5F2]/55 m-0 truncate">{sub}</p>
    </motion.div>
  );
}

// ── SkeletonCard ───────────────────────────────────────────
export function SkeletonCard({ w }: { w?: number; h?: number }) {
  return (
    <div style={w ? { width: w, flexShrink: 0 } : undefined} className={w ? '' : 'w-full'}>
      <div className="w-full aspect-[2/3] rounded-xl bg-[#13161F] border border-[#F5F5F2]/6 animate-pulse" />
      <div className="h-3 mt-2 rounded bg-[#13161F] animate-pulse" />
      <div className="h-2.5 mt-1.5 w-3/5 rounded bg-[#13161F] animate-pulse" />
    </div>
  );
}

// ── StatusBadge ────────────────────────────────────────────
export function StatusBadge({ status }: { status: WatchStatus }) {
  return (
    <span
      style={{
        padding: '3px 10px',
        borderRadius: 999,
        fontSize: 11,
        fontWeight: 600,
        background: `${STATUS_COLORS[status]}22`,
        color: STATUS_COLORS[status],
        border: `1px solid ${STATUS_COLORS[status]}44`,
      }}
    >
      {STATUS_LABELS[status]}
    </span>
  );
}

// ── Modal ──────────────────────────────────────────────────
interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  width?: number;
}

export function Modal({ open, onClose, title, children, width = 480 }: ModalProps) {
  if (!open) return null;
  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(11, 13, 18, 0.78)',
        backdropFilter: 'blur(8px)',
        zIndex: 1000,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
      }}
      onClick={onClose}
    >
      <div
        style={{
          background: '#13161F',
          border: '1px solid rgba(245, 245, 242, 0.14)',
          borderRadius: 18,
          padding: 24,
          width: '100%',
          maxWidth: width,
          position: 'relative',
          maxHeight: 'calc(100vh - 48px)',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0 24px 64px rgba(0, 0, 0, 0.65)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 20,
            flexShrink: 0,
          }}
        >
          <h2 style={{ fontSize: 18, fontWeight: 700, color: '#F5F5F2', margin: 0 }}>{title}</h2>
          <button
            onClick={onClose}
            style={{
              background: 'rgba(245, 245, 242, 0.08)',
              border: 'none',
              borderRadius: 999,
              width: 30,
              height: 30,
              color: '#F5F5F2',
              fontSize: 14,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            ✕
          </button>
        </div>
        <div style={{ overflowY: 'auto', flex: 1, paddingRight: 4 }}>{children}</div>
      </div>
    </div>
  );
}

// ── ConfirmDeleteModal ─────────────────────────────────────
interface ConfirmDeleteModalProps {
  open: boolean;
  title?: string;
  message: string;
  detail?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  loading?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ConfirmDeleteModal({
  open,
  title = 'Delete this?',
  message,
  detail = 'This action cannot be undone.',
  confirmLabel = 'Delete',
  cancelLabel = 'Cancel',
  loading = false,
  onCancel,
  onConfirm,
}: ConfirmDeleteModalProps) {
  return (
    <Modal open={open} onClose={loading ? () => {} : onCancel} title={title} width={420}>
      <div style={{ display: 'flex', gap: 14, alignItems: 'flex-start' }}>
        <div
          style={{
            width: 42,
            height: 42,
            borderRadius: 12,
            flexShrink: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: `${C.danger}18`,
            border: `1px solid ${C.danger}35`,
            color: C.danger,
            fontSize: 22,
            fontWeight: 800,
          }}
        >
          !
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <p style={{ fontSize: 14, color: C.text, margin: 0, lineHeight: 1.55, fontWeight: 650 }}>
            {message}
          </p>
          <p style={{ fontSize: 12, color: C.muted, margin: '7px 0 0', lineHeight: 1.55 }}>
            {detail}
          </p>
        </div>
      </div>
      <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 24, flexWrap: 'wrap' }}>
        <button
          onClick={onCancel}
          disabled={loading}
          style={{
            padding: '9px 16px',
            background: 'transparent',
            border: `1px solid ${C.border}`,
            borderRadius: 999,
            color: C.muted,
            fontSize: 12,
            fontWeight: 700,
            cursor: loading ? 'not-allowed' : 'pointer',
            fontFamily: 'inherit',
            opacity: loading ? 0.6 : 1,
          }}
        >
          {cancelLabel}
        </button>
        <button
          onClick={onConfirm}
          disabled={loading}
          style={{
            padding: '9px 18px',
            background: C.danger,
            border: 'none',
            borderRadius: 999,
            color: '#fff',
            fontSize: 12,
            fontWeight: 800,
            cursor: loading ? 'not-allowed' : 'pointer',
            fontFamily: 'inherit',
            opacity: loading ? 0.7 : 1,
          }}
        >
          {loading ? 'Deleting...' : confirmLabel}
        </button>
      </div>
    </Modal>
  );
}

// ── SectionHeader ──────────────────────────────────────────
export function SectionHeader({
  title,
  subtitle,
  onViewAll,
}: {
  title: string;
  subtitle?: string;
  onViewAll?: () => void;
}) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
      <div>
        <h2 style={{ fontSize: 18, fontWeight: 700, color: C.text, margin: 0 }}>{title}</h2>
        {subtitle && <p style={{ fontSize: 12, color: C.muted, margin: '2px 0 0' }}>{subtitle}</p>}
      </div>
      {onViewAll && (
        <button
          onClick={onViewAll}
          style={{
            padding: '6px 14px',
            background: 'transparent',
            border: `1px solid ${C.border}`,
            borderRadius: 999,
            color: C.accent,
            fontSize: 12,
            fontWeight: 600,
            cursor: 'pointer',
            fontFamily: 'inherit',
          }}
        >
          explore all →
        </button>
      )}
    </div>
  );
}

// ── HScroll ────────────────────────────────────────────────
export function HScroll({ children }: { children: ReactNode }) {
  return (
    <div
      style={{
        display: 'flex',
        gap: 14,
        overflowX: 'auto',
        paddingBottom: 20,
        marginBottom: -12,
        scrollbarWidth: 'thin',
      }}
    >
      {children}
    </div>
  );
}

// ── StarRating ─────────────────────────────────────────────
export function StarRating({ value, onChange }: { value: number; onChange?: (v: number) => void }) {
  const [hov, setHov] = useState(0);
  return (
    <div style={{ display: 'flex', gap: 3 }}>
      {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
        <span
          key={n}
          onMouseEnter={() => setHov(n)}
          onMouseLeave={() => setHov(0)}
          onClick={() => onChange?.(n === value ? 0 : n)}
          style={{
            fontSize: 18,
            cursor: onChange ? 'pointer' : 'default',
            color: n <= (hov || value) ? C.warning : 'rgba(245, 245, 242, 0.2)',
            transition: 'color 0.1s',
          }}
        >
          ★
        </span>
      ))}
    </div>
  );
}

// ── Spinner ────────────────────────────────────────────────
export function Spinner({ size = 32 }: { size?: number }) {
  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: '50%',
        border: `3px solid ${C.border}`,
        borderTopColor: C.accent,
        animation: 'spin 0.7s linear infinite',
      }}
    />
  );
}

export * from './SpotlightHero';
