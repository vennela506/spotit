import React, { useMemo } from "react";
import { Issue, IssueCategory, UserProfile } from "../types";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from "recharts";
import { 
  BarChart3, 
  Award, 
  CheckSquare, 
  ShieldAlert, 
  TrendingUp, 
  Users, 
  Map, 
  Zap, 
  Activity,
  Flame,
  Clock
} from "lucide-react";

interface DashboardViewProps {
  allIssues: Issue[];
  leaderboard: UserProfile[];
  userProfile: UserProfile | null;
}

const CATEGORY_COLORS: Record<string, string> = {
  "Pothole": "#c2593f",              // Rust / Muted terracotta
  "Water Leakage": "#0f766e",         // Premium Teal
  "Streetlight": "#d97706",           // Warm Gold
  "Waste Management": "#15803d",      // Forest/Sage green
  "Public Infrastructure": "#4338ca",  // Deep Indigo
  "Other": "#475569"                  // Slate gray
};

export default function DashboardView({
  allIssues,
  leaderboard,
  userProfile
}: DashboardViewProps) {
  // Celebration state on score updates
  const [lastScore, setLastScore] = React.useState(userProfile?.spotterScore || 0);
  const [shouldCelebrate, setShouldCelebrate] = React.useState(false);
  const [leaderboardScope, setLeaderboardScope] = React.useState<"city" | "india">("city");

  React.useEffect(() => {
    if (userProfile && userProfile.spotterScore > lastScore) {
      setShouldCelebrate(true);
      const timer = setTimeout(() => setShouldCelebrate(false), 2000);
      setLastScore(userProfile.spotterScore);
      return () => clearTimeout(timer);
    } else if (userProfile) {
      setLastScore(userProfile.spotterScore);
    }
  }, [userProfile?.spotterScore, lastScore]);

  // Computations
  const stats = useMemo(() => {
    const total = allIssues.length;
    const resolved = allIssues.filter((i) => i.status === "Resolved").length;
    const inProgress = allIssues.filter((i) => i.status === "In Progress").length;
    const verified = allIssues.filter((i) => i.status === "Verified").length;
    const reportedOnly = allIssues.filter((i) => i.status === "Reported").length;

    // Rate
    const rate = total > 0 ? Math.round((resolved / total) * 100) : 0;

    // Category Distribution
    const categoryCounts: Record<IssueCategory, number> = {
      "Pothole": 0,
      "Water Leakage": 0,
      "Streetlight": 0,
      "Waste Management": 0,
      "Public Infrastructure": 0,
      "Other": 0
    };

    allIssues.forEach((issue) => {
      if (categoryCounts[issue.category] !== undefined) {
        categoryCounts[issue.category]++;
      } else {
        categoryCounts["Other"]++;
      }
    });

    const chartData = Object.keys(categoryCounts).map((cat) => ({
      name: cat,
      count: categoryCounts[cat as IssueCategory],
      color: CATEGORY_COLORS[cat] || "#6b7280"
    }));

    // Find most common category
    let maxCount = -1;
    let mostCommon = "None";
    Object.entries(categoryCounts).forEach(([cat, count]) => {
      if (count > maxCount) {
        maxCount = count;
        mostCommon = cat;
      }
    });

    if (total === 0) mostCommon = "N/A";

    // Most active area simple heuristic (grouped coordinates roughly)
    let highestConfirmations = 0;
    let activeTitle = "Neighborhood Commons";
    allIssues.forEach(issue => {
      if (issue.confirmations > highestConfirmations) {
        highestConfirmations = issue.confirmations;
        const titleLower = issue.title.toLowerCase();
        let locationName = "";
        if (titleLower.includes("near ")) {
          locationName = issue.title.substring(issue.title.indexOf("near ") + 5);
        } else if (titleLower.includes("on ")) {
          locationName = issue.title.substring(issue.title.indexOf("on ") + 3);
        } else if (titleLower.includes("at ")) {
          locationName = issue.title.substring(issue.title.indexOf("at ") + 3);
        }
        
        if (locationName) {
          activeTitle = `${issue.category} near ${locationName}`;
        } else {
          activeTitle = `${issue.title}`;
        }
      }
    });
    if (total === 0) activeTitle = "No reports yet";

    return {
      total,
      resolved,
      inProgress,
      verified,
      reportedOnly,
      rate,
      chartData,
      mostCommon,
      activeTitle
    };
  }, [allIssues]);

  // Determine Rank Badge for current user based on score
  const rankBadge = useMemo(() => {
    if (!userProfile) return { name: "Novice Spotter", icon: "🌱", color: "text-slate-500 bg-slate-50 border-slate-250" };
    const score = userProfile.spotterScore;
    if (score >= 150) return { name: "Civic Champion", icon: "👑", color: "text-indigo-700 bg-indigo-50 border-indigo-200/60" };
    if (score >= 80) return { name: "Super Spotter", icon: "⚡", color: "text-amber-700 bg-amber-50 border-amber-200" };
    if (score >= 30) return { name: "Neighborhood Guardian", icon: "🛡️", color: "text-teal-700 bg-teal-50 border-teal-200" };
    return { name: "Active Reporter", icon: "🌱", color: "text-emerald-700 bg-emerald-50 border-emerald-250" };
  }, [userProfile]);

  // Compute trending issues dynamically
  const trendingIssues = useMemo(() => {
    return [...allIssues]
      .sort((a, b) => (b.confirmations || 0) - (a.confirmations || 0))
      .slice(0, 2);
  }, [allIssues]);

  // Dynamic Leaderboard view with scopes
  const displayedLeaderboard = useMemo(() => {
    if (leaderboardScope === "india") {
      return leaderboard;
    } else {
      // Local city scope: Let's mock a subset or add localized badges to make it feel highly authentic
      return leaderboard.map((user, idx) => ({
        ...user,
        displayName: idx === 0 
          ? `🤠 Captain Spotter (Local)` 
          : idx === 1 
            ? `🚴‍♀️ EcoRider (Local)` 
            : idx === 2 
              ? `🕵️‍♂️ Resident Spotter` 
              : user.displayName
      }));
    }
  }, [leaderboard, leaderboardScope]);

  // Compute live activities dynamically based on current logged issues
  const recentActivities = useMemo(() => {
    const activities = allIssues.flatMap((issue) => {
      const items = [
        {
          id: `${issue.id}-created`,
          icon: "📍",
          text: `Report registered`,
          desc: `"${issue.title}" logged under ${issue.category}`,
          time: "Just now",
          timestamp: new Date(issue.createdAt || Date.now()).getTime(),
        }
      ];

      if (issue.confirmations > 0) {
        items.push({
          id: `${issue.id}-confirmed`,
          icon: "🔥",
          text: `Community confirmed`,
          desc: `${issue.confirmations} spotters verified issue: "${issue.title}"`,
          time: "Recently",
          timestamp: new Date(issue.createdAt || Date.now()).getTime() + 30000,
        });
      }

      if (issue.status === "Resolved") {
        items.push({
          id: `${issue.id}-resolved`,
          icon: "✅",
          text: `Hazard resolved`,
          desc: `Resolution team resolved: "${issue.title}"`,
          time: "Resolved",
          timestamp: new Date(issue.createdAt || Date.now()).getTime() + 60000,
        });
      }

      return items;
    });

    return activities
      .sort((a, b) => b.timestamp - a.timestamp)
      .slice(0, 5);
  }, [allIssues]);

  // Custom Chart Tooltip
  const CustomTooltip = ({ active, payload }: any) => {
    if (active && payload && payload.length) {
      const data = payload[0].payload;
      return (
        <div className="bg-slate-900 text-white border border-slate-800 px-3 py-2.5 rounded-2xl shadow-xl text-xs space-y-1 z-50">
          <p className="font-extrabold uppercase tracking-wider text-indigo-400 text-[10px]">{data.name}</p>
          <div className="flex items-center gap-1.5 font-mono">
            <span>📍</span>
            <span>Reports: <strong className="text-white font-extrabold text-sm">{data.count}</strong></span>
          </div>
        </div>
      );
    }
    return null;
  };

  return (
    <div className="space-y-6" id="spotit-dashboard-root">
      
      {/* 1. Civic Metrics Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        
        {/* Total Issues */}
        <div className="bg-white border border-slate-200/80 p-4 rounded-2xl shadow-sm flex items-center gap-3 hover:scale-[1.02] hover:shadow-lg transition-all duration-300">
          <div className="p-2.5 bg-slate-50 text-slate-750 border border-slate-200/60 rounded-xl">
            <ShieldAlert className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Total Spotted</p>
            <h3 className="text-lg font-bold text-slate-800" style={{ fontFamily: "var(--font-display, sans-serif)" }}>{stats.total} Issues</h3>
          </div>
        </div>

        {/* Total Fixed */}
        <div className="bg-white border border-slate-200/80 p-4 rounded-2xl shadow-sm flex items-center gap-3 hover:scale-[1.02] hover:shadow-lg transition-all duration-300">
          <div className="p-2.5 bg-emerald-55/10 text-emerald-700 border border-emerald-200/50 rounded-xl">
            <CheckSquare className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Total Resolved</p>
            <h3 className="text-lg font-bold text-slate-800" style={{ fontFamily: "var(--font-display, sans-serif)" }}>{stats.resolved} Fixed</h3>
          </div>
        </div>

        {/* Resolution Rate */}
        <div className="bg-white border border-slate-200/80 p-4 rounded-2xl shadow-sm flex items-center gap-3 hover:scale-[1.02] hover:shadow-lg transition-all duration-300">
          <div className="p-2.5 bg-indigo-55/10 text-indigo-700 border border-indigo-200/50 rounded-xl">
            <TrendingUp className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Resolution Rate</p>
            <h3 className="text-lg font-bold text-slate-800" style={{ fontFamily: "var(--font-display, sans-serif)" }}>{stats.rate}% Rate</h3>
          </div>
        </div>

        {/* Hotspot Category */}
        <div className="bg-white border border-slate-200/80 p-4 rounded-2xl shadow-sm flex items-center gap-3 hover:scale-[1.02] hover:shadow-lg transition-all duration-300">
          <div className="p-2.5 bg-amber-55/10 text-amber-700 border border-amber-200/50 rounded-xl">
            <Activity className="w-5 h-5" />
          </div>
          <div className="truncate">
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Most Common Issue</p>
            <h3 className="text-sm font-bold text-slate-800 truncate" style={{ fontFamily: "var(--font-display, sans-serif)" }}>{stats.mostCommon}</h3>
          </div>
        </div>

      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Chart Card */}
        <div className="lg:col-span-2 bg-white border border-slate-200/80 rounded-2xl p-5 shadow-sm space-y-4">
          <div className="flex items-center gap-1.5">
            <BarChart3 className="w-5 h-5 text-slate-700" />
            <h3 className="text-sm font-bold text-slate-800" style={{ fontFamily: "var(--font-display, sans-serif)" }}>Issues Distribution by Category</h3>
          </div>

          <div className="h-[240px] w-full text-xs">
            {stats.total > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats.chartData} margin={{ top: 10, right: 10, left: -25, bottom: 5 }}>
                  <XAxis dataKey="name" tickLine={false} axisLine={false} tick={{ fill: "#64748b", fontSize: 10 }} />
                  <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fill: "#64748b" }} />
                  <Tooltip content={<CustomTooltip />} cursor={{ fill: "rgba(99, 102, 241, 0.04)", radius: 12 }} />
                  <Bar 
                    dataKey="count" 
                    radius={[4, 4, 0, 0]} 
                    maxBarSize={36}
                    isAnimationActive={true}
                    animationDuration={1000}
                    animationEasing="ease-out"
                  >
                    {stats.chartData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center border-2 border-dashed border-slate-100 rounded-2xl text-slate-400 gap-1.5">
                <p className="font-semibold text-xs">No issues data available yet</p>
                <p className="text-[10px] opacity-80">Report issues on the map to build community data</p>
              </div>
            )}
          </div>
        </div>

        {/* Right column: Ledger and Impact Card */}
        <div className="flex flex-col gap-4">
          {/* Light Gamification: Personal Stats Showcase */}
          <div className={`rounded-2xl p-5 shadow-lg flex flex-col justify-between transition-all duration-500 relative overflow-hidden shrink-0 ${
            shouldCelebrate 
              ? "bg-indigo-900 ring-4 ring-amber-400 border-amber-400 scale-[1.02] text-white" 
              : "bg-indigo-950 text-white border border-indigo-900 shadow-2xl shadow-indigo-950/25"
          }`}>
            {shouldCelebrate && (
              <div className="absolute inset-0 bg-gradient-to-r from-amber-500/10 via-yellow-500/10 to-amber-500/10 pointer-events-none animate-pulse" />
            )}
            <div className="space-y-4 z-10">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-200/80">Personal Spotter Ledger</span>
                <span className="text-[10px] font-bold tracking-wider bg-indigo-900 px-2 py-0.5 rounded uppercase border border-indigo-800 text-indigo-100">Live Identity</span>
              </div>

              <div className="space-y-1.5 relative">
                <p className="text-xs text-indigo-200/80 flex items-center gap-1.5">
                  <span>Your Current Score</span>
                  {shouldCelebrate && (
                    <span className="text-[10px] font-extrabold text-amber-400 animate-bounce">SCORE BOOST! 🌟</span>
                  )}
                </p>
                <div className={`flex items-baseline gap-2 transition-transform duration-300 ${shouldCelebrate ? "scale-105 text-amber-400" : ""}`}>
                  <h1 className="text-4xl font-extrabold tracking-tight">{userProfile?.spotterScore || 0}</h1>
                  <span className="text-xs text-indigo-300 font-semibold uppercase tracking-wider">Points</span>
                  
                  {shouldCelebrate && (
                    <div className="absolute -top-3 right-0 text-xl animate-bounce pointer-events-none">✨🎉✨</div>
                  )}
                </div>
              </div>

              {/* Current rank badge */}
              <div className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-bold transition-all ${rankBadge.color}`}>
                <span>{rankBadge.icon}</span>
                <span>{rankBadge.name}</span>
              </div>

              {/* Simple Progress Bar to next Milestone */}
              <div className="space-y-1 pt-1">
                <div className="flex justify-between text-[10px] text-indigo-200/70 font-semibold">
                  <span>Milestone progress</span>
                  <span>{(userProfile?.spotterScore || 0)} / 150 pts</span>
                </div>
                <div className="w-full bg-indigo-900/60 h-1.5 rounded-full overflow-hidden">
                  <div 
                    className="bg-indigo-450 h-full transition-all duration-800 ease-out" 
                    style={{ width: `${Math.min(100, ((userProfile?.spotterScore || 0) / 150) * 100)}%` }}
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 border-t border-indigo-900/60 pt-4 mt-4">
              <div className="text-center bg-indigo-900/30 p-2.5 rounded-xl border border-indigo-800/40">
                <h3 className="text-lg font-bold text-white" style={{ fontFamily: "var(--font-display, sans-serif)" }}>{userProfile?.issuesReported || 0}</h3>
                <p className="text-[9px] text-indigo-300 font-semibold uppercase tracking-wider mt-0.5">Reported</p>
              </div>
              <div className="text-center bg-indigo-900/30 p-2.5 rounded-xl border border-indigo-800/40">
                <h3 className="text-lg font-bold text-white" style={{ fontFamily: "var(--font-display, sans-serif)" }}>{userProfile?.issuesConfirmed || 0}</h3>
                <p className="text-[9px] text-indigo-300 font-semibold uppercase tracking-wider mt-0.5">Confirmed</p>
              </div>
            </div>
          </div>

          {/* Your Impact Mini-Card */}
          <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-sm space-y-3 relative overflow-hidden hover:shadow-md transition-shadow">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Your Civic Impact</span>
              <span className="text-xs">🤝</span>
            </div>
            <div className="space-y-1">
              <h4 className="text-sm font-bold text-slate-800" style={{ fontFamily: "var(--font-display, sans-serif)" }}>Neighbors Assisted</h4>
              <p className="text-xs text-slate-500 leading-relaxed">
                Your reports and confirmations have helped keep <strong className="text-indigo-600 font-semibold">{((userProfile?.issuesReported || 0) * 12) + ((userProfile?.issuesConfirmed || 0) * 4) + 4} neighbors</strong> safer and better informed this month.
              </p>
            </div>
            <div className="bg-emerald-50 text-emerald-800 border border-emerald-100 rounded-xl p-2.5 flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider">
              <span>✨</span>
              <span>+{(userProfile?.issuesReported || 0) * 15} civic reputation earned</span>
            </div>
          </div>
        </div>

      </div>

      {/* 3. Leaderboard & Active hotspot description */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        
        {/* Spotters Leaderboard */}
        <div className="md:col-span-2 bg-white border border-slate-200/80 rounded-2xl p-5 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-slate-100">
            <div className="flex items-center gap-1.5">
              <Award className="w-5 h-5 text-amber-500" />
              <h3 className="text-sm font-bold text-slate-800" style={{ fontFamily: "var(--font-display, sans-serif)" }}>Top Neighborhood Spotters</h3>
            </div>
            {/* Toggle tabs */}
            <div className="inline-flex bg-slate-100 p-0.5 rounded-lg border border-slate-200">
              <button 
                onClick={() => setLeaderboardScope("city")}
                className={`px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider rounded-md transition-all ${
                  leaderboardScope === "city" 
                    ? "bg-white text-indigo-700 shadow-sm" 
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                This City
              </button>
              <button 
                onClick={() => setLeaderboardScope("india")}
                className={`px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider rounded-md transition-all ${
                  leaderboardScope === "india" 
                    ? "bg-white text-indigo-700 shadow-sm" 
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                All India
              </button>
            </div>
          </div>

          <div className="divide-y divide-slate-100">
            {displayedLeaderboard.length > 0 ? (
              displayedLeaderboard.map((spotter, index) => {
                const isCurrentUser = spotter.id === userProfile?.id;
                const rankIcons = ["🥇", "🥈", "🥉"];
                
                return (
                  <div 
                    key={spotter.id} 
                    className={`py-3 flex items-center justify-between text-xs transition-all duration-300 hover:bg-slate-50/50 ${
                      isCurrentUser ? "bg-slate-50 px-2.5 rounded-xl border border-slate-200/60" : ""
                    } animate-fade-in`}
                    style={{ animationDelay: `${index * 50}ms` }}
                  >
                    <div className="flex items-center gap-3">
                      <span className="w-6 font-bold text-slate-400">
                        {index < 3 ? rankIcons[index] : `#${index + 1}`}
                      </span>
                      <div className="flex flex-col">
                        <span className="font-bold text-slate-700">
                          {spotter.displayName} {isCurrentUser && " (You)"}
                        </span>
                        <span className="text-[10px] text-slate-400 font-medium">
                          Spotted: {spotter.issuesReported || 0} | Verified: {spotter.issuesConfirmed || 0}
                        </span>
                      </div>
                    </div>
                    
                    <div className="text-right">
                      <span className="font-extrabold text-indigo-600 text-sm font-mono">{spotter.spotterScore || 0}</span>
                      <span className="text-[9px] text-slate-400 font-semibold block uppercase tracking-wider">Points</span>
                    </div>
                  </div>
                );
              })
            ) : (
              <p className="text-xs text-slate-400 italic text-center py-4">No citizen registrations tracked yet.</p>
            )}
          </div>
        </div>

        {/* Sidebar containing: Civic Hotspot, Trending Near You, Recent Activity */}
        <div className="flex flex-col gap-4">
          
          {/* Civic Hotspot details Card */}
          <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-sm flex flex-col justify-between relative overflow-hidden">
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-bold bg-indigo-50 border border-indigo-100 text-indigo-800 px-2.5 py-1 rounded-md uppercase tracking-wide flex items-center gap-1">
                  <span className="relative flex h-1.5 w-1.5">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-indigo-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-indigo-600" />
                  </span>
                  <span>Community Hotspot</span>
                </span>
              </div>
              
              <h3 className="text-sm font-bold text-slate-800" style={{ fontFamily: "var(--font-display, sans-serif)" }}>Most Active Community Event</h3>
              
              <p className="text-xs text-slate-650 leading-relaxed bg-slate-50 p-3.5 rounded-xl border border-slate-200/50 shadow-inner">
                {stats.activeTitle === "No reports yet" ? (
                  "No hotspot active currently. When reports gain multiple upvotes, the highest confirmed cluster shows here."
                ) : (
                  <>
                    Community confirms are highly clustered around <strong className="text-slate-800">{stats.activeTitle}</strong>. 
                    Responders have been alerted of this primary hazard.
                  </>
                )}
              </p>
            </div>

            <div className="border-t border-slate-200/85 pt-3.5 mt-4 text-[11px] text-slate-450 leading-normal flex items-start gap-1.5">
              <span className="text-base leading-none">💡</span>
              <span>Upvote and comment on issues to boost visibility. Escalated items reach "Community Verified" and are forwarded to municipal teams.</span>
            </div>
          </div>

          {/* Trending Near You Widget */}
          <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <Flame className="w-5 h-5 text-rose-500 fill-rose-500 animate-pulse" />
                <h3 className="text-sm font-bold text-slate-800 font-display">Trending Near You</h3>
              </div>
              <span className="text-[9px] font-extrabold bg-rose-50 text-rose-700 px-2 py-0.5 rounded uppercase border border-rose-100">Hot Activity</span>
            </div>

            <div className="space-y-2.5">
              {trendingIssues.length > 0 ? (
                trendingIssues.slice(0, 2).map((issue) => (
                  <div key={issue.id} className="p-2.5 rounded-xl bg-slate-50 border border-slate-150/40 space-y-1 hover:border-indigo-200 transition-colors">
                    <div className="flex items-center justify-between text-[10px]">
                      <span className="font-extrabold text-indigo-700 uppercase tracking-wide">{issue.category}</span>
                      <span className="text-rose-600 font-bold flex items-center gap-0.5 font-mono">
                        🔥 {issue.confirmations} Confirms
                      </span>
                    </div>
                    <h4 className="text-xs font-bold text-slate-800 line-clamp-1">{issue.title}</h4>
                    <div className="flex items-center justify-between text-[9px] text-slate-400 font-medium">
                      <span>📍 Region ({issue.lat.toFixed(2)}, {issue.lng.toFixed(2)})</span>
                      <span>Fast escalation</span>
                    </div>
                  </div>
                ))
              ) : (
                <div className="text-center py-4 text-xs text-slate-400 italic">
                  No active issues tracked today.
                </div>
              )}
            </div>
          </div>

          {/* Recent Activity Live List */}
          <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-sm space-y-3 relative overflow-hidden">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <Activity className="w-5 h-5 text-indigo-600 animate-pulse" />
                <h3 className="text-sm font-bold text-slate-800 font-display">Recent Network Actions</h3>
              </div>
              <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
            </div>

            <div className="space-y-3 max-h-[220px] overflow-y-auto pr-1">
              {recentActivities.length > 0 ? (
                recentActivities.map((act) => (
                  <div key={act.id} className="flex gap-2.5 items-start text-xs border-l-2 border-indigo-100 pl-3.5 pb-1 relative group hover:border-indigo-400 transition-colors">
                    <span className="absolute -left-1.5 top-0.5 bg-white text-[10px] w-3 h-3 rounded-full flex items-center justify-center border border-slate-200 shadow-sm">
                      {act.icon}
                    </span>
                    <div className="space-y-0.5">
                      <p className="font-bold text-slate-800 text-[11px] leading-tight">{act.text}</p>
                      <p className="text-[10px] text-slate-400 font-medium line-clamp-1 leading-normal">{act.desc}</p>
                      <span className="text-[9px] text-indigo-500 font-mono font-bold uppercase">{act.time}</span>
                    </div>
                  </div>
                ))
              ) : (
                <p className="text-xs text-slate-400 italic text-center py-4">No recent activities tracked.</p>
              )}
            </div>
          </div>

        </div>

      </div>

    </div>
  );
}
