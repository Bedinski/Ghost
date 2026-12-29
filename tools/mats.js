// Close views of what is built on a map, to judge the surfaces. mats(T, 'name', [[x, z, distance, direction in degrees, height above ground, fov], ..])
export async function mats(T, name, L, w = 960, h = 540, cols = 3) {
  const g = T.g, V = L.map(([x, z, d, a, up = 1.7, fov = 45, look = 1.3]) => { const t = a * Math.PI / 180, ex = x + Math.cos(t) * d, ez = z + Math.sin(t) * d; return [[ex, up, ez], [x, look, z], fov]; });
  return T.sheet(name, V, w, h, cols);
}
