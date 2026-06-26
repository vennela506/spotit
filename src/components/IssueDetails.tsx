import React, { useState } from "react";
import { Issue, IssueStatus, UserProfile } from "../types";
import { confirmExistingIssue, updateIssueStatusAndHistory, addComment } from "../lib/dbService";
import { formatDateTime } from "../lib/utils";
import ImageViewerModal from "./ImageViewerModal";
import { 
  ThumbsUp, 
  Clock, 
  MapPin, 
  User, 
  ChevronRight, 
  CheckCircle, 
  Send, 
  Camera, 
  Loader2, 
  MessageSquare,
  Sparkles,
  ExternalLink,
  ShieldAlert,
  Share2,
  Check
} from "lucide-react";

interface IssueDetailsProps {
  issue: Issue;
  userId: string;
  userProfile: UserProfile | null;
  onRefresh: () => void;
  onClose: () => void;
}

const STATUS_STEPS: { status: IssueStatus; label: string }[] = [
  { status: "Reported", label: "Reported" },
  { status: "Verified", label: "Verified" },
  { status: "In Progress", label: "In Progress" },
  { status: "Resolved", label: "Resolved" }
];

const SEVERITY_BADGES: Record<string, { bg: string; text: string; label: string }> = {
  "Low": { bg: "bg-emerald-50 text-emerald-700 border-emerald-200/80", text: "text-emerald-700", label: "Low Priority" },
  "Medium": { bg: "bg-yellow-50 text-yellow-800 border-yellow-250/70", text: "text-yellow-800", label: "Medium Severity" },
  "High": { bg: "bg-amber-50 text-amber-700 border-amber-200/80", text: "text-amber-700", label: "High Hazard" },
  "Critical": { bg: "bg-rose-50 text-rose-700 border-rose-200/80", text: "text-rose-700 animate-pulse", label: "Critical Hazard" }
};

