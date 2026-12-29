// Draws what's in data.js. State lives in the URL hash, so any view can be linked to:
// #view=diff&tags=pmmg,workshop&node=table

const NS = "http://www.w3.org/2000/svg"
const views = ["2025", "diff", "2026"]
const state = { view: "diff", tags: new Set(), node: null, hover: null, zoom: null }

// Kept inside the SVG so "Save SVG" gives a file which stands alone
const svgCSS = `
  text { font: 400 14px Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif; fill: var(--theme-fg); text-anchor: middle; dominant-baseline: central; }
  .tagtext { font-size: 15px; font-weight: 600; }
  .tag { fill: var(--theme-keyLight); }
  .outline { fill: var(--theme-a_table); stroke: var(--theme-keyStrong); stroke-width: 2; }
  .outline.soft { fill: var(--theme-a_tableAlt); stroke: none; }
  .outline.inner { fill: var(--theme-a_table); }
  .outline.gone { fill: none; stroke: var(--theme-alt3); stroke-width: 2; stroke-dasharray: 10 7; }
  .edge path { fill: none; stroke: var(--line); stroke-width: 3; stroke-linecap: round; }
  .head { fill: none; stroke: var(--line); stroke-width: 3; stroke-linecap: round; stroke-linejoin: round; }
  .head.new { stroke: var(--added); } .head.dim { stroke: var(--dim); }
  .gap { fill: var(--theme-a_bgAlt); }
  .shape { fill: var(--theme-a_bgAlt); stroke: var(--theme-alwaysDark); stroke-width: 2.5; }
  .shape.dashed { stroke-dasharray: 12 7; }
  .shape.back { fill: var(--theme-key); }
  .icon { fill: none; stroke: var(--theme-alwaysDark); stroke-width: 1.75; stroke-linecap: round; stroke-linejoin: round; }
  .icon .screen { fill: var(--theme-a_bg); } .icon .stand { fill: var(--theme-key); }
  .icon .glyph { stroke: var(--theme-keyStrong); stroke-width: 2.25; }
  .face { fill: var(--theme-keyStrong); }
  .mark { stroke: var(--theme-alwaysDark); stroke-width: 1.5; }
  .name { font-style: italic; font-size: 13px; text-anchor: start; text-transform: uppercase; }
  .node { cursor: pointer; }
  .badge text { font-size: 11.5px; font-weight: 700; }
  .added .shape { stroke: var(--added); } .added .badge rect, .added .shape.back { fill: var(--theme-alt1); }
  .removed .shape { stroke: var(--theme-alt3); stroke-dasharray: 8 6; } .removed .badge rect { fill: var(--gone); } .removed .shape.back { fill: var(--gone); }
  .changed .shape { stroke: var(--changed); } .changed .badge rect, .changed .shape.back { fill: var(--theme-subBrand); }
  .edge.added path { stroke: var(--added); }
  .node.quiet { opacity: .25; }
  .edge.quiet path { stroke: var(--dim); }
  .label.quiet { opacity: .4; }
  .node.chosen .shape { stroke-width: 5; }
  @media (prefers-reduced-motion: no-preference) { .settled .node { transition: transform .45s ease; } }
`

// The part of the canvas in use
const [frameX, frameY, frameWidth, frameHeight] = [36, 40, 1756, 1926]

// ---- What the data means ----

/** Which years something is in, from its `only` */
const inYear = (item, year) => !item.only || String(item.only) === year
/** What's drawn in a view. The diff is 2026 plus the nodes which went away. */
const nodeShown = (n) => (state.view === "diff" ? true : inYear(n, state.view))
const edgeShown = (e) => inYear(e, state.view === "2025" ? "2025" : "2026")
const groupShown = (g) => (g.inDiff && state.view === "diff") || (g.only === "diff" ? state.view === "diff" : inYear(g, state.view === "2025" ? "2025" : "2026"))
const forYear = (item, key) => item[key + (state.view === "2025" ? "2025" : "2026")] ?? item[key]

