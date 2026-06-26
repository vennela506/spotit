import React, { useEffect, useState } from "react";
import { getOrCreateAnonymousUser } from "./lib/firebase";
import { 
  getOrCreateUserProfile, 
  fetchAllIssues, 
  getTopSpotters, 
  updateUserProfileName 
} from "./lib/dbService";
import { Issue, UserProfile, UserNotification } from "./types";
import MapComponent from "./components/MapComponent";
import ReportIssueForm from "./components/ReportIssueForm";
import IssueDetails from "./components/IssueDetails";
import DashboardView from "./components/DashboardView";
import IssueFeed from "./components/IssueFeed";
import { 
  Plus, 
  RefreshCw, 
  SlidersHorizontal, 
  LayoutDashboard, 
  Map as MapIcon, 
  Award, 
  User, 
  Edit2, 
  Check, 
  AlertCircle,
  HelpCircle,
  Camera,
  Sparkles,
  Wrench,
  TrendingUp,
  MapPin,
  Flame,
  Activity,
  ChevronRight,
  Bell,
  BellRing,
  CheckSquare
} from "lucide-react";
import { 
  requestFcmToken, 
  subscribeToUserNotifications, 
  markNotificationAsRead, 
  markAllNotificationsAsRead 
} from "./lib/notificationService";
import { motion, AnimatePresence, useScroll, useTransform, useSpring } from "motion/react";

function AnimatedCounter({ value, suffix = "" }: { value: number; suffix?: string }) {
  const [count, setCount] = useState(0);
  return (
    <motion.span
      viewport={{ once: true }}
      onViewportEnter={() => {
        let start = 0;
        const end = value;
        if (start === end) return;
        const duration = 1200;
        const range = end - start;
        let current = start;
        const step = Math.ceil(range / (duration / 16));
        const timer = setInterval(() => {
          current += step;
          if (current >= end) {
            setCount(end);
            clearInterval(timer);
          } else {
            setCount(current);
          }
        }, 16);
        return () => clearInterval(timer);
      }}
    >
      {count.toLocaleString()}{suffix}
    </motion.span>
  );
}