export default function IssueDetails({
  issue,
  userId,
  userProfile,
  onRefresh,
  onClose
}: IssueDetailsProps) {
  const [commentText, setCommentText] = useState("");
  const [commenting, setCommenting] = useState(false);
  const [confirming, setConfirming] = useState(false);
  
  // Status update states
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [nextSelectedStatus, setNextSelectedStatus] = useState<IssueStatus | "">("");
  const [statusNotes, setStatusNotes] = useState("");
  const [afterPhoto, setAfterPhoto] = useState<string | null>(null);
  
  const [error, setError] = useState<string | null>(null);

  // Full-screen Image Viewer states
  const [viewerOpen, setViewerOpen] = useState(false);
  const [viewerImage, setViewerImage] = useState("");
  const [viewerBadge, setViewerBadge] = useState("");

  const [copied, setCopied] = useState(false);

  const handleShare = async () => {
    const shareData = {
      title: `SpotIt: ${issue.title}`,
      text: `Check out this civic hazard reported under ${issue.category}: "${issue.title}". Help confirm or track its resolution on SpotIt!`,
      url: `${window.location.origin}${window.location.pathname}?issueId=${issue.id}`,
    };

    if (navigator.share) {
      try {
        await navigator.share(shareData);
        return;
      } catch (err) {
        console.warn("Native share failed or dismissed, falling back to clipboard copy", err);
      }
    }

    // Clipboard copy fallback
    try {
      await navigator.clipboard.writeText(shareData.url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error("Failed to copy link:", err);
      setError("Failed to copy link to clipboard.");
    }
  };

  // Checks if user already upvoted
  const userHasConfirmed = issue.confirmedByUsers && issue.confirmedByUsers.includes(userId);

  // Upvote/Confirm handler
  const handleISpottedToo = async () => {
    if (userHasConfirmed || confirming) return;
    setConfirming(true);
    setError(null);
    try {
      await confirmExistingIssue(issue.id, userId);
      onRefresh();
    } catch (err: any) {
      console.error(err);
      setError(err.message || "Failed to upvote/confirm issue.");
    } finally {
      setConfirming(false);
    }
  };

  // Convert uploaded image for resolution "after" photo
  const handleAfterPhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === "string") {
          setAfterPhoto(reader.result);
        }
      };
      reader.readAsDataURL(file);
    }
  };

  // Status transition publisher
  const handleStatusUpdateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nextSelectedStatus) return;

    setUpdatingStatus(true);
    setError(null);

    try {
      await updateIssueStatusAndHistory(
        issue.id,
        userId,
        nextSelectedStatus,
        statusNotes.trim() || undefined,
        afterPhoto || undefined
      );
      // Reset forms
      setNextSelectedStatus("");
      setStatusNotes("");
      setAfterPhoto(null);
      onRefresh();
    } catch (err: any) {
      console.error(err);
      setError(err.message || "Failed to update status.");
    } finally {
      setUpdatingStatus(false);
    }
  };

  // Post comment
  const handleCommentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentText.trim() || commenting) return;

    setCommenting(true);
    setError(null);

    try {
      await addComment(
        issue.id,
        userId,
        userProfile?.displayName || "Citizen Spotter",
        commentText.trim()
      );
      setCommentText("");
      onRefresh();
    } catch (err: any) {
      console.error(err);
      setError("Failed to add update comment.");
    } finally {
      setCommenting(false);
    }
  };

  // Determine available statuses based on current pipeline to make it logical
  const getNextStatusOptions = (): IssueStatus[] => {
    const current = issue.status;
    if (current === "Reported") return ["Verified", "In Progress", "Resolved"];
    if (current === "Verified") return ["In Progress", "Resolved"];
    if (current === "In Progress") return ["Resolved"];
    return []; // Already resolved
  };

  return (
    <div className="bg-white rounded-2xl shadow-xl shadow-indigo-100/30 border border-slate-200/80 overflow-hidden animate-fade-in" id={`issue-detail-card-${issue.id}`}>
      
      {/* Top action bar */}
      <div className="bg-white border-b border-slate-200/80 px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-400">
          <span>SPOTIT DATA ID:</span>
          <span className="font-mono text-[10px] bg-slate-50 text-slate-600 px-1.5 py-0.5 rounded-md uppercase border border-slate-200">
            {issue.id.substring(0, 8)}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={handleShare}
            className={`text-xs font-bold transition-all duration-200 cursor-pointer border px-2.5 py-1 rounded-lg shadow-sm flex items-center gap-1.5 ${
              copied 
                ? "bg-emerald-50 border-emerald-300 text-emerald-700 animate-pulse" 
                : "bg-white border-slate-200 text-slate-600 hover:text-indigo-600 hover:border-indigo-200 hover:bg-indigo-50/20"
            }`}
            title="Share this civic issue"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-600" />
                <span>Copied Link!</span>
              </>
            ) : (
              <>
                <Share2 className="w-3.5 h-3.5 text-slate-500" />
                <span>Share Link</span>
              </>
            )}
          </button>
          <button
            onClick={onClose}
            className="text-xs font-bold text-slate-500 hover:text-slate-800 transition-colors cursor-pointer border border-slate-200 px-2.5 py-1 rounded-lg bg-white shadow-sm"
          >
            Close Detail
          </button>
        </div>
      </div>

      <div className="p-6 space-y-6">
        
        {/* Error notification */}
        {error && (
          <div className="p-4 bg-red-50 border border-red-100 rounded-xl text-xs text-red-800">
            {error}
          </div>
        )}

        {/* Title and Badge Line */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[10px] font-bold uppercase tracking-wider bg-indigo-50 text-indigo-700 border border-indigo-100/80 px-2.5 py-1 rounded-md">
              📁 {issue.category}
            </span>
            <span className={`text-[10px] font-bold uppercase tracking-wider border px-2.5 py-1 rounded-md ${SEVERITY_BADGES[issue.severity]?.bg}`}>
              ⚠️ {SEVERITY_BADGES[issue.severity]?.label}
            </span>
            {issue.confirmations >= 5 && (
              <span className="text-[10px] font-bold uppercase tracking-wider bg-emerald-55/10 border border-emerald-200/50 text-emerald-850 px-2.5 py-1 rounded-md flex items-center gap-1">
                🏆 Community Verified
              </span>
            )}
          </div>
          <h1 className="text-xl md:text-2xl font-bold tracking-tight text-slate-800" style={{ fontFamily: "var(--font-display, sans-serif)" }}>{issue.title}</h1>
        </div>

        {/* Dynamic Image Display: Before & After once resolved */}
        {issue.status === "Resolved" && issue.afterPhotoUrl ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Before (Reported Problem)</span>
              <div 
                className="aspect-video w-full rounded-2xl overflow-hidden border border-slate-150 bg-slate-50 hover:scale-[1.02] hover:ring-2 hover:ring-indigo-500 hover:ring-offset-2 hover:shadow-lg transition-all duration-300 relative group/before cursor-pointer"
                onClick={() => {
                  setViewerImage(issue.photoUrl);
                  setViewerBadge("Before (Reported Problem)");
                  setViewerOpen(true);
                }}
                title="Click to view full-screen original photo"
              >
                <img src={issue.photoUrl} alt="Before" className="w-full h-full object-cover group-hover/before:scale-105 transition-transform duration-500" referrerPolicy="no-referrer" />
                <div className="absolute inset-0 bg-indigo-950/40 opacity-0 group-hover/before:opacity-100 transition-opacity flex items-center justify-center text-white text-xs font-bold uppercase tracking-wider gap-1">
                  <span>🔍</span>
                  <span>Inspect Before</span>
                </div>
              </div>
            </div>
            <div className="space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-600">✓ After (Civic Solution)</span>
              <div 
                className="aspect-video w-full rounded-2xl overflow-hidden border-2 border-emerald-500 bg-emerald-50 hover:scale-[1.02] hover:ring-2 hover:ring-emerald-500 hover:ring-offset-2 hover:shadow-lg transition-all duration-300 relative group/after cursor-pointer"
                onClick={() => {
                  if (issue.afterPhotoUrl) {
                    setViewerImage(issue.afterPhotoUrl);
                    setViewerBadge("After (Civic Solution)");
                    setViewerOpen(true);
                  }
                }}
                title="Click to view full-screen solution photo"
              >
                <img src={issue.afterPhotoUrl} alt="After" className="w-full h-full object-cover group-hover/after:scale-105 transition-transform duration-500" referrerPolicy="no-referrer" />
                <div className="absolute inset-0 bg-emerald-950/40 opacity-0 group-hover/after:opacity-100 transition-opacity flex items-center justify-center text-white text-xs font-bold uppercase tracking-wider gap-1">
                  <span>🔍</span>
                  <span>Inspect After</span>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div 
            className="aspect-video w-full max-h-[360px] rounded-2xl overflow-hidden border border-slate-200/80 bg-slate-100 hover:scale-[1.01] hover:ring-2 hover:ring-indigo-500 hover:ring-offset-2 hover:shadow-lg transition-all duration-300 relative group/single cursor-pointer"
            onClick={() => {
              setViewerImage(issue.photoUrl);
              setViewerBadge("Reported Problem");
              setViewerOpen(true);
            }}
            title="Click to view full-screen photo"
          >
            <img src={issue.photoUrl} alt={issue.title} className="w-full h-full object-cover group-hover/single:scale-[1.03] transition-transform duration-500" referrerPolicy="no-referrer" />
            <div className="absolute inset-0 bg-indigo-950/40 opacity-0 group-hover/single:opacity-100 transition-opacity flex items-center justify-center text-white text-xs font-bold uppercase tracking-wider gap-1">
              <span>🔍</span>
              <span>Inspect Photo</span>
            </div>
          </div>
        )}

        {/* Pipeline Stepper Progress */}
        <div className="border border-slate-200/80 bg-slate-50/50 p-4 rounded-2xl">
          <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-4 text-center">Status Tracking Pipeline</h3>
          
          <div className="relative flex items-center justify-between max-w-lg mx-auto">
            {/* Stepper bar back */}
            <div className="absolute top-1/2 left-0 right-0 h-0.5 bg-slate-200 -translate-y-1/2 z-0" />
            
            {STATUS_STEPS.map((step, idx) => {
              const pipelineIndices = ["Reported", "Verified", "In Progress", "Resolved"];
              const currentActiveIdx = pipelineIndices.indexOf(issue.status);
              const stepIdx = pipelineIndices.indexOf(step.status);
              
              const isPast = stepIdx < currentActiveIdx;
              const isCurrent = stepIdx === currentActiveIdx;

              let circleStyle = "bg-slate-100 border-slate-200 text-slate-400";
              if (isPast) circleStyle = "bg-emerald-500 border-emerald-600 text-white shadow-sm";
              if (isCurrent) {
                if (step.status === "Reported") circleStyle = "bg-slate-500 border-slate-600 text-white scale-110 shadow-lg ring-4 ring-slate-100";
                else if (step.status === "Verified") circleStyle = "bg-blue-600 border-blue-700 text-white scale-110 shadow-lg ring-4 ring-blue-100";
                else if (step.status === "In Progress") circleStyle = "bg-indigo-600 border-indigo-700 text-white scale-110 shadow-lg ring-4 ring-indigo-100";
                else if (step.status === "Resolved") circleStyle = "bg-emerald-600 border-emerald-700 text-white scale-110 shadow-lg ring-4 ring-emerald-100";
              }

              return (
                <div key={step.status} className="flex flex-col items-center relative z-10">
                  <div className={`w-8 h-8 rounded-full border-2 flex items-center justify-center text-xs font-bold transition-all duration-300 ${circleStyle}`}>
                    {isPast ? "✓" : idx + 1}
                  </div>
                  <span className={`text-[10px] font-bold mt-2 tracking-tight ${isCurrent ? 'text-indigo-600 font-extrabold' : 'text-slate-500'}`}>
                    {step.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* AI severity reasoning & description */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          
          {/* Main facts */}
          <div className="md:col-span-2 space-y-4">
            <div className="space-y-1">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">Issue Details</h4>
              <p className="text-sm text-slate-600 leading-relaxed bg-slate-50 p-3 rounded-xl border border-slate-200">{issue.description}</p>
            </div>

            <div className="bg-indigo-50/50 border border-indigo-100/80 p-4 rounded-2xl flex gap-3">
              <Sparkles className="w-5 h-5 text-indigo-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h4 className="text-xs font-bold uppercase tracking-wider text-indigo-900">AI Severity Justification</h4>
                <p className="text-xs text-indigo-800 leading-normal">{issue.severityReason}</p>
              </div>
            </div>
          </div>

          {/* Quick info panel */}
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3.5 text-xs text-slate-500">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 border-b border-slate-200 pb-1.5">Reporting Metadata</h4>
            
            <div className="flex items-center gap-2">
              <MapPin className="w-4 h-4 text-slate-400 shrink-0" />
              <span className="truncate">Lat: {issue.lat.toFixed(5)}, Lng: {issue.lng.toFixed(5)}</span>
            </div>

            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-slate-400 shrink-0" />
              <span>Reported: {formatDateTime(issue.createdAt)}</span>
            </div>

            <div className="flex items-center gap-2">
              <User className="w-4 h-4 text-slate-400 shrink-0" />
              <span className="truncate">Spotted by: <strong>{issue.reportedByDisplayName || "Citizen Spotter"}</strong></span>
            </div>

            <div className="flex items-center gap-2 border-t border-slate-250 pt-2.5">
              <ThumbsUp className="w-4 h-4 text-indigo-500 shrink-0" />
              <span>Confirmations: <strong>{issue.confirmations || 1} Spotters</strong></span>
            </div>
          </div>
        </div>

        {/* Community Actions block: Upvote & Update Status */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 border-t border-slate-200 pt-6">
          
          {/* Action 1: Upvote button */}
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-5 flex flex-col justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-800">Spotted this too?</h3>
              <p className="text-xs text-slate-400 mt-1">Confirming this helps the community escalate its status and notifies city responders faster.</p>
            </div>
            
            <button
              onClick={handleISpottedToo}
              disabled={userHasConfirmed || confirming || issue.status === "Resolved"}
              className={`w-full mt-4 py-2.5 px-4 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer ${
                issue.status === "Resolved"
                  ? "bg-slate-100 text-slate-400 cursor-not-allowed border border-slate-200"
                  : userHasConfirmed
                  ? "bg-emerald-50 text-emerald-700 border border-emerald-250 shadow-sm"
                  : confirming
                  ? "bg-slate-100 text-slate-400 cursor-not-allowed border border-slate-200"
                  : "bg-indigo-600 hover:bg-indigo-700 text-white shadow-xl shadow-indigo-100/50 active:scale-[0.98]"
              }`}
            >
              {confirming ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Confirming...</span>
                </>
              ) : userHasConfirmed ? (
                <>
                  <CheckCircle className="w-4 h-4 text-emerald-600" />
                  <span>You spotted this too!</span>
                </>
              ) : issue.status === "Resolved" ? (
                <>
                  <span>Issue Already Resolved</span>
                </>
              ) : (
                <>
                  <ThumbsUp className="w-4 h-4" />
                  <span>I Spotted This Too</span>
                </>
              )}
            </button>
          </div>

          {/* Action 2: Update Status Pipeline */}
          {getNextStatusOptions().length > 0 ? (
            <form onSubmit={handleStatusUpdateSubmit} className="bg-slate-50 border border-slate-200 rounded-2xl p-5 space-y-3">
              <div>
                <h3 className="text-sm font-bold text-slate-800">Update Civic Progress</h3>
                <p className="text-xs text-slate-400 mt-0.5">Transition this issue along its resolution pipeline.</p>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="col-span-2">
                  <label htmlFor="next-status-select" className="sr-only">Select Next Status</label>
                  <select
                    id="next-status-select"
                    value={nextSelectedStatus}
                    onChange={(e) => setNextSelectedStatus(e.target.value as IssueStatus)}
                    className="w-full px-3 py-2.5 text-xs border border-slate-200 bg-white rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none transition-all cursor-pointer"
                  >
                    <option value="">-- Choose Next Status --</option>
                    {getNextStatusOptions().map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
                
                {nextSelectedStatus === "Resolved" && (
                  <div className="col-span-2 space-y-2 border-t border-slate-200 pt-2 animate-fade-in">
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Snap Solution Photo (Optional but Recommended)
                    </label>
                    
                    {afterPhoto ? (
                      <div className="relative aspect-video w-full rounded-xl overflow-hidden border border-slate-200 bg-slate-50 h-24">
                        <img src={afterPhoto} alt="Solution after" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                        <button
                          type="button"
                          onClick={() => setAfterPhoto(null)}
                          className="absolute top-1 right-1 bg-red-600 text-white p-1 rounded-full text-[9px] font-bold cursor-pointer"
                        >
                          Clear
                        </button>
                      </div>
                    ) : (
                      <div className="border border-dashed border-slate-200 rounded-xl p-3 text-center cursor-pointer hover:border-indigo-400 bg-white relative">
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleAfterPhotoChange}
                          className="absolute inset-0 opacity-0 cursor-pointer"
                        />
                        <div className="flex items-center justify-center gap-1.5 text-xs font-semibold text-slate-600">
                          <Camera className="w-4 h-4 text-slate-400" />
                          <span>Add "After" photo</span>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                <div className="col-span-2">
                  <label htmlFor="status-notes-input" className="sr-only">Status Update Notes</label>
                  <input
                    id="status-notes-input"
                    type="text"
                    placeholder="Brief notes (e.g., City crew arrived with repairs...)"
                    value={statusNotes}
                    onChange={(e) => setStatusNotes(e.target.value)}
                    className="w-full px-3 py-2.5 text-xs border border-slate-200 bg-white rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none transition-all"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={!nextSelectedStatus || updatingStatus}
                className={`w-full py-2.5 px-4 rounded-xl font-bold text-xs shadow-sm transition-all cursor-pointer ${
                  nextSelectedStatus && !updatingStatus
                    ? "bg-slate-800 hover:bg-slate-900 text-white active:scale-[0.98]"
                    : "bg-slate-200 text-slate-400 cursor-not-allowed"
                }`}
              >
                {updatingStatus ? "Updating..." : `Update to ${nextSelectedStatus || "Select Step"}`}
              </button>
            </form>
          ) : (
            <div className="bg-emerald-50/50 border border-dashed border-emerald-250 p-5 rounded-2xl flex flex-col items-center justify-center text-center">
              <div className="p-2 bg-emerald-500 text-white rounded-full">
                <CheckCircle className="w-5 h-5" />
              </div>
              <h3 className="text-xs font-bold text-emerald-950 mt-2 uppercase tracking-wide">Fully Fixed & Resolved</h3>
              <p className="text-[11px] text-emerald-800 leading-relaxed mt-1 max-w-xs">This community problem has been fixed! Thank you Spotters for making our neighborhood safer.</p>
            </div>
          )}
        </div>

        {/* Comment Update Feed */}
        <div className="border-t border-slate-200 pt-6 space-y-4">
          <h3 className="text-sm font-bold text-slate-800 flex items-center gap-1.5" style={{ fontFamily: "var(--font-display, sans-serif)" }}>
            <MessageSquare className="w-4 h-4 text-indigo-500" />
            <span>Community Updates ({issue.comments?.length || 0})</span>
          </h3>

          <div className="space-y-3 max-h-[220px] overflow-y-auto pr-2 divide-y divide-slate-100">
            {issue.comments && issue.comments.length > 0 ? (
              issue.comments.map((comment) => (
                <div key={comment.id} className="pt-3 text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-700">{comment.userDisplayName}</span>
                    <span className="text-[10px] text-slate-400">{formatDateTime(comment.createdAt)}</span>
                  </div>
                  <p className="text-slate-600 leading-normal bg-slate-50 p-2.5 rounded-xl">{comment.comment}</p>
                </div>
              ))
            ) : (
              <p className="text-xs text-slate-400 italic text-center py-4">No community discussion or contractor updates yet. Leave a note below!</p>
            )}
          </div>

          <form onSubmit={handleCommentSubmit} className="flex gap-2">
            <label htmlFor="add-comment-input" className="sr-only">Add community update comment</label>
            <input
              id="add-comment-input"
              type="text"
              placeholder="Post a progress update or question..."
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              className="flex-1 px-4 py-2.5 text-xs border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none transition-all bg-white"
            />
            <button
              type="submit"
              disabled={!commentText.trim() || commenting}
              className={`p-3 rounded-xl text-white shadow-sm transition-all cursor-pointer ${
                commentText.trim() && !commenting
                  ? "bg-indigo-600 hover:bg-indigo-700 active:scale-[0.98]"
                  : "bg-slate-200 text-slate-400 cursor-not-allowed"
              }`}
            >
              {commenting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
            </button>
          </form>
        </div>

        {/* Status history log detail */}
        <div className="border-t border-slate-200 pt-6 space-y-3">
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">Activity History Log</h4>
          <div className="space-y-3">
            {issue.statusHistory?.map((hist, idx) => (
              <div key={idx} className="flex gap-3 text-xs relative">
                {idx !== (issue.statusHistory?.length || 0) - 1 && (
                  <div className="absolute left-1.5 top-4 bottom-0 w-0.5 bg-slate-200" />
                )}
                <div className="w-3.5 h-3.5 rounded-full bg-slate-200 border-2 border-white flex items-center justify-center shrink-0 mt-0.5" />
                <div className="space-y-0.5 leading-snug">
                  <div>
                    <span className="font-bold text-slate-800">{hist.status}</span>
                    <span className="text-slate-400 ml-1.5">{formatDateTime(hist.timestamp)}</span>
                  </div>
                  {hist.notes && <p className="text-gray-500 text-[11px] font-semibold italic">"{hist.notes}"</p>}
                </div>
              </div>
            ))}
          </div>
        </div>

      </div>

      {/* Full Screen Image Viewer Modal */}
      <ImageViewerModal
        isOpen={viewerOpen}
        onClose={() => setViewerOpen(false)}
        imageUrl={viewerImage}
        title={issue.title}
        description={issue.description}
        category={issue.category}
        status={issue.status}
        badgeLabel={viewerBadge}
      />

    </div>
  );
}
