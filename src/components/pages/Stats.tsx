'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  RadarChart,
  Radar,
  PolarGrid,
  PolarAngleAxis,
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import {
  Film,
  Tv,
  Clock,
  BookOpen,
  FileText,
  Star,
  BarChart3,
  PieChart as PieChartIcon,
  Compass,
  Tag,
} from 'lucide-react';
import { getLibraryStats } from '@/api/backend';
import { useAuth } from '@/context/AuthContext';
import { Spinner } from '@/components/ui';
import { STATUS_COLORS } from '@/constants/colors';
import type { UserStats } from '@/types';

const COLORS = [
  '#38BDF8',
  '#10B981',
  '#F59E0B',
  '#EF4444',
  '#7DD3FC',
  '#EC4899',
  '#14B8A6',
  '#F97316',
];

function StatCard({
  label,
  value,
  color,
  icon,
}: {
  label: string;
  value: string | number;
  color: string;
  icon: ReactNode;
}) {
  return (
    <div className="bg-[#13161F]/80 backdrop-blur-md border border-[#F5F5F2]/10 rounded-2xl p-4 sm:p-5 flex items-center gap-3.5 transition-colors hover:border-[#F5F5F2]/20">
      <div
        className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0"
        style={{ backgroundColor: `${color}1A`, color }}
      >
        {icon}
      </div>
      <div className="min-w-0">
        <p
          className="text-xl sm:text-2xl font-extrabold tracking-tight truncate m-0"
          style={{ color }}
        >
          {value}
        </p>
        <p className="text-xs font-medium text-[#F5F5F2]/60 truncate mt-0.5 mb-0">
          {label}
        </p>
      </div>
    </div>
  );
}

function EmptyChartState({
  icon,
  message,
  showAction = false,
}: {
  icon: ReactNode;
  message: string;
  showAction?: boolean;
}) {
  return (
    <div className="h-[200px] flex flex-col items-center justify-center text-center px-4">
      <div className="w-11 h-11 rounded-xl bg-[#F5F5F2]/5 border border-[#F5F5F2]/10 flex items-center justify-center text-[#F5F5F2]/40 mb-3">
        {icon}
      </div>
      <p className="text-sm font-medium text-[#F5F5F2]/60 mb-3">{message}</p>
      {showAction && (
        <Link
          href="/search"
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#38BDF8]/15 border border-[#38BDF8]/30 text-[#38BDF8] text-xs font-semibold hover:bg-[#38BDF8]/25 transition-colors"
        >
          <Compass size={14} />
          Discover Titles
        </Link>
      )}
    </div>
  );
}