export default function App() {
  const { scrollY, scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 100, damping: 30, restDelta: 0.001 });
  const bgY = useTransform(scrollY, [0, 800], [0, 100]);
  const bgY2 = useTransform(scrollY, [0, 800], [0, -120]);

  const [userId, setUserId] = useState<string | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [issues, setIssues] = useState<Issue[]>([]);
  const [leaderboard, setLeaderboard] = useState<UserProfile[]>([]);
  
  // Layout views
  const [viewMode, setViewMode] = useState<"explore" | "report">("explore");
  const [activeTab, setActiveTab] = useState<"list" | "analytics">("list");
  const [selectedIssue, setSelectedIssue] = useState<Issue | null>(null);
  
  // Loading & Error States
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [isEditingName, setIsEditingName] = useState(false);
  const [nameInput, setNameInput] = useState("");
  const [error, setError] = useState<string | null>(null);

  // Notifications State
  const [notifications, setNotifications] = useState<UserNotification[]>([]);
  const [showNotificationsDropdown, setShowNotificationsDropdown] = useState(false);

  // Onboarding flow state: "landing" | "onboarding" | "completed"
  const [onboardState, setOnboardState] = useState<"landing" | "onboarding" | "completed">("landing");
  const [selectedEmoji, setSelectedEmoji] = useState("🤠");
  const [displayNameInput, setDisplayNameInput] = useState("");
  const [detectedCity, setDetectedCity] = useState<string>("INDIA");

  // Notifications Subscription
  useEffect(() => {
    if (!userId) return;

    // 1. Request FCM / Push permissions and registration
    requestFcmToken(userId).then((token) => {
      if (token) {
        console.log("FCM setup done. Active Token/Channel:", token);
      }
    });

    // 2. Setup real-time listener
    const unsubscribe = subscribeToUserNotifications(userId, (notifs) => {
      setNotifications(notifs);
    });

    return () => {
      unsubscribe();
    };
  }, [userId]);

  // Initial Sync
  useEffect(() => {
    async function initApp() {
      try {
        setLoading(true);

        // Detect location & resolve city dynamically
        if (navigator.geolocation) {
          navigator.geolocation.getCurrentPosition(
            async (position) => {
              const lat = position.coords.latitude;
              const lng = position.coords.longitude;
              try {
                const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=10&addressdetails=1`, {
                  headers: { "Accept-Language": "en" }
                });
                const data = await res.json();
                const city = data.address?.city || data.address?.town || data.address?.village || data.address?.state_district || data.address?.state || "INDIA";
                setDetectedCity(city.toUpperCase());
              } catch (e) {
                console.warn("Reverse geocode failed, using fallback:", e);
                const majorCities = [
                  { name: "MUMBAI", lat: 18.97, lng: 72.82 },
                  { name: "BENGALURU", lat: 12.97, lng: 77.59 },
                  { name: "NEW DELHI", lat: 28.61, lng: 77.20 },
                  { name: "HYDERABAD", lat: 17.38, lng: 78.48 },
                  { name: "PUNE", lat: 18.52, lng: 73.85 },
                  { name: "CHENNAI", lat: 13.08, lng: 80.27 },
                  { name: "KOLKATA", lat: 22.57, lng: 88.36 }
                ];
                let nearestCity = "INDIA";
                let minDistance = Infinity;
                majorCities.forEach(cityObj => {
                  const dist = Math.sqrt(Math.pow(lat - cityObj.lat, 2) + Math.pow(lng - cityObj.lng, 2));
                  if (dist < minDistance) {
                    minDistance = dist;
                    nearestCity = cityObj.name;
                  }
                });
                setDetectedCity(nearestCity);
              }
            },
            (error) => {
              console.warn("Geolocation failed/denied:", error);
              setDetectedCity("INDIA");
            },
            { timeout: 5000 }
          );
        }

        // 1. Authenticate user anonymously
        const uid = await getOrCreateAnonymousUser();
        setUserId(uid);
        
        // 2. Load user profile details
        const profile = await getOrCreateUserProfile(uid);
        setUserProfile(profile);
        setNameInput(profile.displayName);

        // Pre-extract emoji and clean name for onboarding pre-population
        let cleanName = profile.displayName;
        if (cleanName.startsWith("Spotter #")) {
          // Keep placeholder clean
          setDisplayNameInput("");
        } else {
          const firstEmojiMatch = cleanName.match(/^([\uD800-\uDBFF][\uDC00-\uDFFF]|\p{Emoji_Presentation}|\p{Emoji}\uFE0F)\s*/u);
          if (firstEmojiMatch) {
            const emoji = firstEmojiMatch[1];
            setSelectedEmoji(emoji);
            cleanName = cleanName.substring(firstEmojiMatch[0].length);
          }
          setDisplayNameInput(cleanName);
        }

        // 3. Load database assets
        await loadDatabaseAssets();
      } catch (err: any) {
        console.error("Critical SpotIt startup error:", err);
        setError("Could not connect to SpotIt database network. Please refresh the page.");
      } finally {
        setLoading(false);
      }
    }
    initApp();
  }, []);

  const loadDatabaseAssets = async () => {
    try {
      const fetchedIssues = await fetchAllIssues();
      setIssues(fetchedIssues);

      // Check if a deep-link is provided in the URL query string
      const params = new URLSearchParams(window.location.search);
      const urlIssueId = params.get("issueId") || params.get("issue");
      if (urlIssueId) {
        const linkedIssue = fetchedIssues.find(i => i.id === urlIssueId);
        if (linkedIssue) {
          setSelectedIssue(linkedIssue);
          setViewMode("explore");
          setActiveTab("list");
          setOnboardState("completed");
        }
      }

      const topUsers = await getTopSpotters(5);
      setLeaderboard(topUsers);
    } catch (e) {
      console.error("Failed to load community feed assets:", e);
    }
  };

  // Pull refresh triggered manually by user
  const handleRefreshData = async () => {
    if (refreshing) return;
    setRefreshing(true);
    try {
      if (userId) {
        const profile = await getOrCreateUserProfile(userId);
        setUserProfile(profile);
      }
      await loadDatabaseAssets();
    } catch (e) {
      console.error(e);
    } finally {
      setRefreshing(false);
    }
  };

  // Profile Display Name Save
  const handleSaveDisplayName = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userId || !nameInput.trim()) return;
    try {
      await updateUserProfileName(userId, nameInput.trim());
      if (userProfile) {
        setUserProfile({
          ...userProfile,
          displayName: nameInput.trim()
        });
      }
      setIsEditingName(false);
      // Refresh scoreboard and leaderboard names too
      await loadDatabaseAssets();
    } catch (err) {
      console.error("Failed to save nickname:", err);
    }
  };

  // Sync issue selection from feed or map
  const handleSelectIssue = (issue: Issue) => {
    setSelectedIssue(issue);
    // On mobile, scroll smoothly to details panel
    setTimeout(() => {
      document.getElementById("detail-panel-focus-target")?.scrollIntoView({ behavior: "smooth" });
    }, 100);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#FBFBFA] flex flex-col items-center justify-center font-sans">
        <div className="text-center space-y-4 animate-fade-in">
          <div className="relative w-16 h-16 mx-auto">
            <div className="absolute inset-0 rounded-full border-4 border-indigo-100 animate-pulse"></div>
            <div className="absolute inset-0 rounded-full border-4 border-t-indigo-600 animate-spin"></div>
            <span className="absolute inset-0 flex items-center justify-center text-lg">📍</span>
          </div>
          <div className="space-y-1">
            <h1 className="text-xl font-bold text-slate-800 tracking-tight" style={{ fontFamily: "var(--font-display, sans-serif)" }}>SpotIt</h1>
            <p className="text-xs text-slate-400 font-semibold uppercase tracking-wider">Connecting to civic databases...</p>
          </div>
        </div>
      </div>
    );
  }

  const AVATAR_PRESETS = ["🤠", "🕵️‍♂️", "🚴‍♀️", "🚗", "🚶‍♂️", "🌟", "🛠️", "🦸‍♂️"];

  if (onboardState !== "completed") {
    return (
      <AnimatePresence mode="wait">
        {onboardState === "landing" && (
          <motion.div
            key="landing"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.35 }}
            className="min-h-screen bg-slate-50 flex flex-col text-slate-800 relative overflow-x-hidden font-sans scroll-smooth"
          >
            {/* 0. Slim Fixed Scroll Progress Indicator */}
            <motion.div 
              className="fixed top-0 left-0 right-0 h-1 bg-indigo-600 origin-left z-50" 
              style={{ scaleX }} 
            />

            {/* Parallax-driven background elements */}
            <div className="absolute inset-0 pointer-events-none grid-pattern opacity-[0.8] z-0" />
            <motion.div 
              style={{ y: bgY }}
              className="absolute top-[-10%] right-[-10%] w-[600px] h-[600px] bg-indigo-100/30 rounded-full blur-3xl pointer-events-none animate-drift-slow z-0" 
            />
            <motion.div 
              style={{ y: bgY2 }}
              className="absolute bottom-[-10%] left-[-10%] w-[500px] h-[500px] bg-amber-50/30 rounded-full blur-3xl pointer-events-none animate-float-slow z-0" 
            />

            {/* Sticky Header inside Landing */}
            <header className="max-w-7xl w-full mx-auto px-6 lg:px-8 py-5 flex items-center justify-between z-20 shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-8.5 h-8.5 bg-indigo-600 rounded-xl flex items-center justify-center shadow-lg shadow-indigo-100">
                  <svg className="w-4.5 h-4.5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z"/>
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z"/>
                  </svg>
                </div>
                <div className="flex items-baseline gap-1.5">
                  <span className="text-xl font-bold tracking-tight text-slate-900 font-display">SpotIt</span>
                  <span className="text-[9px] font-extrabold bg-indigo-50 text-indigo-700 px-1.5 py-0.5 rounded-md uppercase tracking-wider">📍 {detectedCity}</span>
                </div>
              </div>
              <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-widest text-slate-450 font-extrabold">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                <span>Live Feed Active</span>
              </div>
            </header>

            {/* Asymmetric Hero Content Container */}
            <div className="max-w-7xl w-full mx-auto px-6 lg:px-8 py-10 md:py-16 flex-1 flex flex-col lg:flex-row items-center gap-12 lg:gap-16 z-10">
              
              {/* Left Column: Bold Typography & Core Copy */}
              <div className="flex-1 space-y-6 text-left max-w-xl">
                <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-indigo-50 border border-indigo-100/75 text-[9px] text-indigo-700 font-extrabold uppercase tracking-widest">
                  <span>✨ Spot it. Report it. Fix it.</span>
                </div>

                <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold text-slate-900 tracking-tight leading-[1.06] font-display">
                  Civic pride, <br />
                  <span className="bg-clip-text text-transparent bg-gradient-to-r from-indigo-600 to-indigo-800">resolved</span> collaboratively.
                </h1>

                <p className="text-base text-slate-500 leading-relaxed max-w-lg">
                  SpotIt bridges the gap between active citizens and municipal response teams. Snap a photo of neighborhood safety hazards, let our AI instantly analyze severity, and coordinate with fellow community spotters for a cleaner, safer city.
                </p>

                {/* Main CTA */}
                <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center gap-4">
                  <button
                    onClick={() => {
                      setOnboardState("onboarding");
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                    className="group px-7 py-4 bg-indigo-600 hover:bg-indigo-700 active:scale-[0.98] text-white font-bold rounded-2xl shadow-xl shadow-indigo-100/50 transition-all cursor-pointer text-sm flex items-center justify-center gap-2.5 tracking-wide"
                  >
                    <span>Get Started</span>
                    <Plus className="w-4.5 h-4.5 group-hover:translate-x-0.5 transition-transform" />
                  </button>
                  
                  <div className="flex items-center gap-2.5 px-4.5 py-3.5 bg-white border border-slate-250/50 rounded-2xl text-xs text-slate-500 font-medium shadow-sm">
                    <span className="flex h-2 w-2 rounded-full bg-emerald-500 relative shrink-0">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                    </span>
                    <span className="font-semibold text-slate-600">1,240 resolved reports this week</span>
                  </div>
                </div>

                {/* Small Trust Strip with Live stats and Gemini badge */}
                <div className="pt-8 border-t border-slate-200/55 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <p className="text-[10px] font-extrabold text-slate-400 uppercase tracking-widest">ACTIVE SERVICE CLUSTERS</p>
                    <div className="mt-2.5 flex flex-wrap items-center gap-x-5 gap-y-1 text-[11px] text-slate-600 font-semibold font-mono">
                      <span>📍 Secunderabad</span>
                      <span>📍 Jubilee Hills</span>
                      <span>📍 Gachibowli</span>
                      <span>📍 Begumpet</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 bg-indigo-55/10 border border-indigo-500/10 rounded-lg px-2.5 py-1 shrink-0">
                    <span className="text-[10px] text-indigo-700 font-extrabold uppercase tracking-wide flex items-center gap-1">
                      <span className="text-xs">✨</span> Powered by Gemini AI
                    </span>
                  </div>
                </div>
              </div>

              {/* Right Column: Abstract Interactive Mockup Showcase */}
              <div className="flex-1 w-full max-w-lg relative flex items-center justify-center">
                {/* Visual Circle Grid Backing */}
                <div className="absolute inset-0 bg-indigo-50/30 rounded-full scale-90 blur-xl pointer-events-none" />

                {/* Animated Showcase Mockup Card */}
                <div className="relative w-full bg-white border border-slate-200 rounded-3xl p-6.5 shadow-2xl shadow-indigo-100/50 overflow-hidden animate-float">
                  
                  {/* Decorative Simulated Map Background */}
                  <div className="absolute inset-0 opacity-[0.08] pointer-events-none bg-[linear-gradient(to_right,#000_1px,transparent_1px),linear-gradient(to_bottom,#000_1px,transparent_1px)] [background-size:20px_20px]" />
                  
                  {/* Simulated Card Headers */}
                  <div className="flex items-center justify-between mb-4 border-b border-slate-100 pb-3 z-10 relative">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-extrabold text-indigo-700 bg-indigo-50 border border-indigo-100 px-2 py-0.5 rounded-full">ACTIVE DEMO</span>
                      <span className="text-[10px] text-slate-400 font-mono">Jubilee Hills Rd 36</span>
                    </div>
                    <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                  </div>

                  {/* Mockup Issue block */}
                  <div className="space-y-4 z-10 relative">
                    <div className="aspect-video w-full rounded-2xl bg-slate-100 overflow-hidden relative border border-slate-100 shadow-inner">
                      <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent z-10" />
                      {/* Grid Scanning Visual overlay on landing */}
                      <div className="absolute inset-x-0 h-1.5 bg-gradient-to-r from-transparent via-indigo-500 to-transparent shadow-[0_0_12px_rgba(99,102,241,1)] animate-scan z-20" />
                      
                      <div className="absolute bottom-3 left-3 z-20">
                        <span className="bg-rose-50 text-rose-700 border border-rose-200 font-bold px-2 py-0.5 rounded-full text-[9px] uppercase tracking-wide">
                          🔴 Critical Severity
                        </span>
                      </div>
                      <div className="w-full h-full bg-slate-200 flex items-center justify-center text-slate-400 text-3xl">
                        📸
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <h4 className="text-sm font-bold text-slate-800" style={{ fontFamily: "var(--font-display, sans-serif)" }}>Deep Pothole near Metro Station</h4>
                      <p className="text-xs text-slate-500 leading-relaxed">
                        "Visual AI scan detected a 12cm deep roadway puncture, posing high risks to nocturnal commuter bikes."
                      </p>
                    </div>

                    <div className="flex items-center justify-between pt-1 border-t border-slate-100 text-[10px] text-slate-400 font-bold uppercase tracking-wider">
                      <span>✓ 42 community confirmations</span>
                      <span>Verified Active</span>
                    </div>
                  </div>

                </div>

                {/* Floating Absolute Accent Pins */}
                <div className="absolute top-4 -right-2 bg-white border border-slate-200 px-3.5 py-2 rounded-2xl shadow-xl flex items-center gap-2 animate-float [animation-delay:1s]">
                  <span className="text-xs">⚡</span>
                  <span className="text-[10px] font-bold text-slate-700">Pothole Logged</span>
                </div>

                <div className="absolute bottom-6 -left-4 bg-white border border-slate-200 px-3.5 py-2 rounded-2xl shadow-xl flex items-center gap-2 animate-float [animation-delay:2s]">
                  <span className="text-xs">🏆</span>
                  <span className="text-[10px] font-bold text-slate-700">+15 Spotter Score</span>
                </div>
              </div>

            </div>

            {/* 1. Live Activity Ticker */}
            <div className="w-full bg-indigo-950 text-white py-3.5 border-y border-indigo-900 overflow-hidden relative z-20 shrink-0 shadow-lg">
              <div className="max-w-7xl mx-auto px-6 flex items-center gap-4">
                <span className="text-[9px] font-extrabold tracking-widest bg-indigo-600 px-2 py-0.5 rounded uppercase shrink-0 flex items-center gap-1.5 shadow-sm">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  Live Network Activity
                </span>
                <div className="relative w-full overflow-hidden">
                  <div className="animate-marquee whitespace-nowrap flex items-center gap-8 text-xs font-mono font-medium tracking-wide text-indigo-100">
                    <span>🔧 Pothole resolved near Baner Road, Pune</span>
                    <span>•</span>
                    <span>📍 New water leakage logged in Indiranagar, Bengaluru</span>
                    <span>•</span>
                    <span>✅ Streetlight replacement completed in Andheri West, Mumbai</span>
                    <span>•</span>
                    <span>📍 Broken pavement reported near Connaught Place, New Delhi</span>
                    <span>•</span>
                    <span>🔧 Waste dump cleared near JM Road, Pune</span>
                    <span>•</span>
                    <span>✅ Public tap leakage fixed near Koramangala, Bengaluru</span>
                    <span>•</span>
                    <span>🔧 Pothole resolved near Baner Road, Pune</span>
                    <span>•</span>
                    <span>📍 New water leakage logged in Indiranagar, Bengaluru</span>
                    <span>•</span>
                    <span>✅ Streetlight replacement completed in Andheri West, Mumbai</span>
                    <span>•</span>
                    <span>📍 Broken pavement reported near Connaught Place, New Delhi</span>
                    <span>•</span>
                    <span>🔧 Waste dump cleared near JM Road, Pune</span>
                    <span>•</span>
                    <span>✅ Public tap leakage fixed near Koramangala, Bengaluru</span>
                  </div>
                </div>
              </div>
            </div>

            {/* 2. How It Works Section */}
            <section className="py-24 max-w-7xl w-full mx-auto px-6 lg:px-8 relative z-20">
              <div className="text-center max-w-2xl mx-auto mb-16 space-y-3">
                <span className="text-[10px] font-extrabold tracking-widest text-indigo-700 bg-indigo-50 border border-indigo-100 px-3 py-1 rounded-full uppercase">
                  Community Protocol
                </span>
                <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight" style={{ fontFamily: "var(--font-display, sans-serif)" }}>
                  How SpotIt Transforms Your City
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">
                  A simple, automated cycle that connects localized civic alerts with immediate collective validation and resolution.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                {/* Step 1 */}
                <motion.div 
                  initial={{ opacity: 0, y: 30 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: "-50px" }}
                  transition={{ duration: 0.5, delay: 0.1 }}
                  className="bg-white border border-slate-200/60 p-8 rounded-3xl shadow-xl shadow-indigo-100/10 relative group hover:border-indigo-200 transition-all"
                >
                  <div className="absolute -top-5 right-8 text-4xl font-extrabold text-indigo-50/80 font-display">01</div>
                  <div className="w-12 h-12 bg-indigo-50 rounded-2xl flex items-center justify-center text-indigo-600 mb-6 group-hover:scale-110 transition-transform">
                    <Camera className="w-6 h-6" />
                  </div>
                  <h3 className="text-lg font-bold text-slate-900 mb-2 font-display">1. Spot & Document</h3>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    Snap a photo of the issue (pothole, broken streetlight, or leak). Our system handles the localized geo-tagging automatically.
                  </p>
                </motion.div>

                {/* Step 2 */}
                <motion.div 
                  initial={{ opacity: 0, y: 30 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: "-50px" }}
                  transition={{ duration: 0.5, delay: 0.2 }}
                  className="bg-white border border-slate-200/60 p-8 rounded-3xl shadow-xl shadow-indigo-100/10 relative group hover:border-indigo-200 transition-all"
                >
                  <div className="absolute -top-5 right-8 text-4xl font-extrabold text-indigo-50/80 font-display">02</div>
                  <div className="w-12 h-12 bg-indigo-50 rounded-2xl flex items-center justify-center text-indigo-600 mb-6 group-hover:scale-110 transition-transform">
                    <Sparkles className="w-6 h-6" />
                  </div>
                  <h3 className="text-lg font-bold text-slate-900 mb-2 font-display">2. AI Diagnostics</h3>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    Gemini AI automatically classifies the category, suggests localized severity, and structures a clear technical brief for dispatch.
                  </p>
                </motion.div>

                {/* Step 3 */}
                <motion.div 
                  initial={{ opacity: 0, y: 30 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: "-50px" }}
                  transition={{ duration: 0.5, delay: 0.3 }}
                  className="bg-white border border-slate-200/60 p-8 rounded-3xl shadow-xl shadow-indigo-100/10 relative group hover:border-indigo-200 transition-all"
                >
                  <div className="absolute -top-5 right-8 text-4xl font-extrabold text-indigo-50/80 font-display">03</div>
                  <div className="w-12 h-12 bg-indigo-50 rounded-2xl flex items-center justify-center text-indigo-600 mb-6 group-hover:scale-110 transition-transform">
                    <Wrench className="w-6 h-6" />
                  </div>
                  <h3 className="text-lg font-bold text-slate-900 mb-2 font-display">3. Community Action</h3>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    Local citizens verify, upvote, and track resolution progress as civic agencies step in to address the verified issues.
                  </p>
                </motion.div>
              </div>
            </section>

            {/* 3. Impact Numbers Section */}
            <section className="py-20 bg-slate-900 text-white relative overflow-hidden z-20">
              <div className="absolute inset-0 dark-grid-pattern opacity-40 pointer-events-none" />
              <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[300px] bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />

              <div className="max-w-7xl w-full mx-auto px-6 lg:px-8 relative z-10">
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-8 md:gap-12">
                  <motion.div 
                    initial={{ opacity: 0, scale: 0.95 }}
                    whileInView={{ opacity: 1, scale: 1 }}
                    viewport={{ once: true }}
                    className="text-center space-y-1.5"
                  >
                    <p className="text-4xl sm:text-5xl font-extrabold text-indigo-400 tracking-tight font-display">
                      <AnimatedCounter value={12408} />
                    </p>
                    <p className="text-[10px] font-extrabold text-slate-400 uppercase tracking-widest">Issues Resolved</p>
                  </motion.div>

                  <motion.div 
                    initial={{ opacity: 0, scale: 0.95 }}
                    whileInView={{ opacity: 1, scale: 1 }}
                    viewport={{ once: true }}
                    className="text-center space-y-1.5"
                  >
                    <p className="text-4xl sm:text-5xl font-extrabold text-indigo-400 tracking-tight font-display">
                      <AnimatedCounter value={8452} />
                    </p>
                    <p className="text-[10px] font-extrabold text-slate-400 uppercase tracking-widest">Active Spotters</p>
                  </motion.div>

                  <motion.div 
                    initial={{ opacity: 0, scale: 0.95 }}
                    whileInView={{ opacity: 1, scale: 1 }}
                    viewport={{ once: true }}
                    className="text-center space-y-1.5"
                  >
                    <p className="text-4xl sm:text-5xl font-extrabold text-indigo-400 tracking-tight font-display">
                      <AnimatedCounter value={45} suffix="+" />
                    </p>
                    <p className="text-[10px] font-extrabold text-slate-400 uppercase tracking-widest">Cities Covered</p>
                  </motion.div>

                  <motion.div 
                    initial={{ opacity: 0, scale: 0.95 }}
                    whileInView={{ opacity: 1, scale: 1 }}
                    viewport={{ once: true }}
                    className="text-center space-y-1.5"
                  >
                    <p className="text-4xl sm:text-5xl font-extrabold text-indigo-400 tracking-tight font-display">
                      <AnimatedCounter value={36} suffix="h" />
                    </p>
                    <p className="text-[10px] font-extrabold text-slate-400 uppercase tracking-widest">Avg Resolution Time</p>
                  </motion.div>
                </div>
              </div>
            </section>

            {/* 4. Closing CTA Section */}
            <section className="py-24 max-w-7xl w-full mx-auto px-6 lg:px-8 text-center relative z-20">
              <div className="max-w-3xl mx-auto bg-gradient-to-br from-indigo-900 to-indigo-950 text-white p-10 md:p-16 rounded-3xl shadow-2xl relative overflow-hidden border border-indigo-850">
                <div className="absolute inset-0 dark-grid-pattern opacity-10 pointer-events-none" />
                <div className="absolute -bottom-24 -right-24 w-80 h-80 bg-indigo-600/20 rounded-full blur-3xl pointer-events-none" />
                
                <div className="space-y-6 relative z-10">
                  <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight font-display">
                    Ready to make your neighborhood better?
                  </h2>
                  <p className="text-indigo-200 text-xs sm:text-sm max-w-lg mx-auto leading-relaxed">
                    Join thousands of citizen spotters. Together, we can hold authorities accountable, identify risks in real-time, and track progress transparently.
                  </p>
                  <div className="pt-4 flex justify-center">
                    <button
                      onClick={() => {
                        setOnboardState("onboarding");
                        window.scrollTo({ top: 0, behavior: "smooth" });
                      }}
                      className="group px-8 py-4 bg-indigo-600 hover:bg-indigo-500 active:scale-[0.98] text-white font-bold rounded-2xl shadow-xl shadow-indigo-950/50 transition-all cursor-pointer text-sm flex items-center gap-2.5 tracking-wide"
                    >
                      <span>Get Started Now</span>
                      <ChevronRight className="w-4.5 h-4.5 group-hover:translate-x-0.5 transition-transform" />
                    </button>
                  </div>
                </div>
              </div>
            </section>

            {/* Footer Credits inside Landing */}
            <footer className="max-w-7xl w-full mx-auto px-6 lg:px-8 py-6 border-t border-slate-200/60 flex flex-col sm:flex-row items-center justify-between gap-2 z-10 shrink-0 text-[10px] text-slate-400 font-bold uppercase tracking-widest relative">
              <span>© SpotIt Civic-Tech Network</span>
              <span>Made with Pride in India</span>
            </footer>
          </motion.div>
        )}

        {onboardState === "onboarding" && (
          <motion.div
            key="onboarding"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3 }}
            className="min-h-screen bg-slate-50 flex flex-col items-center justify-center text-slate-800 px-6 py-12 relative overflow-hidden font-sans"
          >
            {/* Background grids & premium animated mesh */}
            <div className="absolute inset-0 pointer-events-none grid-pattern opacity-[0.8]" />
            <div className="absolute top-[-10%] right-[-10%] w-[600px] h-[600px] bg-indigo-200/35 rounded-full blur-3xl pointer-events-none animate-drift-slow" />
            <div className="absolute bottom-[-10%] left-[-10%] w-[500px] h-[500px] bg-amber-100/30 rounded-full blur-3xl pointer-events-none animate-float-slow" />
            
            <div className="max-w-md w-full bg-white/60 backdrop-blur-xl border border-white/40 p-8 rounded-3xl space-y-8 z-10 shadow-2xl shadow-indigo-100/40 animate-fade-in">
              <div className="text-center space-y-2">
                <span className="text-[10px] font-extrabold tracking-widest text-indigo-700 bg-indigo-55/30 px-3 py-1 rounded-full border border-indigo-500/25 backdrop-blur-sm">
                  Profile Setup
                </span>
                <h2 className="text-2xl font-bold tracking-tight text-slate-800 mt-1.5" style={{ fontFamily: "var(--font-display, sans-serif)" }}>
                  What should we call you, Spotter?
                </h2>
                <p className="text-xs text-slate-500">
                  Pick a friendly name and avatar emoji. Your details will be displayed on reports and active leaderboard tracks.
                </p>
              </div>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const trimmed = displayNameInput.trim();
                  if (trimmed.length < 2) return;
                  const finalName = `${selectedEmoji} ${trimmed}`;
                  try {
                    if (userId) {
                      await updateUserProfileName(userId, finalName);
                      if (userProfile) {
                        setUserProfile({
                          ...userProfile,
                          displayName: finalName
                        });
                      }
                    }
                    sessionStorage.setItem("spotit_session_onboarded", "true");
                    setOnboardState("completed");
                    await loadDatabaseAssets();
                  } catch (err) {
                    console.error("Failed to finish onboarding:", err);
                  }
                }}
                className="space-y-6"
              >
                {/* Nickname */}
                <div className="space-y-2">
                  <label htmlFor="onboard-name-input" className="text-[10px] font-extrabold text-slate-500 uppercase tracking-widest block">
                    Choose a Nickname
                  </label>
                  <input
                    id="onboard-name-input"
                    type="text"
                    placeholder="Enter your name (e.g. Rahul, Priya)"
                    value={displayNameInput}
                    onChange={(e) => setDisplayNameInput(e.target.value)}
                    maxLength={20}
                    required
                    className="w-full px-4 py-3 bg-white/50 border border-white/50 backdrop-blur-sm rounded-xl focus:ring-2 focus:ring-indigo-500 text-slate-800 outline-none font-bold text-sm transition-all placeholder:text-slate-450 focus:bg-white focus:border-indigo-500 shadow-sm"
                  />
                </div>

                {/* Avatar Emojis */}
                <div className="space-y-3">
                  <span className="text-[10px] font-extrabold text-slate-500 uppercase tracking-widest block">
                    Select Avatar Emoji
                  </span>
                  <div className="grid grid-cols-4 gap-3">
                    {AVATAR_PRESETS.map((emoji) => {
                      const isSelected = selectedEmoji === emoji;
                      return (
                        <button
                          key={emoji}
                          type="button"
                          onClick={() => setSelectedEmoji(emoji)}
                          className={`text-2xl p-3 rounded-2xl border transition-all duration-250 cursor-pointer backdrop-blur-sm ${
                            isSelected
                              ? "bg-indigo-600 border-indigo-500 scale-110 shadow-lg shadow-indigo-500/25 text-white"
                              : "bg-white/40 border-white/45 hover:bg-white/60 hover:border-white/60 hover:scale-[1.03]"
                          }`}
                        >
                          {emoji}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Action button */}
                <div className="pt-2 space-y-3">
                  <button
                    type="submit"
                    disabled={displayNameInput.trim().length < 2}
                    className="w-full py-4 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 disabled:pointer-events-none active:scale-[0.99] text-white font-bold rounded-2xl shadow-xl shadow-indigo-100/50 transition-all cursor-pointer text-sm"
                  >
                    Continue to SpotIt Map
                  </button>

                  <button
                    type="button"
                    onClick={() => setOnboardState("landing")}
                    className="w-full text-center text-xs font-bold text-slate-500 hover:text-slate-850 transition-colors cursor-pointer"
                  >
                    ← Back to Intro
                  </button>
                </div>
              </form>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    );
  }

  return (
    <div className="min-h-screen bg-[#FBFBFA] text-slate-800 font-sans flex flex-col">
      
      {/* HEADER SECTION */}
      <header className="bg-white border-b border-slate-200/80 sticky top-0 z-40 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          
          {/* Logo Branding */}
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 bg-indigo-600 rounded-xl flex items-center justify-center shadow-lg shadow-indigo-100">
              <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z"/>
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z"/>
              </svg>
            </div>
            <div>
              <div className="flex items-baseline gap-1.5">
                <span className="text-xl font-bold tracking-tight text-slate-800" style={{ fontFamily: "var(--font-display, sans-serif)" }}>SpotIt</span>
                <span className="text-[10px] font-semibold bg-indigo-50 text-indigo-700 px-1.5 py-0.5 rounded-md uppercase">Civic-Tech</span>
                <span className="text-[9px] font-extrabold bg-indigo-50 text-indigo-700 px-1.5 py-0.5 rounded-md uppercase tracking-wider">📍 {detectedCity}</span>
              </div>
              <p className="text-[10px] uppercase tracking-widest text-slate-400 font-semibold">Spot it. Report it. Fix it.</p>
            </div>
          </div>

          {/* User Gamification & Nickname Customizer */}
          <div className="flex flex-wrap items-center gap-4 bg-slate-50 border border-slate-200/60 rounded-2xl px-4 py-2 text-xs shadow-sm">
            
            {/* Nickname */}
            <div className="flex items-center gap-2 border-r border-slate-200/80 pr-4">
              <User className="w-4 h-4 text-slate-400 shrink-0" />
              {isEditingName ? (
                <form onSubmit={handleSaveDisplayName} className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={nameInput}
                    onChange={(e) => setNameInput(e.target.value)}
                    maxLength={20}
                    className="px-2 py-0.5 border border-slate-200 rounded focus:ring-1 focus:ring-indigo-500 bg-white font-medium text-xs text-slate-800 outline-none w-28"
                  />
                  <button type="submit" className="text-emerald-600 hover:text-emerald-700">
                    <Check className="w-4 h-4" />
                  </button>
                </form>
              ) : (
                <div className="flex items-center gap-1.5 font-bold text-slate-800">
                  <span className="max-w-[120px] truncate">{userProfile?.displayName}</span>
                  <button onClick={() => setIsEditingName(true)} className="text-slate-400 hover:text-slate-600">
                    <Edit2 className="w-3 h-3" />
                  </button>
                </div>
              )}
            </div>

            {/* Score Display */}
            <div className="flex items-center gap-2">
              <Award className="w-4 h-4 text-amber-500 shrink-0" />
              <span className="text-slate-500 font-semibold">Spotter Score:</span>
              <span className="font-mono font-extrabold text-indigo-600 text-sm">{userProfile?.spotterScore || 0}</span>
              <span className="text-[10px] text-slate-400 font-bold uppercase">Pts</span>
            </div>

            {/* Refresh triggers */}
            <button
              onClick={handleRefreshData}
              disabled={refreshing}
              className="text-slate-400 hover:text-indigo-600 transition-colors shrink-0 ml-1 cursor-pointer p-1"
              title="Refresh database feed"
            >
              <RefreshCw className={`w-4 h-4 ${refreshing ? "animate-spin text-indigo-600" : ""}`} />
            </button>

            {/* Notification Bell Dropdown */}
            <div className="relative">
              <button
                onClick={() => setShowNotificationsDropdown(!showNotificationsDropdown)}
                className="relative text-slate-400 hover:text-indigo-600 transition-colors shrink-0 ml-1 cursor-pointer p-1 focus:outline-none flex items-center justify-center"
                title="Notifications"
              >
                {notifications.some(n => !n.read) ? (
                  <BellRing className="w-4 h-4 text-indigo-600 animate-bounce" />
                ) : (
                  <Bell className="w-4 h-4" />
                )}
                {notifications.filter(n => !n.read).length > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-indigo-600 text-[8px] font-extrabold text-white ring-1 ring-white">
                    {notifications.filter(n => !n.read).length}
                  </span>
                )}
              </button>

              <AnimatePresence>
                {showNotificationsDropdown && (
                  <>
                    {/* Backdrop to close */}
                    <div 
                      className="fixed inset-0 z-40" 
                      onClick={() => setShowNotificationsDropdown(false)} 
                    />
                    
                    <motion.div
                      initial={{ opacity: 0, y: 10, scale: 0.95 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 10, scale: 0.95 }}
                      transition={{ duration: 0.15 }}
                      className="absolute right-0 mt-3.5 w-80 bg-white border border-slate-200/80 rounded-2xl shadow-xl shadow-indigo-100/40 z-50 overflow-hidden font-sans"
                    >
                      <div className="p-3.5 border-b border-slate-100 flex items-center justify-between bg-slate-50">
                        <span className="font-bold text-slate-800 text-xs tracking-tight">Community Alerts</span>
                        {notifications.some(n => !n.read) && (
                          <button
                            onClick={async () => {
                              if (userId) {
                                await markAllNotificationsAsRead(userId, notifications);
                              }
                            }}
                            className="text-[10px] font-extrabold text-indigo-600 hover:text-indigo-700 flex items-center gap-1 cursor-pointer"
                          >
                            <CheckSquare className="w-3 h-3" />
                            <span>Mark all read</span>
                          </button>
                        )}
                      </div>

                      <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                        {notifications.length === 0 ? (
                          <div className="py-8 px-4 text-center text-slate-400 text-xs flex flex-col items-center gap-2">
                            <span className="text-xl">🔔</span>
                            <p className="font-semibold text-[11px] text-slate-500">No updates yet</p>
                            <p className="text-[10px] text-slate-400">You will be notified here when issues you confirm or report get status updates.</p>
                          </div>
                        ) : (
                          notifications.map((notif) => (
                            <button
                              key={notif.id}
                              onClick={async () => {
                                if (userId) {
                                  await markNotificationAsRead(userId, notif.id);
                                }
                                setShowNotificationsDropdown(false);
                                // Deep link to selecting this issue
                                const matched = issues.find(i => i.id === notif.issueId);
                                if (matched) {
                                  handleSelectIssue(matched);
                                  // Scroll slightly to the detail panel focus target
                                  setTimeout(() => {
                                    const el = document.getElementById("detail-panel-focus-target");
                                    if (el) {
                                      el.scrollIntoView({ behavior: "smooth", block: "start" });
                                    }
                                  }, 100);
                                }
                              }}
                              className={`w-full p-3 text-left transition-all hover:bg-slate-50/80 cursor-pointer flex gap-2.5 items-start ${
                                !notif.read ? "bg-indigo-50/20" : "bg-white"
                              }`}
                            >
                              <div className="mt-0.5 shrink-0">
                                {notif.status === "Verified" && <span className="text-xs">🚨</span>}
                                {notif.status === "In Progress" && <span className="text-xs">🛠️</span>}
                                {notif.status === "Resolved" && <span className="text-xs">✅</span>}
                              </div>
                              <div className="space-y-0.5 min-w-0 flex-1">
                                <div className="flex items-center justify-between gap-2">
                                  <p className={`text-[11px] truncate leading-tight ${!notif.read ? "font-bold text-slate-800" : "font-semibold text-slate-500"}`}>
                                    {notif.title}
                                  </p>
                                  {!notif.read && (
                                    <span className="h-1.5 w-1.5 rounded-full bg-indigo-600 shrink-0" />
                                  )}
                                </div>
                                <p className="text-[10px] text-slate-500 line-clamp-2 leading-normal">
                                  {notif.body}
                                </p>
                                <p className="text-[9px] text-slate-400 font-mono font-medium">
                                  {new Date(notif.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                </p>
                              </div>
                            </button>
                          ))
                        )}
                      </div>
                    </motion.div>
                  </>
                )}
              </AnimatePresence>
            </div>
          </div>

        </div>
      </header>

      {/* ERROR NOTICE CONTAINER */}
      {error && (
        <div className="bg-red-50 border-b border-red-100 py-3 px-4 text-center text-xs text-red-800 flex items-center justify-center gap-2">
          <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
          <span>{error}</span>
          <button onClick={() => setError(null)} className="underline font-bold ml-2">Dismiss</button>
        </div>
      )}

      {/* MAIN CONTAINER PANEL */}
      <main className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 flex-1 flex flex-col gap-6">
        
        {/* VIEW 1: REPORT MODE (Full Page Form for clear, mobile-friendly focus) */}
        {viewMode === "report" ? (
          <div className="space-y-4">
            <button
              onClick={() => setViewMode("explore")}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-slate-800 border border-slate-200 px-3 py-1.5 bg-white rounded-xl shadow-sm transition-colors cursor-pointer"
            >
              ← Back to Map Explorer
            </button>
            <ReportIssueForm
              userId={userId || ""}
              userProfile={userProfile}
              allIssues={issues}
              onSuccess={() => {
                setViewMode("explore");
                handleRefreshData();
              }}
              onCancel={() => setViewMode("explore")}
              onSelectExistingIssue={(issueId) => {
                setViewMode("explore");
                const matched = issues.find(i => i.id === issueId);
                if (matched) setSelectedIssue(matched);
              }}
            />
          </div>
        ) : (
          
          // VIEW 2: EXPLORE MODE (Map & Feeds Panels)
          <div className="flex-1 flex flex-col gap-6">
            
            {/* Action Bar & Tab Toggles */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
              
              {/* Toggles */}
              <div className="flex bg-slate-100 p-1 rounded-2xl border border-slate-200/85 shadow-sm max-w-max">
                <button
                  onClick={() => {
                    setActiveTab("list");
                    setSelectedIssue(null);
                  }}
                  className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    activeTab === "list" && !selectedIssue
                      ? "bg-white text-slate-800 shadow-sm"
                      : "text-slate-500 hover:text-slate-850"
                  }`}
                >
                  <MapIcon className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Map & Feed</span>
                </button>
                <button
                  onClick={() => {
                    setActiveTab("analytics");
                    setSelectedIssue(null);
                  }}
                  className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    activeTab === "analytics" && !selectedIssue
                      ? "bg-white text-slate-800 shadow-sm"
                      : "text-slate-500 hover:text-slate-850"
                  }`}
                >
                  <LayoutDashboard className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Civic Stats & Leaderboard</span>
                </button>
              </div>

              {/* REPORT TRIGGER BUTTON WITH FIRST-TIME WELCOME TOOLTIP */}
              <div className="relative">
                {((userProfile?.issuesReported || 0) === 0) && (
                  <div className="absolute bottom-full mb-3 left-1/2 -translate-x-1/2 bg-amber-50 border border-amber-250 text-amber-900 text-xs font-bold px-3 py-2 rounded-xl shadow-lg flex items-center gap-2 whitespace-nowrap animate-bounce z-10">
                    <span className="text-sm">👋</span>
                    <span>Spot your first issue here!</span>
                    <div className="absolute top-full left-1/2 -translate-x-1/2 -mt-1 w-2.5 h-2.5 bg-amber-50 border-r border-b border-amber-250 rotate-45" />
                  </div>
                )}
                
                <button
                  onClick={() => {
                    setSelectedIssue(null);
                    setViewMode("report");
                  }}
                  className="inline-flex items-center justify-center gap-2 py-2.5 px-5 bg-indigo-600 hover:bg-indigo-700 active:scale-[0.98] text-white rounded-xl text-sm font-bold shadow-lg shadow-indigo-100/50 transition-all cursor-pointer"
                >
                  <Plus className="w-4 h-4 shrink-0" />
                  <span>Report an Issue</span>
                </button>
              </div>

            </div>

            {/* Split Screen Panel Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start flex-1 min-h-[500px]">
              
              {/* LEFT COLUMN: Map Explorer (60% Desktop Width, hidden in standalone Analytics page) */}
              <div className={`lg:col-span-7 h-[360px] lg:h-[600px] transition-all ${
                activeTab === "analytics" ? "hidden" : "block"
              }`}>
                <MapComponent
                  issues={issues}
                  selectedIssueId={selectedIssue?.id}
                  onSelectIssue={handleSelectIssue}
                  reportingMode={false}
                />
              </div>

              {/* RIGHT COLUMN: Swapping Detail Cards or Lists */}
              <div className={`transition-all ${
                activeTab === "analytics" ? "lg:col-span-12" : "lg:col-span-5"
              }`}>
                
                {/* 1. Show Detailed View if active */}
                {selectedIssue ? (
                  <div className="space-y-4" id="detail-panel-focus-target">
                    <button
                      onClick={() => setSelectedIssue(null)}
                      className="inline-flex items-center gap-1 text-xs font-bold text-slate-500 hover:text-slate-850 bg-white px-3 py-1.5 rounded-xl border border-slate-200/80 shadow-sm transition-all cursor-pointer"
                    >
                      ← Back to Issues Feed
                    </button>
                    <IssueDetails
                      issue={selectedIssue}
                      userId={userId || ""}
                      userProfile={userProfile}
                      onRefresh={handleRefreshData}
                      onClose={() => setSelectedIssue(null)}
                    />
                  </div>
                ) : (
                  
                  // 2. Swapping Tab Views (Feed List vs Analytics)
                  <div>
                    {activeTab === "list" ? (
                      <div className="space-y-4">
                        <div className="space-y-1">
                          <h2 className="text-base font-bold text-slate-800">Active Neighborhood Problems</h2>
                          <p className="text-xs text-slate-400 font-semibold">Verify or add status updates to help city crews tackle local issues.</p>
                        </div>
                        <IssueFeed
                          issues={issues}
                          selectedIssueId={selectedIssue?.id}
                          onSelectIssue={handleSelectIssue}
                        />
                      </div>
                    ) : (
                      <div className="space-y-4">
                        <div className="space-y-1">
                          <h2 className="text-base font-bold text-slate-800">Civic Dashboard</h2>
                          <p className="text-xs text-slate-400 font-semibold">Empowering citizens through transparent data and civic action trackers.</p>
                        </div>
                        <DashboardView
                          allIssues={issues}
                          leaderboard={leaderboard}
                          userProfile={userProfile}
                        />
                      </div>
                    )}
                  </div>
                )}

              </div>

            </div>

          </div>
        )}

      </main>

      {/* CIVIC TECH HUMBLE FOOTER */}
      <footer className="bg-white border-t border-slate-200/80 mt-auto py-6">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row items-center justify-between gap-4 text-xs text-slate-400">
          <div>
            <p className="font-semibold text-slate-500">SpotIt — Collaborative Community Repair</p>
            <p className="mt-0.5">Powered by Google Gemini AI, Cloud Firestore and Firebase Auth.</p>
          </div>
          <div className="flex items-center gap-4 font-semibold text-slate-400">
            <span>Spot it. Report it. Fix it.</span>
          </div>
        </div>
      </footer>

    </div>
  );
}
