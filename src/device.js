// Petit écran (téléphone) : textures et ombres allégées, caméra et gestes adaptés
const W = typeof window === 'undefined' ? null : window;
export const SMALL = !!W && Math.min(W.innerWidth, W.innerHeight) <= 600;
// Un doigt bouge toujours un peu : tolérance plus large qu'à la souris
export const tapped = e => e.delta <= (e.nativeEvent?.pointerType === 'touch' ? 14 : 6);
