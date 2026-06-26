import React, { useState, useMemo } from "react";
import { Issue, IssueCategory, IssueSeverity, IssueStatus } from "../types";
import { formatDateTime } from "../lib/utils";
import { MessageSquare, ThumbsUp, ChevronRight, SlidersHorizontal, ArrowUpDown, Search, X } from "lucide-react";
import ImageViewerModal from "./ImageViewerModal";

interface IssueFeedProps {
  issues: Issue[];
  selectedIssueId?: string | null;
  onSelectIssue: (issue: Issue) => void;
}

type SortOption = "recency" | "severity" | "confirmations";

const SEVERITY_ORDER: Record<IssueSeverity, number> = {
  "Critical": 4,
  "High": 3,
  "Medium": 2,
  "Low": 1
};

const CATEGORIES: (IssueCategory | "All")[] = [
  "All",
  "Pothole",
  "Water Leakage",
  "Streetlight",
  "Waste Management",
  "Public Infrastructure",
  "Other"
];

const SEVERITY_BADGES: Record<string, string> = {
  "Low": "bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold px-2.5 py-0.5 rounded-full text-[10px] flex items-center gap-1 shrink-0",
  "Medium": "bg-yellow-50 text-amber-800 border border-yellow-200/80 font-bold px-2.5 py-0.5 rounded-full text-[10px] flex items-center gap-1 shrink-0",
  "High": "bg-orange-50/70 text-orange-700 border border-orange-200 font-bold px-2.5 py-0.5 rounded-full text-[10px] flex items-center gap-1 shrink-0",
  "Critical": "bg-rose-50 text-rose-700 border border-rose-200 font-extrabold px-2.5 py-0.5 rounded-full text-[10px] shadow-sm flex items-center gap-1 shrink-0 animate-pulse"
};

const STATUS_BADGES: Record<IssueStatus, string> = {
  "Reported": "bg-slate-100 text-slate-600 border border-slate-200 px-2.5 py-0.5 rounded-full text-[10px] font-bold flex items-center gap-1 shrink-0",
  "Verified": "bg-cyan-50 text-cyan-700 border border-cyan-200 px-2.5 py-0.5 rounded-full text-[10px] font-bold flex items-center gap-1 shrink-0",
  "In Progress": "bg-indigo-50 text-indigo-700 border border-indigo-200 px-2.5 py-0.5 rounded-full text-[10px] font-bold flex items-center gap-1 shrink-0",
  "Resolved": "bg-emerald-50 text-emerald-700 border border-emerald-200 px-2.5 py-0.5 rounded-full text-[10px] font-bold flex items-center gap-1 shadow-sm shrink-0"
};

