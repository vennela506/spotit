# SpotIt — Hyperlocal Problem Solver

### "Spot it. Report it. Fix it."

SpotIt is a modern civic-tech web application built to empower citizens to collaboratively report, verify, track, and resolve local municipal and community issues (such as potholes, water leaks, broken streetlights, or trash accumulation) using AI-powered automation and responsive mapping.

---

## 📖 The Problem & The Solution

### The Problem
Neighborhood infrastructure failures (like hazardous road defects or damaged utilities) often go unreported or get delayed because reporting systems are fragmented, difficult to track, lack transparency, and require manual classification which deters on-the-go citizens.

### The Solution: SpotIt
SpotIt lets any citizen snap a photo of a problem, add an optional description, and submit. The platform uses **Google Gemini AI** to automatically categorize the problem, justify a safety severity rating, generate a descriptive title, and tag coordinates using the browser's GPS. Citizens can upvote existing reports ("I Spotted This Too") to prevent duplicate clutter and trigger community-verification status escalations.

---

## 🚀 Key Features

1. **Image-Based AI Reporting**: Take a live camera snap or upload a photo to file an issue.
2. **Gemini Multimodal Categorization**: Automatic classification into one of six categories:
   - Pothole
   - Water Leakage
   - Streetlight
   - Waste Management
   - Public Infrastructure
   - Other
3. **Automated Severity Scoring**: AI dynamically rates hazards (Low, Medium, High, Critical) with a written justification.
4. **Interactive Mapping**: Colorful maps displaying pins scaled by severity (Critical hazards pulse visually) with popup descriptors.
5. **Smart Duplicate Prevention**: Warns if a similar active issue is already reported within 100 meters.
6. **Community Verification**: Upvoting an existing issue increases its confirmation count, and reaching 5+ upvotes auto-escalates the status to "Community Verified."
7. **Resolution Pipeline**: Tracks progression (Reported → Verified → In Progress → Resolved) and supports uploading a "before and after" photo comparison.
8. **Gamified Spotter Scores**: Earn civic points for helping (reporting, verifying, and resolving) with an active top-citizens leaderboard.
9. **Interactive Dashboard**: Responsive data charts visualizing category distributions and resolution rates.

---

## 🛠️ Tech Stack & Google Technologies

- **Frontend**: React (functional components, hooks) with responsive, mobile-first Tailwind CSS.
- **Backend**: Full-stack Express.js proxy server (Node / TypeScript) serving Vite compilation.
- **AI Core**: **Google Gemini API** (using the modern `@google/genai` TypeScript SDK on the secure server) to process image buffer inputs and request strict schema-valid JSON outcomes.
- **Database**: **Cloud Firestore** for structured, real-time persistence of issues, history logs, comments, and user stats.
- **Authentication**: **Firebase Anonymous Authentication** to instantly track user identities and scores without registration friction.
- **Maps**: Interactive, light, paid-key-free leaflet map (OpenStreetMap Voyager) for full coordinate rendering.
- **Build System**: Google AI Studio for seamless full-stack bundling and Cloud Run server hosting.
