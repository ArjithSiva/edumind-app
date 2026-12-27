/* Extracted EduMind AI Motion presets (Direction A — Navy & Brand Blue) */
export const EASE_OUT_EXPO = [0.22, 1, 0.36, 1];

export const pageMotion = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.28, ease: EASE_OUT_EXPO },
};

export const listMotion = {
  animate: { transition: { staggerChildren: 0.045 } },
};

export const itemMotion = {
  initial: { opacity: 0, y: 10 },
  animate: { opacity: 1, y: 0, transition: { duration: 0.3, ease: EASE_OUT_EXPO } },
};

export const springControl = {
  type: "spring",
  stiffness: 420,
  damping: 30,
};

export const switchSpring = {
  type: "spring",
  stiffness: 500,
  damping: 32,
  mass: 0.8,
};

export const popoverMotion = {
  initial: { opacity: 0, y: 6, scale: 0.97 },
  animate: { opacity: 1, y: 0, scale: 1, transition: { duration: 0.16, ease: EASE_OUT_EXPO } },
  exit: { opacity: 0, y: 4, scale: 0.97, transition: { duration: 0.12, ease: EASE_OUT_EXPO } },
};

export const accordionMotion = {
  initial: { opacity: 0, y: -4 },
  animate: { opacity: 1, y: 0, transition: { duration: 0.2, ease: EASE_OUT_EXPO } },
  exit: { opacity: 0, y: -4, transition: { duration: 0.14, ease: EASE_OUT_EXPO } },
};

export const tapScale = { scale: 0.97 };
