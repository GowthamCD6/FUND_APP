import { useEffect } from 'react';
import Lenis from 'lenis';
import 'lenis/dist/lenis.css';

const GlobalSlowScroll = ({ children }) => {
  useEffect(() => {
    const lenis = new Lenis({
      lerp: 0.04,
      smoothWheel: true,
      wheelMultiplier: 0.35,
      touchMultiplier: 0.35,
      allowNestedScroll: true,
      prevent: (node) => {
        const el = node?.nodeType === 1 ? node : node?.parentElement;
        return Boolean(
          el?.closest?.('[data-lenis-prevent], .admin-page-scroll, .sidebar-nav-scroll, .modal-overlay, [role="dialog"]')
        );
      },
      virtualScroll: (e) => {
        e.deltaY = Math.max(-30, Math.min(30, e.deltaY));
      },
    });

    window.__dkLenis = lenis;
    window.dispatchEvent(new CustomEvent('dk-lenis-ready', { detail: lenis }));

    let rafId;
    function raf(time) {
      lenis.raf(time);
      rafId = requestAnimationFrame(raf);
    }
    rafId = requestAnimationFrame(raf);

    return () => {
      cancelAnimationFrame(rafId);
      lenis.destroy();
      if (window.__dkLenis === lenis) {
        delete window.__dkLenis;
      }
    };
  }, []);

  return children;
};

export default GlobalSlowScroll;