export default function Stats() {
  const router = useRouter();
  const navigate = (path: string) => router.push(path);
  const { user } = useAuth();
  const [stats, setStats] = useState<UserStats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) {
      navigate('/login');
      return;
    }
    getLibraryStats()
      .then(setStats)
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [user]);

  if (!user) return null;

  if (loading) {
    return (
      <div className="flex justify-center items-center py-24">
        <Spinner size={44} />
      </div>
    );
  }

  if (!stats) {
    return (
      <div className="w-full py-16 text-center bg-[#13161F]/80 border border-[#F5F5F2]/10 rounded-2xl">
        <p className="text-sm text-[#F5F5F2]/68 mb-4">
          No stats yet. Start tracking anime or manga to see your breakdown!
        </p>
        <Link
          href="/search"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#38BDF8] text-[#0B0D12] text-sm font-bold hover:bg-[#7DD3FC] transition-colors"
        >
          <Compass size={16} />
          Discover Titles
        </Link>
      </div>
    );
  }

  const genreData = Object.entries(stats.genreDistribution).map(([name, val]) => ({
    name,
    val,
  }));
  const scoreData = Object.entries(stats.scoreDistribution).map(([name, val]) => ({
    name,
    val,
  }));
  const statusData = Object.entries(stats.statusDistribution).map(([name, val]) => ({
    name,
    val,
  }));
  const radarData = genreData.slice(0, 8).map((g) => ({
    subject: g.name,
    count: g.val,
  }));

  const chartStyle = { background: 'transparent' };
  const tooltip = {
    contentStyle: {
      background: '#13161F',
      border: '1px solid rgba(245, 245, 242, 0.12)',
      borderRadius: 10,
      fontSize: 12,
      color: '#F5F5F2',
    },
    itemStyle: { color: '#F5F5F2' },
    labelStyle: { color: 'rgba(245, 245, 242, 0.68)' },
  };

  return (
    <div className="w-full space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#F5F5F2] m-0">
          My Statistics
        </h1>
        <p className="text-sm text-[#F5F5F2]/65 mt-1 mb-0">
          Your watch time, reading progress, and rating breakdown.
        </p>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
        <StatCard
          label="Anime Watched"
          value={stats.animeWatched}
          color="#38BDF8"
          icon={<Film size={20} />}
        />
        <StatCard
          label="Episodes Watched"
          value={stats.episodesWatched.toLocaleString()}
          color="#10B981"
          icon={<Tv size={20} />}
        />
        <StatCard
          label="Hours Watched"
          value={stats.hoursWatched.toLocaleString()}
          color="#F59E0B"
          icon={<Clock size={20} />}
        />
        <StatCard
          label="Manga Read"
          value={stats.mangaRead}
          color="#60A5FA"
          icon={<BookOpen size={20} />}
        />
        <StatCard
          label="Chapters Read"
          value={stats.chaptersRead.toLocaleString()}
          color="#EC4899"
          icon={<FileText size={20} />}
        />
        <StatCard
          label="Avg Score"
          value={`${stats.avgScore}/10`}
          color="#F59E0B"
          icon={<Star size={20} />}
        />
      </div>

      {/* Top row charts */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Score Distribution */}
        <div className="bg-[#13161F]/80 backdrop-blur-md border border-[#F5F5F2]/10 rounded-2xl p-5">
          <h3 className="text-sm sm:text-base font-bold text-[#F5F5F2] mb-4 mt-0">
            Score Distribution
          </h3>
          {scoreData.length > 0 ? (
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={scoreData} style={chartStyle}>
                <XAxis
                  dataKey="name"
                  tick={{ fill: 'rgba(245, 245, 242, 0.55)', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: 'rgba(245, 245, 242, 0.55)', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip {...tooltip} />
                <Bar dataKey="val" fill="#38BDF8" radius={[6, 6, 0, 0]} name="Count" />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <EmptyChartState
              icon={<BarChart3 size={20} />}
              message="No scored entries yet"
              showAction
            />
          )}
        </div>

        {/* Status Pie */}
        <div className="bg-[#13161F]/80 backdrop-blur-md border border-[#F5F5F2]/10 rounded-2xl p-5">
          <h3 className="text-sm sm:text-base font-bold text-[#F5F5F2] mb-4 mt-0">
            Library Status
          </h3>
          {statusData.length > 0 ? (
            <ResponsiveContainer width="100%" height={200}>
              <PieChart style={chartStyle} margin={{ top: 12, bottom: 12, left: 16, right: 16 }}>
                <Pie
                  data={statusData}
                  dataKey="val"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={42}
                  outerRadius={65}
                  paddingAngle={3}
                  labelLine={false}
                  label={({ cx, cy, midAngle, outerRadius: or, percent, name }) => {
                    const RADIAN = Math.PI / 180;
                    const radius = or + 12;
                    const x = cx + radius * Math.cos(-midAngle * RADIAN);
                    const y = cy + radius * Math.sin(-midAngle * RADIAN);
                    const textAnchor = x > cx ? 'start' : 'end';
                    const labelName = String(name).replace(/_/g, ' ');
                    return (
                      <text
                        x={x}
                        y={y}
                        fill="#F5F5F2"
                        textAnchor={textAnchor}
                        dominantBaseline="central"
                        style={{ fontSize: 10, fontWeight: 700 }}
                      >
                        {`${labelName} ${(percent * 100).toFixed(0)}%`}
                      </text>
                    );
                  }}
                >
                  {statusData.map((entry, i) => (
                    <Cell
                      key={i}
                      fill={STATUS_COLORS[entry.name] || COLORS[i % COLORS.length]}
                    />
                  ))}
                </Pie>
                <Tooltip {...tooltip} />
              </PieChart>
            </ResponsiveContainer>
          ) : (
            <EmptyChartState
              icon={<PieChartIcon size={20} />}
              message="Your library is empty"
              showAction
            />
          )}
        </div>
      </div>

      {/* Bottom row charts */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Genre Radar */}
        <div className="bg-[#13161F]/80 backdrop-blur-md border border-[#F5F5F2]/10 rounded-2xl p-5">
          <h3 className="text-sm sm:text-base font-bold text-[#F5F5F2] mb-4 mt-0">
            Genre Profile
          </h3>
          {radarData.length > 0 ? (
            <ResponsiveContainer width="100%" height={240}>
              <RadarChart data={radarData} style={chartStyle}>
                <PolarGrid stroke="rgba(245, 245, 242, 0.1)" />
                <PolarAngleAxis
                  dataKey="subject"
                  tick={{ fill: 'rgba(245, 245, 242, 0.6)', fontSize: 10 }}
                />
                <Radar
                  name="Count"
                  dataKey="count"
                  stroke="#38BDF8"
                  fill="#38BDF8"
                  fillOpacity={0.28}
                />
              </RadarChart>
            </ResponsiveContainer>
          ) : (
            <EmptyChartState
              icon={<Compass size={20} />}
              message="No genre data yet"
            />
          )}
        </div>

        {/* Top Genres Bar */}
        <div className="bg-[#13161F]/80 backdrop-blur-md border border-[#F5F5F2]/10 rounded-2xl p-5">
          <h3 className="text-sm sm:text-base font-bold text-[#F5F5F2] mb-4 mt-0">
            Top Genres
          </h3>
          {genreData.length > 0 ? (
            <div className="flex flex-col gap-2.5">
              {genreData.slice(0, 8).map((g, i) => {
                const max = genreData[0]?.val || 1;
                const pct = Math.round((g.val / max) * 100);
                return (
                  <div key={g.name}>
                    <div className="flex justify-between items-center mb-1">
                      <span className="text-xs font-medium text-[#F5F5F2]/90">
                        {g.name}
                      </span>
                      <span className="text-[11px] font-semibold text-[#F5F5F2]/55">
                        {g.val}
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[#F5F5F2]/10 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${pct}%`,
                          backgroundColor: COLORS[i % COLORS.length],
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <EmptyChartState
              icon={<Tag size={20} />}
              message="No genre data yet"
            />
          )}
        </div>
      </div>
    </div>
  );
}
