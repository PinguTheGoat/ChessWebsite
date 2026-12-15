(() => {
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (prefersReducedMotion) return;

  function initMotion() {
    if (typeof window.gsap === 'undefined') return;

    const gsap = window.gsap;
    const ScrollTrigger = window.ScrollTrigger;
    if (ScrollTrigger) {
      gsap.registerPlugin(ScrollTrigger);
    }

    // Entrance animations for above-the-fold hero elements
    const heroItems = document.querySelectorAll('[data-animate="hero"]');
    if (heroItems.length) {
      gsap.from(heroItems, {
        y: 22,
        opacity: 0,
        duration: 0.7,
        stagger: 0.09,
        ease: 'power3.out',
        clearProps: 'transform,opacity',
      });
    }

    if (!ScrollTrigger) return;

    // Fade-up individual sections/cards
    document.querySelectorAll('[data-animate="fade-up"]').forEach((el) => {
      gsap.from(el, {
        y: 26,
        opacity: 0,
        duration: 0.6,
        ease: 'power3.out',
        clearProps: 'transform,opacity',
        scrollTrigger: {
          trigger: el,
          start: 'top 88%',
          once: true,
        },
      });
    });

    // Staggered grids/lists
    document.querySelectorAll('[data-animate="stagger"]').forEach((group) => {
      const children = group.children;
      if (!children.length) return;
      gsap.from(children, {
        y: 20,
        opacity: 0,
        duration: 0.5,
        stagger: 0.07,
        ease: 'power3.out',
        clearProps: 'transform,opacity',
        scrollTrigger: {
          trigger: group,
          start: 'top 86%',
          once: true,
        },
      });
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initMotion);
  } else {
    initMotion();
  }
})();
