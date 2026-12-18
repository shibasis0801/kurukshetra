// Older versions wrote the whole settings object even for a volume change.
// Carry forward distinct choices and mark explicit changes from this version.
export function initialQuality(saved, touch) {
  const mode = saved?.quality
  if (!['max', 'ultra', 'auto', 'balanced', 'fast'].includes(mode)) return 'max'
  return !saved.qualityChosen && mode === (touch ? 'fast' : 'auto') ? 'max' : mode
}

// Landscape stage, including the turned phone shell. Neither CSS pixels nor
// frame time limit a fixed raster. Fit the entire view inside the 8K frame.
export function maximumSize(aspect, limit, width = 7680) {
  const w = Math.max(1, Math.round(Math.min(width, limit, Math.min(limit, width * 9 / 16) * aspect)))
  return [w, Math.max(1, Math.round(w / aspect))]
}

export const fullDetail = (q) => q === 'max' || q === 'photo'