const statusOf = (n) => (n.only === 2026 ? "added" : n.only === 2025 ? "removed" : n.change ? "changed" : "same")
const list = (v) => (Array.isArray(v) ? v : [v])
/** Node IDs at one end of an edge; a group such as the data layer stands for its members */
const ends = (v) => list(v).flatMap((id) => (GROUPS[id] ? GROUPS[id].members.filter((m) => inYear(NODES[m], state.view === "2025" ? "2025" : "2026")) : [id]))
const nameOf = (id) => (NODES[id] || GROUPS[id]).name
/** A node's tags in this view, leaving out any which didn't exist yet */
const tagsOf = (n) => n.tags.filter((t) => state.view !== "2025" || !TAGS[t].since)
const matchesTags = (id) => !state.tags.size || tagsOf(NODES[id]).some((t) => state.tags.has(t))
const positionOf = (n) => (state.view === "diff" && n.atDiff) || forYear(n, "at")

// ---- Drawing ----

function el(name, attrs = {}, ...children) {
  const node = document.createElementNS(NS, name)
  for (const [k, v] of Object.entries(attrs)) if (v !== undefined && v !== false) node.setAttribute(k, v)
  node.append(...children)
  return node
}

/** A line through points, with rounded corners */
function rounded(points, r = 20) {
  let d = `M${points[0]}`
  for (let i = 1; i < points.length - 1; i++) {
    const [a, b, c] = [points[i - 1], points[i], points[i + 1]]
    const before = Math.hypot(b[0] - a[0], b[1] - a[1]), after = Math.hypot(c[0] - b[0], c[1] - b[1])
    const along = (p, length) => { const t = Math.min(r, length / 2) / length; return [b[0] + (p[0] - b[0]) * t, b[1] + (p[1] - b[1]) * t] }
    d += ` L${along(a, before)} Q${b} ${along(c, after)}`
  }
  return `${d} L${points.at(-1)}`
}

function lines(text, x, y, gap = 20) {
  return text.map((t, i) => el("text", { x, y: y + (i - (text.length - 1) / 2) * gap }, t))
}

function cylinder(w, h, ry, cls) {
  const rx = w / 2
  return [
    el("path", { class: cls, d: `M0 ${ry} A${rx} ${ry} 0 0 1 ${w} ${ry} V${h - ry} A${rx} ${ry} 0 0 1 0 ${h - ry} Z` }),
    el("path", { class: cls, style: "fill:none", d: `M0 ${ry} A${rx} ${ry} 0 0 0 ${w} ${ry}` }),
  ]
}

/** A person's name under their computer, with a gap in any line behind it */
const caption = (name) => [el("rect", { class: "gap", x: 23 - name.length * 4, y: 51, width: name.length * 8 + 8, height: 22, rx: 8 }), ...lines([name], 27, 62)]

/** Each kind of node, drawn from 0,0 */
const shapes = {
  service: (n, w, h) => [
    ...(n.stack ? [el("rect", { class: "shape back", x: 8, y: 8, width: w, height: h, rx: 6 })] : []),
    el("rect", { class: "shape", width: w, height: h, rx: 6 }),
    el("use", { href: "#code", x: 20, y: (h - 39) / 2 }),
    el("text", { class: "name", x: 82, y: h / 2 }, n.label || n.name),
  ],
  box: (n, w, h) => [el("rect", { class: `shape${n.dashed ? " dashed" : ""}`, width: w, height: h, rx: 4 }), ...(n.through || []).map((y) => el("path", { class: "shape dashed", d: `M0 ${y} H${w}` })), ...lines(n.lines || [n.name], w / 2, h / 2)],
  cylinder: (n, w, h) => {
    const ry = n.ry || 20
    return [...cylinder(w, h, ry, `shape${n.dark ? " dark" : ""}`), ...lines(n.lines || [n.name], w / 2, h / 2 + ry / 2 + 1)]
  },
  queue: (n, w, h) => [
    el("path", { class: "shape", d: `M${w - 20} 0 H20 A20 ${h / 2} 0 0 0 20 ${h} H${w - 20}` }),
    el("ellipse", { class: "shape", cx: w - 20, cy: h / 2, rx: 20, ry: h / 2 }),
    ...lines([n.name], (w - 34) / 2, h / 2),
  ],
  person: (n) => [el("use", { href: "#computer" }), el("circle", { class: "face", cx: 27, cy: 14, r: 5.5 }), el("path", { class: "face", d: "M18 28 q0 -7 9 -7 q9 0 9 7 z" }), ...caption(n.name)],
  maker: (n) => [el("use", { href: "#computer" }), el("g", { class: "icon" }, el("path", { class: "glyph", d: "M20 11 l-7 8 l7 8 M34 11 l7 8 l-7 8" })), ...caption(n.name)],
}

