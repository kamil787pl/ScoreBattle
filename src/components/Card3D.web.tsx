import { type ReactNode, useEffect, useRef, useState } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { CardBack, Flip, buzz, still } from './fx';

let gl: boolean | undefined;
const canGL = () => (gl ??= (() => { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') ?? c.getContext('webgl')); } catch { return false; } })());
const PAD = 0.3; // zapas płótna wokół karty na obrót i uniesienie

/** Odsłona kupionej karty w 3D (Three.js, ładowane dopiero przy pierwszej odsłonie). Bez WebGL, przy „ogranicz ruch” albo przy błędzie: zwykły Flip. */
export function Card3D({ children, delay = 0, rare, style }: { children: ReactNode; delay?: number; rare?: boolean; style?: StyleProp<ViewStyle> }) {
  const [flat, setFlat] = useState(() => still || !canGL());
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [drawn, setDrawn] = useState(false);
  const front = useRef<HTMLElement>(null), back = useRef<HTMLElement>(null), canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (flat || !size) return;
    let dead = false, stop: (() => void) | undefined;
    import('./card3d-gl')
      .then((m) => m.mountCard3D({
        canvas: canvas.current!, front: front.current!, back: back.current!,
        w: size.w, h: size.h, pad: size.w * PAD, rare: !!rare, delay,
        onFlip: rare ? buzz.win : buzz.hit, onReady: () => { if (!dead) setDrawn(true); },
      }))
      .then((s) => { if (dead) s(); else stop = s; })
      .catch((e) => { console.warn('Karta 3D: wracam do zwykłej odsłony', e); if (!dead) setFlat(true); });
    return () => { dead = true; stop?.(); };
  }, [flat, size, rare, delay]);
  if (flat) return <Flip delay={drawn ? 0 : delay} rare={rare} style={style}>{children}</Flip>;
  const pad = size ? size.w * PAD : 0;
  return (
    <View style={[style, { boxShadow: 'none' }]} onLayout={(e) => { const { width: w, height: h } = e.nativeEvent.layout; if (!size && w && h) setSize({ w, h }); }}>
      <View style={{ opacity: 0 }} pointerEvents="none"><View ref={front as never}>{children}</View></View>
      <View ref={back as never} pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: drawn ? 0 : 1 }]}><CardBack /></View>
      {size && <canvas ref={canvas} aria-label="Nowa karta" style={{ position: 'absolute', left: -pad, top: -pad, width: size.w + 2 * pad, height: size.h + 2 * pad, pointerEvents: 'none' }} />}
    </View>
  );
}