export default function IssueFeed({
  issues,
  selectedIssueId,
  onSelectIssue
}: IssueFeedProps) {
  const [selectedCategory, setSelectedCategory] = useState<IssueCategory | "All">("All");
  const [sortBy, setSortBy] = useState<SortOption>("recency");
  const [searchQuery, setSearchQuery] = useState("");
  const [viewerOpen, setViewerOpen] = useState(false);
  const [viewerImage, setViewerImage] = useState("");
  const [viewerIssue, setViewerIssue] = useState<Issue | null>(null);

  const getSeverityIcon = (sev: string) => {
    switch(sev) {
      case "Critical": return "🔴";
      case "High": return "⚠️";
      case "Medium": return "⚡";
      default: return "✓";
    }
  };

  const getStatusIcon = (stat: IssueStatus) => {
    switch(stat) {
      case "Resolved": return "✅";
      case "In Progress": return "⚙️";
      case "Verified": return "🔵";
      default: return "⚪";
    }
  };

  // Filter and Sort issues
  const processedIssues = useMemo(() => {
    let result = [...issues];

    // Filter by Category
    if (selectedCategory !== "All") {
      result = result.filter((issue) => issue.category === selectedCategory);
    }

    // Filter by Search Query (title, description, category, status)
    if (searchQuery.trim() !== "") {
      const q = searchQuery.toLowerCase().trim();
      result = result.filter((issue) => {
        return (
          issue.title.toLowerCase().includes(q) ||
          issue.description.toLowerCase().includes(q) ||
          issue.category.toLowerCase().includes(q) ||
          issue.status.toLowerCase().includes(q)
        );
      });
    }

    // Sort
    result.sort((a, b) => {
      if (sortBy === "recency") {
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      }
      if (sortBy === "severity") {
        const aSeverity = SEVERITY_ORDER[a.severity] || 0;
        const bSeverity = SEVERITY_ORDER[b.severity] || 0;
        if (bSeverity !== aSeverity) {
          return bSeverity - aSeverity; // Highest severity first
        }
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(); // Fallback to new
      }
      if (sortBy === "confirmations") {
        const aConf = a.confirmations || 0;
        const bConf = b.confirmations || 0;
        if (bConf !== aConf) {
          return bConf - aConf; // Highest confirmations first
        }
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      }
      return 0;
    });

    return result;
  }, [issues, selectedCategory, sortBy, searchQuery]);

  return (
    <div className="space-y-4" id="issue-feed-container">
      
      {/* Search Bar */}
      <div className="relative bg-white border border-slate-200/80 rounded-2xl shadow-sm flex items-center p-1 hover:border-slate-300 focus-within:border-indigo-500 focus-within:ring-4 focus-within:ring-indigo-50/50 transition-all duration-300">
        <div className="pl-3.5 pr-2 text-slate-400">
          <Search className="w-4 h-4 text-slate-400" />
        </div>
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search reports by keyword, category, status, or location..."
          className="w-full py-2.5 text-xs text-slate-700 font-medium placeholder-slate-400 bg-transparent border-0 outline-none focus:ring-0"
        />
        {searchQuery && (
          <button
            onClick={() => setSearchQuery("")}
            className="p-1.5 hover:bg-slate-100 rounded-xl text-slate-400 hover:text-slate-600 mr-1.5 transition-colors cursor-pointer"
            title="Clear search"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Filters and Sorting header bar */}
      <div className="bg-white border border-slate-200/85 p-3.5 rounded-2xl flex flex-wrap gap-3 items-center justify-between shadow-sm">
        
        {/* Category Filters */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 max-w-full md:pb-0 scrollbar-none">
          <label htmlFor="category-filter-select" className="sr-only">Filter by Category</label>
          <select
            id="category-filter-select"
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value as IssueCategory | "All")}
            className="px-3.5 py-1.5 bg-white text-xs border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 font-bold text-slate-700 outline-none cursor-pointer hover:border-slate-300 transition-all"
          >
            {CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat === "All" ? "All Categories" : cat}
              </option>
            ))}
          </select>
        </div>

        {/* Sorting Dropdown */}
        <div className="flex items-center gap-2">
          <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />
          <label htmlFor="feed-sort-select" className="sr-only">Sort by</label>
          <select
            id="feed-sort-select"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortOption)}
            className="px-3.5 py-1.5 bg-white text-xs border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 font-bold text-slate-700 outline-none cursor-pointer hover:border-slate-300 transition-all"
          >
            <option value="recency">Sort: Newest First</option>
            <option value="severity">Sort: Highest Severity</option>
            <option value="confirmations">Sort: Highly Spotted</option>
          </select>
        </div>

      </div>

      {/* Feed List Items */}
      <div className="space-y-3.5 max-h-[580px] overflow-y-auto pr-1">
        {processedIssues.length > 0 ? (
          processedIssues.map((issue) => {
            const isSelected = selectedIssueId === issue.id;
            
            return (
              <div
                key={issue.id}
                onClick={() => onSelectIssue(issue)}
                className={`group bg-white border rounded-2xl p-5 flex gap-4 cursor-pointer hover:scale-[1.02] hover:shadow-xl hover:border-indigo-300 active:scale-[0.99] transition-all duration-300 ${
                  isSelected ? "border-indigo-500 ring-4 ring-indigo-50/50 bg-indigo-50/5" : "border-slate-200/80"
                }`}
                id={`feed-item-${issue.id}`}
              >
                {/* Photo Thumbnail */}
                <div 
                  className="w-24 h-24 md:w-28 md:h-28 rounded-xl overflow-hidden shrink-0 border border-slate-100 bg-slate-50 shadow-inner hover:scale-105 hover:ring-2 hover:ring-indigo-500 hover:ring-offset-2 transition-all duration-300 relative group/photo cursor-pointer"
                  onClick={(e) => {
                    e.stopPropagation(); // Prevent choosing item on feed list
                    setViewerImage(issue.photoUrl);
                    setViewerIssue(issue);
                    setViewerOpen(true);
                  }}
                  title="Click to inspect photo in full screen"
                >
                  <img src={issue.photoUrl} alt={issue.title} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" referrerPolicy="no-referrer" />
                  <div className="absolute inset-0 bg-indigo-950/40 opacity-0 group-hover/photo:opacity-100 transition-opacity flex items-center justify-center text-white text-[10px] font-extrabold uppercase tracking-wider backdrop-blur-[1px] gap-1">
                    <span>🔍</span>
                    <span>Zoom</span>
                  </div>
                </div>

                {/* Info Text */}
                <div className="flex-1 min-w-0 flex flex-col justify-between py-1">
                  <div className="space-y-2">
                    
                    {/* Badges line */}
                    <div className="flex flex-wrap items-center gap-1.5 text-[9px] font-bold uppercase tracking-wider">
                      <span className="text-indigo-700 bg-indigo-50 border border-indigo-100 px-2.5 py-0.5 rounded-full">
                        {issue.category}
                      </span>
                      <span className={SEVERITY_BADGES[issue.severity]}>
                        <span>{getSeverityIcon(issue.severity)}</span>
                        <span>{issue.severity}</span>
                      </span>
                      <span className={STATUS_BADGES[issue.status]}>
                        <span>{getStatusIcon(issue.status)}</span>
                        <span>{issue.status}</span>
                      </span>
                    </div>

                    <h3 className="text-sm font-bold text-slate-800 group-hover:text-indigo-600 transition-colors truncate" style={{ fontFamily: "var(--font-display, sans-serif)" }}>
                      {issue.title}
                    </h3>
                    
                    <p className="text-xs text-slate-500 line-clamp-2 leading-relaxed">
                      {issue.description}
                    </p>
                  </div>

                  {/* Foot metadata counts */}
                  <div className="flex items-center gap-4 text-[10px] text-slate-400 font-semibold pt-2">
                    <span className="flex items-center gap-1.5 text-slate-500 bg-slate-50 px-2.5 py-1 rounded-lg border border-slate-100">
                      <ThumbsUp className="w-3.5 h-3.5 text-indigo-500" />
                      <span>{issue.confirmations || 1} Spotted</span>
                    </span>

                    <span className="flex items-center gap-1.5 text-slate-500 bg-slate-50 px-2.5 py-1 rounded-lg border border-slate-100">
                      <MessageSquare className="w-3.5 h-3.5 text-slate-400" />
                      <span>{issue.comments?.length || 0} Comments</span>
                    </span>

                    <span className="ml-auto font-medium text-slate-400">
                      {formatDateTime(issue.createdAt)}
                    </span>
                  </div>

                </div>

                <div className="flex items-center self-stretch text-slate-300 group-hover:text-indigo-600 transition-colors pl-1 shrink-0">
                  <ChevronRight className="w-5 h-5 group-hover:translate-x-0.5 transition-transform" />
                </div>

              </div>
            );
          })
        ) : (
          <div className="border-2 border-dashed border-slate-200 rounded-2xl p-12 text-center text-slate-400 bg-white shadow-sm flex flex-col items-center justify-center gap-4 animate-fade-in">
            <div className="w-16 h-16 bg-indigo-50/50 text-indigo-600 rounded-full flex items-center justify-center text-2xl shadow-inner border border-indigo-100/50">
              🔍
            </div>
            <div className="space-y-1">
              <p className="font-bold text-sm text-slate-800">
                {searchQuery ? "No matching reports found" : "No active reports found"}
              </p>
              <p className="text-xs text-slate-400 max-w-xs mx-auto leading-relaxed">
                {searchQuery 
                  ? `We couldn't find any issues matching "${searchQuery}". Try refining your keywords or clearing the search.`
                  : "Everything looks clear in this category! Be the neighborhood champion and report any issues near you."
                }
              </p>
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="mt-2 text-xs font-bold text-indigo-600 hover:text-indigo-800 bg-indigo-50 hover:bg-indigo-100/80 px-3 py-1.5 rounded-xl border border-indigo-100 transition-all cursor-pointer inline-flex items-center gap-1"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Clear Search Query</span>
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Full-Screen High Resolution Image Inspector */}
      {viewerIssue && (
        <ImageViewerModal
          isOpen={viewerOpen}
          onClose={() => setViewerOpen(false)}
          imageUrl={viewerImage}
          title={viewerIssue.title}
          description={viewerIssue.description}
          category={viewerIssue.category}
          status={viewerIssue.status}
          badgeLabel="Problem Area"
        />
      )}

    </div>
  );
}