/** The tag's mark. The shape differs as well as the colour. */
function mark(tag, x, y, r = 5.5) {
  const { colour, shape } = TAGS[tag]
  const attrs = { class: "mark", style: `fill:${colour}` }
  if (shape === "circle") return el("circle", { cx: x, cy: y, r, ...attrs })
  const side = r * 1.8
  return el("rect", { x: x - side / 2, y: y - side / 2, width: side, height: side, transform: shape === "diamond" ? `rotate(45 ${x} ${y})` : undefined, ...attrs })
}

const badgeText = { added: "New", removed: "Gone", changed: "Changed" }

const drawn = { nodes: {}, edges: [], groups: {} }
let svg, groupLayer, edgeLayer, labelLayer, nodeLayer

function build() {
  svg = el("svg", { xmlns: NS, viewBox: [frameX, frameY, frameWidth, frameHeight].join(" "), role: "group", "aria-label": "Architecture diagram" })
  const defs = el("defs")
  defs.innerHTML = `
    ${[["arrow", ""], ["arrow-added", "new"], ["arrow-quiet", "dim"]].map(([id, cls]) => `<marker id="${id}" viewBox="-14 -12 16 24" markerWidth="16" markerHeight="24" markerUnits="userSpaceOnUse" orient="auto-start-reverse" overflow="visible"><path class="head ${cls}" d="M-10 -10 L0 0 L-10 10"/></marker>`).join("")}
    <g id="code" class="icon"><rect class="screen" width="49" height="39" rx="3"/><path d="M0 11 H49"/><path d="M6 5.5h.01M11 5.5h.01M16 5.5h.01" stroke-width="2.5"/><path class="glyph" d="M18 19 L12 25 L18 31 M31 19 L37 25 L31 31 M27 18 L22 32"/></g>
    <g id="computer" class="icon"><path class="stand" d="M21 40 h12 l1 5 h-14 z"/><rect class="stand" x="13" y="43" width="28" height="5" rx="2.5"/><rect class="screen" width="54" height="40" rx="4"/></g>`
  groupLayer = el("g"); edgeLayer = el("g"); labelLayer = el("g"); nodeLayer = el("g")
  svg.append(
    el("style", {}, svgCSS), defs,
    el("rect", { x: frameX, y: frameY, width: frameWidth, height: frameHeight, style: "fill:var(--theme-a_bg)" }),
    groupLayer, edgeLayer, labelLayer, nodeLayer
  )

  for (const [id, g] of Object.entries(GROUPS)) {
    const outline = el("path", { class: `outline${g.soft ? " soft" : ""}` })
    const tag = el("g", {}, el("rect", { class: "tag", width: g.tagWidth, height: 22, rx: 5 }), el("text", { class: "tagtext", x: g.tagWidth / 2, y: 11 }, g.name))
    drawn.groups[id] = { g, outline, tag, root: el("g", {}, outline, tag) }
    groupLayer.append(drawn.groups[id].root)
  }

  drawn.edges = EDGES.map((e) => ({ e, root: el("g"), label: el("g") }))

  for (const [id, n] of Object.entries(NODES)) {
    const [, , w, h] = n.at || n.at2026
    const isPerson = n.kind === "person" || n.kind === "maker"
    const root = el("g", { class: `node ${n.kind}`, tabindex: 0, role: "button", "aria-label": `${n.name}. ${n.tags.join(", ")}` }, ...shapes[n.kind](n, w, h))
    const marks = el("g")
    root.append(marks)
    const status = badgeText[statusOf(n)]
    const width = status && status.length * 7 + 12
    const badge = el("g", { class: "badge" })
    if (status) badge.append(el("rect", { x: 8, y: -9, width, height: 18, rx: 4 }), el("text", { x: 8 + width / 2, y: 0.5 }, status))
    if (!isPerson) root.append(badge)
    root.addEventListener("click", () => set({ node: state.node === id ? null : id }))
    root.addEventListener("keydown", (ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); set({ node: state.node === id ? null : id }) } })
    root.addEventListener("pointerenter", () => { state.hover = id; paint() })
    root.addEventListener("pointerleave", () => { state.hover = null; paint() })
    drawn.nodes[id] = { n, root, badge, marks, isPerson }
    nodeLayer.append(root)
  }
  document.querySelector(".canvas").append(svg)
}

