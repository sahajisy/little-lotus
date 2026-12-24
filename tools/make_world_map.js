// Turns Natural Earth's 1:110m land outline (public domain, via the world-atlas npm package)
// into one SVG path for the map questions: plate carrée, x = longitude + 180, y = 84 - latitude,
// Antarctica cropped off (latitudes 84 to -58). Writes app/world.js.
// Usage: npm install world-atlas@2 topojson-client@3 (in any folder), then
//        NODE_PATH=<that folder>/node_modules node tools/make_world_map.js
const fs = require("fs"), path = require("path");
const topo = require("world-atlas/land-110m.json"), { feature } = require("topojson-client");
const land = feature(topo, topo.objects.land);
const r = v => Math.round(v * 10) / 10;
let d = "";
for (const poly of land.features[0].geometry.coordinates) for (const ring of poly) {
  const pts = ring.filter(([, lat]) => lat > -58).map(([lon, lat]) => [r(lon + 180), r(84 - lat)]);
  if (pts.length < 3) continue;
  const out = pts.filter((p, i) => i === 0 || p[0] !== pts[i - 1][0] || p[1] !== pts[i - 1][1]);
  d += "M" + out.map(p => p.join(" ")).join("L") + "Z";
}
fs.writeFileSync(path.join(__dirname, "..", "app", "world.js"),
  "// World land outline from Natural Earth (public domain), 1:110m. Made by tools/make_world_map.js.\nwindow.SY_WORLD = { w: 360, h: 142, d: " + JSON.stringify(d) + " };\n");
console.log("path bytes", d.length);
