import React, { useState, useEffect } from "react";
import { Issue, IssueCategory, IssueSeverity, UserProfile } from "../types";
import { reportIssue } from "../lib/dbService";
import { findNearbyDuplicates, formatDateTime } from "../lib/utils";
import MapComponent from "./MapComponent";
import { Camera, Upload, Loader2, AlertTriangle, Check, ArrowRight, ShieldAlert } from "lucide-react";

interface ReportIssueFormProps {
  userId: string;
  userProfile: UserProfile | null;
  allIssues: Issue[];
  onSuccess: () => void;
  onCancel: () => void;
  onSelectExistingIssue: (issueId: string) => void;
}

const CATEGORIES: IssueCategory[] = [
  "Pothole",
  "Water Leakage",
  "Streetlight",
  "Waste Management",
  "Public Infrastructure",
  "Other"
];

const SEVERITIES: IssueSeverity[] = ["Low", "Medium", "High", "Critical"];

export default function ReportIssueForm({
  userId,
  userProfile,
  allIssues,
  onSuccess,
  onCancel,
  onSelectExistingIssue
}: ReportIssueFormProps) {
  // Phase 1: Upload and optional note
  const [image, setImage] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Phase 2: Edit AI-detected values
  const [aiAnalysisReceived, setAiAnalysisReceived] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<IssueCategory>("Other");
  const [severity, setSeverity] = useState<IssueSeverity>("Medium");
  const [severityReason, setSeverityReason] = useState("");

  // Location fields
  const [lat, setLat] = useState<number>(22.3511);
  const [lng, setLng] = useState<number>(78.6677);
  const [locating, setLocating] = useState(false);
  const [locationAcquired, setLocationAcquired] = useState(false);

  // Duplicates list
  const [nearbyDuplicates, setNearbyDuplicates] = useState<Issue[]>([]);
  const [bypassDuplicate, setBypassDuplicate] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Added custom scanner, success, and stagger states
  const [analyzingText, setAnalyzingText] = useState("Initializing SpotIt scanner...");
  const [showSuccessOverlay, setShowSuccessOverlay] = useState(false);
  const [staggerIndex, setStaggerIndex] = useState(0);

  // Cycle scanning messages
  useEffect(() => {
    if (!analyzing) return;
    const phrases = [
      "Clarifying photo brightness...",
      "Analyzing object contours...",
      "Identifying civic category...",
      "Estimating severity metrics...",
      "Matching regional safety guidelines...",
      "Almost done, compiling suggestions..."
    ];
    let i = 0;
    const interval = setInterval(() => {
      setAnalyzingText(phrases[i % phrases.length]);
      i++;
    }, 1200);
    return () => clearInterval(interval);
  }, [analyzing]);

  // Stagger reveal on AI load
  useEffect(() => {
    if (aiAnalysisReceived) {
      setStaggerIndex(0);
      const t1 = setTimeout(() => setStaggerIndex(1), 80);
      const t2 = setTimeout(() => setStaggerIndex(2), 200);
      const t3 = setTimeout(() => setStaggerIndex(3), 320);
      return () => {
        clearTimeout(t1);
        clearTimeout(t2);
        clearTimeout(t3);
      };
    }
  }, [aiAnalysisReceived]);

  // Trigger browser geolocation
  useEffect(() => {
    acquireLocation();
  }, []);

  const acquireLocation = () => {
    setLocating(true);
    if (!navigator.geolocation) {
      setError("Geolocation is not supported by your browser.");
      setLocating(false);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLat(position.coords.latitude);
        setLng(position.coords.longitude);
        setLocationAcquired(true);
        setLocating(false);
      },
      (err) => {
        console.warn("Geolocation permission denied, falling back to default map coordinates.", err);
        setLocating(false);
        // Location remains at fallback default, user can refine on map
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  // Run duplicate check whenever lat/lng updates
  useEffect(() => {
    if (lat && lng && allIssues.length > 0) {
      const duplicates = findNearbyDuplicates(lat, lng, allIssues, 100);
      setNearbyDuplicates(duplicates);
    }
  }, [lat, lng, allIssues]);

  // Handle Drag & Drop / File Select
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      processImageFile(file);
    }
  };

  const processImageFile = (file: File) => {
    if (!file.type.startsWith("image/")) {
      setError("Please select a valid image file.");
      return;
    }
    setError(null);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setImage(reader.result);
      }
    };
    reader.onerror = () => {
      setError("Failed to read image file.");
    };
    reader.readAsDataURL(file);
  };

  // Submit to backend for Gemini Analysis
  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!image) {
      setError("Please capture or upload an image first.");
      return;
    }

    setAnalyzing(true);
    setError(null);

    try {
      const res = await fetch("/api/analyze-issue", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ image, note })
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Failed to analyze image");
      }

      // Pre-fill fields with AI generated results
      setTitle(data.title || "Reported Issue");
      setDescription(data.description || "");
      setCategory((CATEGORIES.includes(data.category) ? data.category : "Other") as IssueCategory);
      setSeverity((SEVERITIES.includes(data.severity) ? data.severity : "Medium") as IssueSeverity);
      setSeverityReason(data.severityReason || "Detected via visual report.");
      setAiAnalysisReceived(true);
    } catch (err: any) {
      console.error(err);
      setError("AI analysis encountered an issue. Please fill in the details manually below.");
      // Fallback: Show empty editable form so user is never blocked
      setTitle("");
      setDescription(note || "");
      setCategory("Other");
      setSeverity("Medium");
      setSeverityReason("Manual assessment.");
      setAiAnalysisReceived(true);
    } finally {
      setAnalyzing(false);
    }
  };

  // Handle final report publication
  const handlePublish = async () => {
    if (!image) return;
    if (!title.trim() || !description.trim()) {
      setError("Title and description are required.");
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      await reportIssue({
        title: title.trim(),
        description: description.trim(),
        category,
        severity,
        severityReason,
        photoUrl: image,
        lat,
        lng,
        reportedBy: userId,
        reportedByDisplayName: userProfile?.displayName || "Citizen Spotter"
      });
      // Trigger the satisfying success overlay instead of jumping instantly
      setShowSuccessOverlay(true);
      setTimeout(() => {
        onSuccess();
      }, 1800);
    } catch (err: any) {
      console.error(err);
      setError(err.message || "Failed to publish report to SpotIt. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  if (showSuccessOverlay) {
    return (
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 p-12 text-center flex flex-col items-center justify-center min-h-[420px] animate-fade-in">
        <div className="w-24 h-24 bg-emerald-50 text-emerald-600 rounded-full flex items-center justify-center text-4xl shadow-inner border border-emerald-100/60 relative animate-bounce">
          <div className="absolute inset-0 rounded-full bg-emerald-500/10 animate-ping" />
          🏆
        </div>
        <h2 className="text-2xl font-extrabold text-slate-800 tracking-tight mt-6" style={{ fontFamily: "var(--font-display, sans-serif)" }}>Spot Registered!</h2>
        <p className="text-sm text-slate-500 mt-2 max-w-sm leading-relaxed">
          Your contribution has been logged securely to the municipal network map. Your Spotter Score is on its way up! 🚀
        </p>
        <div className="mt-8 flex items-center gap-2 px-4 py-2 bg-emerald-50 rounded-full border border-emerald-100 text-[10px] text-emerald-800 font-bold uppercase tracking-wider">
          <span>+15 civic reputation score</span>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-2xl shadow-xl shadow-slate-100/80 border border-slate-200/85 max-w-4xl mx-auto overflow-hidden animate-fade-in" id="report-issue-form-container">
      {/* Header */}
      <div className="bg-white border-b border-slate-200/80 px-6 py-5 flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold tracking-tight text-slate-800" style={{ fontFamily: "var(--font-display, sans-serif)" }}>Report a Local Problem</h2>
          <p className="text-xs text-slate-400 font-semibold">Spot it. Report it. Let's fix it collaboratively.</p>
        </div>
        <button 
          onClick={onCancel}
          className="text-slate-500 hover:text-slate-800 transition-all text-xs font-bold border border-slate-200/80 px-3.5 py-2 rounded-xl bg-white shadow-sm hover:shadow active:scale-[0.98] cursor-pointer"
        >
          Cancel
        </button>
      </div>

      <div className="p-6">
        {error && (
          <div className="mb-4 p-4 bg-amber-50 border border-amber-200 rounded-xl text-sm text-amber-800 flex items-start gap-2 animate-shake">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Notice</p>
              <p className="text-xs mt-0.5 opacity-90">{error}</p>
            </div>
          </div>
        )}

        {/* Phase 1: Upload Photo and Optional Note */}
        {!aiAnalysisReceived && (
          <form onSubmit={handleAnalyze} className="space-y-6">
            <div className="space-y-2">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500">1. Take or Upload a Photo</label>
              
              {analyzing ? (
                <div className="relative aspect-video w-full rounded-2xl overflow-hidden border border-slate-200 bg-slate-950 flex items-center justify-center shadow-lg">
                  <img src={image || undefined} alt="Scanning preview" className="w-full h-full object-cover opacity-40 filter blur-[1px]" />
                  <div className="absolute inset-x-0 h-1.5 bg-gradient-to-r from-transparent via-indigo-400 to-transparent shadow-[0_0_15px_rgba(99,102,241,1)] animate-scan" />
                  <div className="absolute inset-0 bg-indigo-950/25 mix-blend-overlay" />
                  <div className="absolute bottom-6 left-1/2 -translate-x-1/2 bg-slate-900/90 border border-slate-800 text-white px-5 py-2.5 rounded-full text-xs font-semibold shadow-2xl backdrop-blur-md flex items-center gap-2.5 min-w-[280px] justify-center tracking-wide">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-400" />
                    <span className="animate-pulse">{analyzingText}</span>
                  </div>
                </div>
              ) : image ? (
                <div className="relative aspect-video w-full rounded-2xl overflow-hidden border border-slate-200 bg-slate-50 shadow-md">
                  <img src={image} alt="Problem spotted" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                  <button
                    type="button"
                    onClick={() => setImage(null)}
                    className="absolute top-3 right-3 bg-red-650/90 hover:bg-red-700 text-white p-2 rounded-full text-xs font-semibold shadow-md transition-colors backdrop-blur-sm cursor-pointer"
                  >
                    Remove Photo
                  </button>
                </div>
              ) : (
                <div className="border-2 border-dashed border-slate-200 rounded-2xl hover:border-indigo-400 transition-colors bg-slate-50/50 p-8 flex flex-col items-center justify-center text-center cursor-pointer min-h-[220px] relative">
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={handleFileChange}
                    className="absolute inset-0 opacity-0 cursor-pointer w-full h-full animate-fade-in"
                    id="camera-photo-upload-input"
                  />
                  <div className="p-3 bg-indigo-50 text-indigo-600 rounded-full mb-3">
                    <Camera className="w-6 h-6" />
                  </div>
                  <p className="text-sm font-semibold text-slate-700">Click to Snap Photo or Browse</p>
                  <p className="text-xs text-slate-400 mt-1 max-w-xs">Use camera to capture potholes, streetlights, or trash pile in real time</p>
                </div>
              )}
            </div>

            <div className="space-y-2">
              <label htmlFor="user-note-input" className="block text-xs font-bold uppercase tracking-wider text-slate-500">
                2. Describe what you see (Optional)
              </label>
              <textarea
                id="user-note-input"
                rows={3}
                placeholder="e.g. Broken water valve causing street flood next to Elm St park entrance..."
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="w-full px-4 py-3 text-sm border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none transition-all placeholder:text-slate-400 bg-[#F8FAFC]"
              />
            </div>

            {/* AI Analyzer Action */}
            <div className="pt-2">
              <button
                type="submit"
                disabled={!image || analyzing}
                className={`w-full py-3 px-6 rounded-xl text-white font-bold text-sm flex items-center justify-center gap-2 shadow-lg transition-all cursor-pointer ${
                  image && !analyzing
                    ? "bg-indigo-600 hover:bg-indigo-700 shadow-indigo-100/50 transform active:scale-[0.98]"
                    : "bg-slate-200 text-slate-400 cursor-not-allowed shadow-none"
                }`}
              >
                <span>Submit to SpotIt AI</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </form>
        )}

        {/* Phase 2: Edit AI-detected values and lock Location */}
        {aiAnalysisReceived && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              
              {/* Left Column: AI-suggested Fields */}
              <div className="space-y-4">
                <div className="bg-emerald-50 border border-emerald-100 rounded-xl p-3.5 flex items-center gap-2 shadow-sm animate-fade-in">
                  <div className="bg-emerald-500 text-white p-1 rounded-full flex items-center justify-center">
                    <Check className="w-3.5 h-3.5" />
                  </div>
                  <span className="text-xs text-emerald-800 font-semibold">Gemini AI successfully processed your photo!</span>
                </div>

                <div className={`space-y-2 transition-all duration-500 transform ${staggerIndex >= 1 ? 'opacity-100 translate-y-0 scale-100' : 'opacity-0 translate-y-3 scale-95'}`}>
                  <label htmlFor="issue-title-input" className="block text-xs font-bold text-slate-400 uppercase tracking-wider">
                    Auto-Generated Title
                  </label>
                  <input
                    id="issue-title-input"
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className="w-full px-4 py-2.5 text-sm border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none transition-all font-medium"
                  />
                </div>

                <div className={`space-y-2 transition-all duration-500 transform ${staggerIndex >= 2 ? 'opacity-100 translate-y-0 scale-100' : 'opacity-0 translate-y-3 scale-95'}`}>
                  <label htmlFor="issue-description-input" className="block text-xs font-bold text-slate-400 uppercase tracking-wider">
                    AI Description
                  </label>
                  <textarea
                    id="issue-description-input"
                    rows={4}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="w-full px-4 py-2.5 text-sm border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none transition-all leading-relaxed"
                  />
                </div>

                <div className={`grid grid-cols-2 gap-4 transition-all duration-500 transform ${staggerIndex >= 3 ? 'opacity-100 translate-y-0 scale-100' : 'opacity-0 translate-y-3 scale-95'}`}>
                  <div className="space-y-2">
                    <label htmlFor="issue-category-select" className="block text-xs font-bold text-slate-400 uppercase tracking-wider">
                      Category
                    </label>
                    <select
                      id="issue-category-select"
                      value={category}
                      onChange={(e) => setCategory(e.target.value as IssueCategory)}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none transition-all bg-white cursor-pointer font-medium"
                    >
                      {CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-2">
                    <label htmlFor="issue-severity-select" className="block text-xs font-bold text-slate-400 uppercase tracking-wider">
                      Severity
                    </label>
                    <select
                      id="issue-severity-select"
                      value={severity}
                      onChange={(e) => setSeverity(e.target.value as IssueSeverity)}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none transition-all bg-white cursor-pointer font-medium"
                    >
                      {SEVERITIES.map((sev) => (
                        <option key={sev} value={sev}>
                          {sev}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className={`space-y-2 transition-all duration-500 transform ${staggerIndex >= 3 ? 'opacity-100 translate-y-0 scale-100' : 'opacity-0 translate-y-3 scale-95'}`}>
                  <label htmlFor="severity-reason-input" className="block text-xs font-bold text-slate-400 uppercase tracking-wider">
                    Severity Justification
                  </label>
                  <input
                    id="severity-reason-input"
                    type="text"
                    value={severityReason}
                    onChange={(e) => setSeverityReason(e.target.value)}
                    className="w-full px-4 py-2 text-sm border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none transition-all bg-slate-50 text-slate-650"
                  />
                </div>
              </div>

              {/* Right Column: Location Map & Coordinates Verification */}
              <div className="space-y-4 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider">
                      Verify Location Pin
                    </label>
                    <button
                      type="button"
                      onClick={acquireLocation}
                      className="text-xs font-bold text-indigo-600 hover:text-indigo-700 hover:underline cursor-pointer"
                    >
                      {locating ? "Acquiring..." : "Get Live GPS"}
                    </button>
                  </div>

                  {/* Small reporting map container */}
                  <div className="w-full h-[220px] rounded-2xl overflow-hidden border border-slate-200 relative shadow-sm">
                    <MapComponent
                      issues={[]}
                      reportingMode={true}
                      defaultLat={lat}
                      defaultLng={lng}
                      onLocationSelect={(lt, ln) => {
                        setLat(lt);
                        setLng(ln);
                        setLocationAcquired(true);
                      }}
                      onSelectIssue={() => {}}
                    />
                  </div>

                  <div className="mt-2 flex items-center justify-between text-xs text-slate-500 bg-slate-50 p-2 rounded-lg border border-slate-200/60">
                    <span>📍 Lat: <strong className="font-semibold text-slate-700">{lat.toFixed(5)}</strong></span>
                    <span>Lng: <strong className="font-semibold text-slate-700">{lng.toFixed(5)}</strong></span>
                  </div>
                </div>

                {/* Duplicates block */}
                {nearbyDuplicates.length > 0 && !bypassDuplicate && (
                  <div className="p-4 bg-amber-55/40 border border-amber-200 rounded-xl space-y-3">
                    <div className="flex items-start gap-2">
                      <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                      <div>
                        <h4 className="text-xs font-bold text-amber-955 uppercase tracking-wider">
                          Possible Duplicate Nearby (~100m)
                        </h4>
                        <p className="text-xs text-amber-900 leading-normal mt-0.5">
                          Other active reports match this location. You can confirm an existing report to escalate it, instead of creating a duplicate.
                        </p>
                      </div>
                    </div>

                    <div className="divide-y divide-amber-200/55 max-h-[110px] overflow-y-auto pr-1">
                      {nearbyDuplicates.map((issue) => (
                        <div key={issue.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                          <div className="truncate">
                            <span className="font-semibold text-slate-800">{issue.title}</span>
                            <span className="text-slate-400 ml-1.5 font-mono">({issue.category})</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => onSelectExistingIssue(issue.id)}
                            className="bg-amber-600 hover:bg-amber-700 text-white px-2.5 py-1 rounded-md text-[10px] font-bold transition-colors shadow-sm cursor-pointer"
                          >
                            View & Upvote
                          </button>
                        </div>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() => setBypassDuplicate(true)}
                      className="w-full text-center text-[11px] font-bold text-amber-800 hover:text-amber-950 underline pt-1 cursor-pointer"
                    >
                      Ignore warnings & post duplicate anyway
                    </button>
                  </div>
                )}

                {/* Confirm actions */}
                <div className="pt-2 flex gap-3">
                  <button
                    type="button"
                    onClick={() => setAiAnalysisReceived(false)}
                    className="flex-1 py-2.5 px-4 border border-slate-200 rounded-xl text-slate-500 font-bold text-xs hover:bg-slate-50 active:scale-[0.98] transition-all cursor-pointer shadow-sm"
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    onClick={handlePublish}
                    disabled={submitting || (nearbyDuplicates.length > 0 && !bypassDuplicate)}
                    className={`flex-[2] py-2.5 px-6 rounded-xl text-white font-bold text-xs shadow-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                      submitting || (nearbyDuplicates.length > 0 && !bypassDuplicate)
                        ? "bg-slate-200 text-slate-400 cursor-not-allowed shadow-none"
                        : "bg-indigo-600 hover:bg-indigo-700 shadow-indigo-100/50 transform active:scale-[0.98]"
                    }`}
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Publishing...</span>
                      </>
                    ) : (
                      <>
                        <span>Publish to SpotIt Feed</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

            </div>
          </div>
        )}
      </div>
    </div>
  );
}