/** Brings the drawing in line with the state */
function paint() {
  const focus = state.hover || state.node
  const diff = state.view === "diff"
  const near = new Set(focus ? [focus] : [])
  const live = drawn.edges.filter(({ e }) => edgeShown(e))
  if (focus) for (const { e } of live) {
    if (ends(e.from).includes(focus)) ends(e.to).forEach((id) => near.add(id))
    if (ends(e.to).includes(focus)) ends(e.from).forEach((id) => near.add(id))
  }
  if (focus && diff) (NODES[focus].replacedBy || []).forEach((id) => near.add(id))
  const nodeQuiet = (id) => (focus ? !near.has(id) : !matchesTags(id))

  for (const { g, root, outline, tag } of Object.values(drawn.groups)) {
    root.style.display = groupShown(g) ? "" : "none"
    outline.setAttribute("class", ["outline", g.soft && "soft", g.inner && "inner", (g.only === "diff" || (g.inDiff && diff)) && "gone"].filter(Boolean).join(" "))
    const points = forYear(g, "points")
    outline.setAttribute("d", rounded(points.filter((p, i) => i === 0 || String(p) !== String(points[i - 1])).concat([points[0]]), 0) + " Z")
    tag.setAttribute("transform", `translate(${points[0][0] + 2} ${points[0][1] + 3})`)
  }

  const arriving = []
  for (const [id, { n, root, badge, marks, isPerson }] of Object.entries(drawn.nodes)) {
    const shown = nodeShown(n)
    // Only systems already on screen slide. One which is just appearing goes straight to its place
    if (shown && root.style.display === "none") {
      root.style.transition = "none"
      arriving.push(root)
    }
    root.style.display = shown ? "" : "none"
    if (!shown) continue
    const [x, y, w, h] = positionOf(n)
    const tags = isPerson ? [] : tagsOf(n)
    marks.replaceChildren(...tags.map((t, i) => mark(t, w - 9 - (tags.length - 1 - i) * 13, h)))
    root.style.transform = `translate(${x}px, ${y}px)`
    root.setAttribute("class", ["node", n.kind, diff && statusOf(n), nodeQuiet(id) && "quiet", state.node === id && "chosen"].filter(Boolean).join(" "))
    root.setAttribute("aria-pressed", state.node === id)
    badge.style.display = diff ? "" : "none"
  }

  if (arriving.length) svg.getBoundingClientRect()
  for (const root of arriving) root.style.transition = ""

  const layered = []
  for (const item of drawn.edges) {
    const { e, root, label } = item
    const shown = edgeShown(e)
    root.style.display = label.style.display = shown ? "" : "none"
    if (!shown) continue
    const touches = focus && (ends(e.from).includes(focus) || ends(e.to).includes(focus))
    const quiet = focus ? !touches : !(ends(e.from).some(matchesTags) && ends(e.to).some(matchesTags))
    const added = diff && e.only === 2026
    const marker = `url(#arrow${quiet ? "-quiet" : added ? "-added" : ""})`
    root.setAttribute("class", `edge${quiet ? " quiet" : ""}${added ? " added" : ""}`)
    root.replaceChildren(...forYear(e, "paths").map((points) => el("path", { d: rounded(points), "marker-end": e.arrow === false ? undefined : marker, "marker-start": e.both ? marker : undefined })))
    label.setAttribute("class", `label${quiet ? " quiet" : ""}`)
    label.replaceChildren(...(forYear(e, "labels") || []).flatMap(({ x, y, width, text }) => {
      const height = text.length * 20 + 4
      return [el("rect", { class: "gap", x: x - width / 2 - 3, y: y - height / 2, width: width + 6, height, rx: 8 }), ...lines(text, x, y)]
    }))
    layered.push({ ...item, rank: quiet ? 0 : added ? 1 : 2 })
  }
  // Lines share routes: quiet ones go underneath, and existing ones cover new ones so they don't look new
  layered.sort((a, b) => a.rank - b.rank)
  edgeLayer.replaceChildren(...layered.map((i) => i.root))
  labelLayer.replaceChildren(...layered.map((i) => i.label))
}

// ---- The side panel ----

function html(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props)
  node.append(...children.filter((c) => c !== undefined && c !== null && c !== false))
  return node
}
const icon = (tag) => el("svg", { viewBox: "-1 -1 16 16", "aria-hidden": "true" }, mark(tag, 7, 7, 5.5))
const nodeList = (ids) => html("ul", {}, ...ids.map((id) => html("li", {}, html("button", { onclick: () => NODES[id] && set({ node: id }) }, nameOf(id)))))
const section = (title, ids, cls = "") => (ids.length ? [html("h3", { className: cls }, title), nodeList(ids)] : [])

