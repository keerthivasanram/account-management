import React, { useEffect, useRef, useState } from 'react';

const canUseWebGL = () => {
  try {
    const c = document.createElement('canvas');
    return Boolean(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
  } catch {
    return false;
  }
};

const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/**
 * Live 3D KLARVES chevrons. Shows `fallback` (the still artwork) until the first 3D frame is
 * ready, and keeps it when WebGL isn't available. With "reduce motion" the scene renders once
 * and stays still. three.js is loaded only when this component mounts.
 */
export const Chevron3D = ({ variant = 'hero', fallback = null, className = '', label }) => {
  const canvasRef = useRef(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!canUseWebGL()) { setFailed(true); return undefined; }
    let scene;
    let cancelled = false;
    import('./chevronScene')
      .then(({ createChevronScene }) => {
        if (cancelled || !canvasRef.current) return;
        scene = createChevronScene(canvasRef.current, { variant, animate: !prefersReducedMotion() });
        requestAnimationFrame(() => !cancelled && setReady(true));
      })
      .catch(() => !cancelled && setFailed(true));
    return () => { cancelled = true; scene?.dispose(); };
  }, [variant]);

  return (
    // Positioned by the caller (e.g. "absolute inset-0" or "relative w-20 h-16"); children fill it
    <div className={/\b(absolute|fixed|relative|sticky)\b/.test(className) ? className : `relative ${className}`}
      role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      {fallback && (
        <div className={`absolute inset-0 transition-opacity duration-700 ${ready && !failed ? 'opacity-0' : 'opacity-100'}`}>{fallback}</div>
      )}
      {!failed && (
        <canvas ref={canvasRef} data-chevron3d={variant}
          className={`absolute inset-0 w-full h-full transition-opacity duration-700 ${ready ? 'opacity-100' : 'opacity-0'}`} />
      )}
    </div>
  );
};

export default Chevron3D;
