/** Ortak sahne geometrisi: her oda TEK sanal kamera (tek kaçış noktalı perspektif).
 *  Dünya: x cm yanal (kaçış noktasının altında 0), z cm arka duvardan kameraya doğru, h cm yerden yükseklik. */
export type CameraProfile = {
  horizon: number;  // ufuk / kaçış noktası y (1024x572 tuvalde)
  vpX: number;      // kaçış noktası x
  backY: number;    // arka duvar-zemin birleşimi y
  s0: number;       // arka duvarda 1 cm = px
  D: number;        // kameranın arka duvara uzaklığı, cm
  viewBox?: [number, number, number, number]; // oda kadrajı (16:9 korunur)
};
export const kz = (c: CameraProfile, z: number) => 1 / (1 - z / c.D);
/** zemin/yükseklik noktası -> ekran (x, y) ve o derinlikte 1 cm'nin px karşılığı */
export function project(c: CameraProfile, x: number, z: number, h = 0) {
  const k = kz(c, z); const s = c.s0 * k;
  return { x: c.vpX + x * s, y: c.horizon + (c.backY - c.horizon) * k - h * s, s };
}
/** zeminde derinlik yönündeki 1 cm'nin dikey px'i / yanal 1 cm'nin px'i (gölge elipsinin basıklığı) */
export const squash = (c: CameraProfile, z: number) => (c.backY - c.horizon) * kz(c, z) / (c.D * c.s0);