function panel() {
  const aside = document.querySelector("aside")
  const nothing = !Object.keys(NODES).some((id) => nodeShown(NODES[id]) && matchesTags(id))
  aside.replaceChildren(...(state.node ? nodePanel(state.node) : overviewPanel()))
  // Without room for a sidebar this is a card, shown when there's something to say, on the side away from the node
  aside.classList.toggle("needed", !!state.node || nothing)
  if (state.node) {
    reveal(state.node)
    const box = drawn.nodes[state.node].root.getBoundingClientRect()
    aside.classList.toggle("on-left", box.left + box.width / 2 > document.querySelector(".canvas").clientWidth / 2)
  }
  aside.scrollTop = 0
}

/** Scrolls the diagram to a node, if it's off screen or low enough for a phone's card to cover it */
function reveal(id) {
  const canvas = document.querySelector(".canvas")
  const view = canvas.getBoundingClientRect(), box = drawn.nodes[id].root.getBoundingClientRect()
  const bottom = view.top + view.height * (innerWidth <= 640 ? 0.4 : 1)
  if (box.left >= view.left && box.right <= view.right && box.top >= view.top && box.bottom <= bottom) return
  canvas.scrollBy({ left: box.left + box.width / 2 - view.left - view.width / 2, top: box.top - view.top - view.height * 0.15 })
}

function overviewPanel() {
  const visible = Object.keys(NODES).filter((id) => nodeShown(NODES[id]) && matchesTags(id))
  if (state.view === "diff") {
    const by = (status) => visible.filter((id) => statusOf(NODES[id]) === status && NODES[id].kind !== "maker")
    return [
      html("h2", {}, "What changed"),
      html("p", {}, "Vercel, Nakama and the separate Wordvault database are gone, and Render now runs the site, multiplayer and everything around them."),
      html("p", { className: "meta" }, "Pick anything to see what it does and what it talks to."),
      ...section(`New (${by("added").length})`, by("added"), "is-added"),
      ...section(`Changed (${by("changed").length})`, by("changed"), "is-changed"),
      ...section(`Gone (${by("removed").length})`, by("removed"), "is-removed"),
    ]
  }
  const intro = state.view === "2025" ? "Gary's diagram from the 2025 write-up." : "What runs in production in December 2026."
  if (!visible.length) return [html("h2", {}, state.view), html("p", {}, `Nothing here for ${[...state.tags].join(" or ")} yet. It arrived in 2026.`)]
  return [html("h2", {}, state.view), html("p", {}, intro), html("p", { className: "meta" }, "Pick anything to see what it does and what it talks to."), ...section(`Systems (${visible.length})`, visible)]
}

function nodePanel(id) {
  const n = NODES[id]
  const status = statusOf(n)
  const live = EDGES.filter(edgeShown)
  const unique = (ids) => [...new Set(ids)].filter((other) => other !== id)
  const out = unique(live.filter((e) => ends(e.from).includes(id) || (e.both && ends(e.to).includes(id))).flatMap((e) => (ends(e.from).includes(id) ? ends(e.to) : ends(e.from))))
  const into = unique(live.filter((e) => ends(e.to).includes(id) || (e.both && ends(e.from).includes(id))).flatMap((e) => (ends(e.to).includes(id) ? ends(e.from) : ends(e.to))))
  const show2026 = state.view !== "2025"
  return [
    html("button", { className: "back", onclick: () => set({ node: null }) }, "Close"),
    html("h2", {}, n.name),
    html("div", { className: "taglist" }, ...tagsOf(n).map((t) => html("span", {}, icon(t), t))),
    html("p", {}, n.about),
    show2026 && n.change && html("p", {}, html("strong", {}, "Changed: "), n.change),
    show2026 && n.since && html("p", { className: "meta" }, [`Running since ${n.since}`, n.scale].filter(Boolean).join(", ")),
    show2026 && !n.since && n.scale && html("p", { className: "meta" }, n.scale),
    ...(show2026 && status === "removed" ? section("Replaced by", n.replacedBy) : []),
    ...section("Talks to", out),
    ...section("Used by", into),
  ].filter(Boolean)
}

// ---- State ----

