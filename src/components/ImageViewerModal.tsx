import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import { 
  X, 
  ZoomIn, 
  ZoomOut, 
  RotateCw, 
  Maximize2, 
  RefreshCw,
  Folder,
  Activity,
  AlertCircle
} from "lucide-react";

interface ImageViewerModalProps {
  isOpen: boolean;
  onClose: () => void;
  imageUrl: string;
  title: string;
  description: string;
  category?: string;
  status?: string;
  badgeLabel?: string;
}

export default function ImageViewerModal({
  isOpen,
  onClose,
  imageUrl,
  title,
  description,
  category,
  status,
  badgeLabel
}: ImageViewerModalProps) {
  const [scale, setScale] = useState(1);
  const [rotation, setRotation] = useState(0);

  // Reset transforms when image changes or modal is closed/opened
  useEffect(() => {
    setScale(1);
    setRotation(0);
  }, [imageUrl, isOpen]);

  // Handle escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    if (isOpen) {
      window.addEventListener("keydown", handleKeyDown);
    }
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, onClose]);

  const handleZoomIn = (e: React.MouseEvent) => {
    e.stopPropagation();
    setScale((prev) => Math.min(prev + 0.25, 3));
  };

  const handleZoomOut = (e: React.MouseEvent) => {
    e.stopPropagation();
    setScale((prev) => Math.max(prev - 0.25, 0.5));
  };

  const handleRotate = (e: React.MouseEvent) => {
    e.stopPropagation();
    setRotation((prev) => (prev + 90) % 360);
  };

  const handleReset = (e: React.MouseEvent) => {
    e.stopPropagation();
    setScale(1);
    setRotation(0);
  };

  const handleOpenOriginal = (e: React.MouseEvent) => {
    e.stopPropagation();
    window.open(imageUrl, "_blank", "noopener,noreferrer");
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
          className="fixed inset-0 z-[9999] flex flex-col justify-between bg-slate-950/95 backdrop-blur-md p-4 md:p-6 select-none"
          onClick={onClose}
        >
          {/* Top Control Bar */}
          <div className="flex items-center justify-between gap-4 z-10 w-full max-w-7xl mx-auto">
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-extrabold uppercase tracking-widest bg-indigo-500/25 border border-indigo-500/30 text-indigo-200 px-3 py-1 rounded-md">
                🔍 HIGH RES INSPECTION
              </span>
              {badgeLabel && (
                <span className="text-[10px] font-extrabold uppercase tracking-widest bg-emerald-500/25 border border-emerald-500/30 text-emerald-200 px-3 py-1 rounded-md">
                  {badgeLabel}
                </span>
              )}
            </div>

            {/* Interactive Image Controls */}
            <div className="flex items-center gap-1.5 md:gap-2">
              <button
                type="button"
                onClick={handleZoomIn}
                className="p-2 hover:bg-white/10 rounded-xl text-slate-300 hover:text-white transition-all border border-transparent hover:border-white/10"
                title="Zoom In"
              >
                <ZoomIn className="w-4 h-4 md:w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={handleZoomOut}
                className="p-2 hover:bg-white/10 rounded-xl text-slate-300 hover:text-white transition-all border border-transparent hover:border-white/10"
                title="Zoom Out"
              >
                <ZoomOut className="w-4 h-4 md:w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={handleRotate}
                className="p-2 hover:bg-white/10 rounded-xl text-slate-300 hover:text-white transition-all border border-transparent hover:border-white/10"
                title="Rotate 90°"
              >
                <RotateCw className="w-4 h-4 md:w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={handleReset}
                className="p-2 hover:bg-white/10 rounded-xl text-slate-300 hover:text-white transition-all border border-transparent hover:border-white/10"
                title="Reset Image State"
              >
                <RefreshCw className="w-4 h-4 md:w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={handleOpenOriginal}
                className="p-2 hover:bg-white/10 rounded-xl text-slate-300 hover:text-white transition-all border border-transparent hover:border-white/10"
                title="Open Original in New Tab"
              >
                <Maximize2 className="w-4 h-4 md:w-5 h-5" />
              </button>
              <div className="w-[1px] h-6 bg-white/10 mx-1 hidden sm:block" />
              <button
                type="button"
                onClick={onClose}
                className="p-2 bg-white/10 hover:bg-rose-600 rounded-xl text-white transition-all border border-white/10 hover:border-rose-500 hover:scale-105"
                title="Close Viewer (Esc)"
              >
                <X className="w-4 h-4 md:w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Canvas Area with Centered Zoomable Image */}
          <div className="flex-1 flex items-center justify-center overflow-hidden relative w-full my-4">
            <motion.div
              style={{
                scale,
                rotate: `${rotation}deg`
              }}
              className="relative max-w-full max-h-[75vh] md:max-h-[80vh] flex items-center justify-center cursor-zoom-out"
              onClick={onClose}
              layout
            >
              <img
                src={imageUrl}
                alt={title}
                referrerPolicy="no-referrer"
                className="max-w-full max-h-[70vh] md:max-h-[78vh] object-contain rounded-2xl shadow-2xl border border-white/5 pointer-events-auto"
                onClick={(e) => e.stopPropagation()} // Let clicking actual image zoom in/out or do nothing, click backdrop to close
              />
            </motion.div>
          </div>

          {/* Bottom Context Info Sheet */}
          <motion.div
            initial={{ y: 50, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 50, opacity: 0 }}
            transition={{ type: "spring", stiffness: 300, damping: 30 }}
            className="w-full max-w-3xl mx-auto bg-slate-900/80 border border-white/10 rounded-3xl p-5 md:p-6 backdrop-blur-md text-white z-10 pointer-events-auto shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                {category && (
                  <span className="text-[9px] font-extrabold uppercase tracking-wider bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 px-2.5 py-1 rounded-full flex items-center gap-1">
                    <Folder className="w-3 h-3" />
                    <span>{category}</span>
                  </span>
                )}
                {status && (
                  <span className="text-[9px] font-extrabold uppercase tracking-wider bg-slate-800 text-slate-300 border border-slate-700 px-2.5 py-1 rounded-full flex items-center gap-1">
                    <Activity className="w-3 h-3" />
                    <span>{status}</span>
                  </span>
                )}
              </div>

              <div className="space-y-1.5">
                <h2 className="text-base md:text-lg font-bold tracking-tight text-white font-display flex items-center gap-2">
                  <AlertCircle className="w-5 h-5 text-indigo-400 shrink-0" />
                  <span>{title}</span>
                </h2>
                <p className="text-xs md:text-sm text-slate-350 leading-relaxed max-h-[80px] overflow-y-auto pr-1">
                  {description}
                </p>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