function set(change) {
  Object.assign(state, change)
  if (state.node && !nodeShown(NODES[state.node])) state.node = null
  const hash = new URLSearchParams({ view: state.view })
  if (state.tags.size) hash.set("tags", [...state.tags].join(","))
  if (state.node) hash.set("node", state.node)
  history.replaceState(null, "", `#${hash}`)
  sync()
}

function sync() {
  for (const b of document.querySelectorAll("[data-view]")) b.setAttribute("aria-pressed", b.dataset.view === state.view)
  for (const b of document.querySelectorAll("[data-tag]")) b.setAttribute("aria-pressed", state.tags.has(b.dataset.tag))
  paint()
  panel()
}

function readHash() {
  const hash = new URLSearchParams(location.hash.slice(1))
  state.view = views.includes(hash.get("view")) ? hash.get("view") : "diff"
  state.tags = new Set((hash.get("tags") || "").split(",").filter((t) => Object.hasOwn(TAGS, t)))
  const node = hash.get("node")
  state.node = node && Object.hasOwn(NODES, node) && nodeShown(NODES[node]) ? node : null
}

/** `null` fits the width, unless that would be too small to read; otherwise a multiple of the drawing's own size */
function zoom(to) {
  const canvas = document.querySelector(".canvas")
  const before = svg.getBoundingClientRect().width || 1
  const centre = [(canvas.scrollLeft + canvas.clientWidth / 2) / before, (canvas.scrollTop + canvas.clientHeight / 2) / before]
  state.zoom = to && Math.min(2.5, Math.max(0.2, to))
  svg.style.width = state.zoom ? `${frameWidth * state.zoom}px` : `max(100%, ${frameWidth * 0.6}px)`
  const after = svg.getBoundingClientRect().width
  canvas.scrollTo(centre[0] * after - canvas.clientWidth / 2, centre[1] * after - canvas.clientHeight / 2)
}
const currentZoom = () => svg.getBoundingClientRect().width / frameWidth

function download() {
  const copy = svg.cloneNode(true)
  copy.removeAttribute("style")
  copy.setAttribute("width", frameWidth)
  copy.setAttribute("height", frameHeight)
  for (const hidden of copy.querySelectorAll('[style*="display: none"]')) hidden.remove()
  // Many SVG viewers ignore CSS transforms, so positions go out as attributes
  for (const node of copy.querySelectorAll(".node")) {
    const [x, y] = node.style.transform.match(/-?[\d.]+/g)
    node.setAttribute("transform", `translate(${x} ${y})`)
    for (const attr of ["style", "tabindex", "role", "aria-pressed"]) node.removeAttribute(attr)
  }
  // The theme's variables live in the page, so write their values into the file
  const theme = getComputedStyle(document.documentElement)
  const source = new XMLSerializer().serializeToString(copy).replace(/var\((--[\w-]+)\)/g, (_, name) => theme.getPropertyValue(name).trim())
  const url = URL.createObjectURL(new Blob([source], { type: "image/svg+xml" }))
  html("a", { href: url, download: `puzzmo-architecture-${[state.view, ...state.tags].join("-")}.svg` }).click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

// Inside a post, the links to the full page are worth showing
document.documentElement.classList.toggle("embedded", window.self !== window.top)
build()
for (const [tag, { colour, about }] of Object.entries(TAGS)) {
  const button = html("button", { title: about, onclick: () => { const tags = new Set(state.tags); tags.has(tag) ? tags.delete(tag) : tags.add(tag); set({ tags }) } }, icon(tag), tag)
  button.dataset.tag = tag
  button.style.setProperty("--tag", colour)
  document.querySelector(".tags").append(button)
}
for (const b of document.querySelectorAll("[data-view]")) b.onclick = () => set({ view: b.dataset.view })
document.querySelector("#zoom-in").onclick = () => zoom(currentZoom() * 1.25)
document.querySelector("#zoom-out").onclick = () => zoom(currentZoom() / 1.25)
document.querySelector("#zoom-fit").onclick = () => zoom(null)
document.querySelector("#download").onclick = download
addEventListener("hashchange", () => { readHash(); sync() })
addEventListener("keydown", (ev) => { if (ev.key === "Escape" && state.node) set({ node: null }) })
readHash()
zoom(null)
document.querySelector(".canvas").scrollTo(0, 0)
sync()
// Systems slide between versions, but the first drawing should already be in place
svg.getBoundingClientRect()
svg.classList.add("settled")
