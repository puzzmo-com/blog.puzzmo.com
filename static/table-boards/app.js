// Plays the three steps: a turn on the left board, the scene it makes, and that scene animated on the right board

const $ = (selector) => document.querySelector(selector)
const css = getComputedStyle(document.documentElement)
const theme = Object.fromEntries(["g_key", "alt2", "player", "alt1", "g_outline", "a_puzmo"].map((name) => [name, css.getPropertyValue(`--theme-${name}`).trim()]))
const still = matchMedia("(prefers-reduced-motion: reduce)")
const wait = (ms) => new Promise((done) => setTimeout(done, ms))

const cellsOf = (sprite) => sprite.split("|")[1].split(";").map((cell) => cell.split(",").map(Number))

// ---- A board on a canvas: keeps what each key is showing, and moves it to whatever the next scene says ----

const winDelay = 600
const shineFade = 250

class Board {
  constructor(canvas, onFrame) {
    this.canvas = canvas
    this.ctx = canvas.getContext("2d")
    this.layer = document.createElement("canvas").getContext("2d")
    this.angles = new Map()
    this.onFrame = onFrame
    new ResizeObserver(() => this.fit()).observe(canvas.parentElement)
  }

  /** Resolves once everything has got to where the scene puts it */
  show(scene, duration) {
    const now = performance.now()
    for (const { key, rotation, transition } of scene.nodes) {
      if (rotation === undefined) continue
      const from = this.angles.has(key) ? this.angleOf(key, now) : rotation
      this.angles.set(key, { from, to: rotation, start: now, duration: transition && !still.matches ? duration : 0 })
    }
    const isFirst = !this.scene
    this.scene = scene
    this.wonAt = scene.justWon && !still.matches ? now + duration - 250 : -Infinity
    this.until = still.matches ? now : now + (scene.justWon ? duration + 1700 : duration)
    if (isFirst) this.fit()
    return new Promise((done) => {
      this.done?.()
      this.done = done
      this.wake()
    })
  }

  angleOf(key, now) {
    const { from, to, start, duration } = this.angles.get(key)
    const progress = duration ? Math.min(1, (now - start) / duration) : 1
    return from + (to - from) * (1 - (1 - progress) ** 2)
  }

  wake() {
    if (this.frame) return
    this.frame = requestAnimationFrame(() => {
      this.frame = 0
      const now = performance.now()
      this.draw(now)
      this.onFrame?.(now)
      if (now < this.until) return this.wake()
      this.done?.()
      this.done = null
    })
  }

  /** The biggest it can be in its box with each tile a whole number of pixels, so they meet without seams */
  fit() {
    const { scene, canvas } = this
    if (!scene) return
    const box = canvas.parentElement
    const across = scene.width / TILE
    const down = scene.height / TILE
    const tile = Math.max(4, Math.floor(Math.min(box.clientWidth / across, box.clientHeight / down) * devicePixelRatio))
    canvas.width = this.layer.canvas.width = tile * across
    canvas.height = this.layer.canvas.height = tile * down
    canvas.style.width = `${canvas.width / devicePixelRatio}px`
    canvas.style.height = `${canvas.height / devicePixelRatio}px`
    this.draw(performance.now())
    this.onFit?.()
  }

  draw(now) {
    const { ctx, layer, scene, canvas } = this
    const scale = canvas.width / scene.width
    for (const context of [ctx, layer]) {
      context.setTransform(1, 0, 0, 1, 0, 0)
      context.globalCompositeOperation = "source-over"
      context.clearRect(0, 0, canvas.width, canvas.height)
    }
    // The frame keeps its old look until the winning turn has landed
    const frame = scene.nodes[0]
    ctx.setTransform(scale, 0, 0, scale, frame.x * scale, frame.y * scale)
    drawFrame(ctx, scene, frame.sprite === "frame:won" && now >= this.wonAt + winDelay)

    // The pieces blend with each other but not with the frame, so they have a layer of their own
    let at
    for (const node of scene.nodes.slice(2)) {
      if (node.rotation !== undefined) {
        at = { node, angle: (this.angleOf(node.key, now) * Math.PI) / 180 }
        continue
      }
      layer.setTransform(scale, 0, 0, scale, at.node.x * scale, at.node.y * scale)
      layer.rotate(at.angle)
      layer.globalCompositeOperation = node.blend
      layer.fillStyle = brighten(node.tint, this.shine(at.node.key, now))
      layer.beginPath()
      for (const [x, y] of cellsOf(node.sprite)) layer.rect((x - 0.5) * TILE, (y - 0.5) * TILE, TILE, TILE)
      layer.fill()
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.drawImage(layer.canvas, 0, 0)
  }

  /** The game's shine over finished art, which lasts longer the further a piece is from the corner */
  shine(key, now) {
    const [x, y] = key.slice(6).split(",").map(Number)
    const time = now - this.wonAt - winDelay
    const hold = winDelay / 4 + (x + y) * 20
    if (time <= 0 || time >= hold + shineFade * 2) return 1
    return 1 + 2 * Math.min(1, time / shineFade, (hold + shineFade * 2 - time) / shineFade)
  }
}

const brighten = (hex, by) => (by === 1 ? hex : `rgb(${[1, 3, 5].map((i) => Math.min(255, parseInt(hex.slice(i, i + 2), 16) * by)).join(" ")})`)

const drawFrame = (ctx, scene, won) => {
  const width = scene.width - TILE * 2
  const height = scene.height - TILE * 2
  ctx.fillStyle = "#fff"
  ctx.fillRect(0, 0, width, height)
  ctx.save()
  ctx.beginPath()
  ctx.rect(0, 0, width, height)
  ctx.clip()
  ctx.beginPath()
  for (let x = -height; x < width; x += 20) {
    ctx.moveTo(x, 0)
    ctx.lineTo(x + height, height)
  }
  ctx.strokeStyle = "#e7e1db"
  ctx.lineWidth = 4
  ctx.stroke()
  ctx.restore()
  ctx.strokeStyle = won ? theme.a_puzmo : theme.g_outline
  ctx.lineWidth = won ? 12 : 5
  ctx.strokeRect(0, 0, width, height)
}

// ---- The scene, as a table ----

/** A piece's sprites as they're made: at rest, before its node turns them */
const swatch = (nodes) => {
  const cells = nodes.flatMap(({ sprite, tint }) => cellsOf(sprite).map(([x, y]) => ({ x, y, tint })))
  const [left, top] = ["x", "y"].map((axis) => Math.min(...cells.map((cell) => cell[axis])))
  const tall = Math.max(...cells.map((cell) => cell.y)) - top + 1
  const rects = cells.map(({ x, y, tint }) => `<rect x="${x - left}" y="${y - top}" width="1.02" height="1.02" fill="${tint}"/>`)
  const size = Math.max(3, tall)
  return `<svg viewBox="0 ${(tall - size) / 2} ${size * 1.7} ${size}" preserveAspectRatio="xMinYMid" aria-hidden="true">${rects.join("")}</svg>`
}

const madeSprites = new Set()

const listScene = (scene, changed, skipped) => {
  $("#scene tbody").innerHTML = scene.nodes
    .filter((node) => node.rotation !== undefined)
    .map(({ key, rotation }) => {
      const parts = scene.nodes.filter((node) => node.parent === key)
      return `<tr class="${changed.has(key) ? "changed" : ""}"><td>${key}</td><td>${swatch(parts)}</td><td>${rotation}°</td></tr>`
    })
    .join("")
  const before = madeSprites.size
  for (const { sprite } of scene.nodes) if (sprite) madeSprites.add(sprite)
  const added = madeSprites.size - before
  const reuse = !before ? "Sprites are drawn once, then reused" : added ? `${added} new sprite${added > 1 ? "s" : ""}, the rest reused` : "Every sprite reused"
  $("#sprites").textContent = skipped ? `Skipped ${skipped} older update${skipped > 1 ? "s" : ""}\n${reuse}` : reuse
}

// ---- The loop ----

const slowTurn = 900
const left = new Board($("#play canvas"))
let moving = []
const right = new Board($("#draw canvas"), (now) => {
  if (moving.length === 1) $("#moving code").textContent = `${moving[0]}  ${Math.round(right.angleOf(moving[0], now))}°`
})

let puzzle = PUZZLE
let turns = puzzle.pieces.map(() => 0)
/** What the right board is showing, the newest update waiting to follow it, and how many it replaced */
let shown = null
let waiting = null
let skipped = 0
let running = false
let playing = !still.matches
let visible = false
let touchedAt = -Infinity

const showInput = (changed = -1) => {
  const parts = puzzle.pieces.map((piece, i) => (i === changed ? `<mark>${(piece.start + turns[i]) % 4}</mark>` : (piece.start + turns[i]) % 4))
  $("#input").innerHTML = `v2/${parts.join(",")}/…`
}

const send = (update) => {
  if (waiting) skipped++
  waiting = update
  if (!running) run()
}

const turn = (i) => {
  if (isWon(puzzle, turns)) return
  const before = turns
  turns = turns.with(i, turns[i] + 1)
  left.show(renderScene(puzzle, turns, before, theme), 250)
  showInput(i)
  send({ puzzle, turns })
}

/** Another board from the same pieces, a few of them turned */
const deal = () => {
  const turned = new Set(puzzle.pieces.map((_, i) => i).sort(() => Math.random() - 0.5).slice(0, 5))
  puzzle = { ...PUZZLE, pieces: PUZZLE.pieces.map((piece, i) => ({ ...piece, start: turned.has(i) ? 2 + Math.floor(Math.random() * 2) : 0 })) }
  turns = puzzle.pieces.map(() => 0)
  left.show(renderScene(puzzle, turns, null, theme), 0)
  showInput()
  send({ puzzle, turns })
}

const activate = (id) => document.querySelectorAll(".lane").forEach((lane) => lane.classList.toggle("active", lane.id === id))

const travel = async (id) => {
  const dot = $(`#${id} i`)
  if (still.matches || !dot.offsetParent) return wait(250)
  const end = dot.parentElement.clientWidth - dot.offsetWidth
  await dot.animate([{ opacity: 1 }, { opacity: 1, transform: `translateX(${end}px)` }], { duration: 450, easing: "ease-in-out" }).finished
}

/** One update at a time. Any that arrive meanwhile wait, and only the newest is kept */
const run = async () => {
  running = true
  while (waiting) {
    activate("play")
    await wait(350)
    await travel("sent")
    const update = waiting
    const passed = skipped
    waiting = null
    skipped = 0
    const previous = shown?.puzzle === update.puzzle ? shown.turns : null
    const scene = renderScene(update.puzzle, update.turns, previous, theme)
    const changed = previous ? update.puzzle.pieces.filter((_, i) => update.turns[i] !== previous[i]).map(({ pivot }) => `piece:${pivot}`) : []
    activate("scene")
    listScene(scene, new Set(changed), passed)
    await wait(1000)
    await travel("returned")
    activate("draw")
    moving = changed
    $("#moving").innerHTML =
      changed.length === 1 ? "Same key, new rotation:<code></code>" : changed.length ? `${changed.length} keys have a new rotation.` : "A new board, so nothing animates."
    shown = update
    await right.show(scene, slowTurn)
    await wait(300)
  }
  activate(null)
  running = false
}

/** The other player, who stops for a few seconds when you take a turn */
const bot = async () => {
  for (;;) {
    await wait(700)
    if (!playing || !visible || running || performance.now() - touchedAt < 4000) continue
    if (isWon(puzzle, turns)) {
      await wait(1500)
      if (playing && isWon(puzzle, turns)) deal()
      continue
    }
    // Finishing a piece it has started before going on to another
    const unsolved = puzzle.pieces.map((_, i) => i).filter((i) => (puzzle.pieces[i].start + turns[i]) % 4)
    const started = unsolved.filter((i) => turns[i])
    const from = started.length ? started : unsolved
    // Every piece upright is a won board, so there's always one here
    turn(from[Math.floor(Math.random() * from.length)])
  }
}

// ---- Taking a turn yourself ----

const takeTurn = (i) => {
  touchedAt = performance.now()
  if (isWon(puzzle, turns)) deal()
  else turn(i)
}

$("#play canvas").addEventListener("click", (event) => {
  const box = event.target.getBoundingClientRect()
  const [w, h] = puzzle.size
  const x = Math.floor(((event.clientX - box.left) / box.width) * (w + 2)) - 1
  const y = h - Math.floor(((event.clientY - box.top) / box.height) * (h + 2))
  const covers = (piece, i) => piece.tiles.some((tile) => String(placed(piece, tile, piece.start + turns[i])) === `${x},${y}`)
  const hit = puzzle.pieces.map((piece, i) => ({ piece, i })).filter(({ piece, i }) => covers(piece, i))
  // The biggest is on top
  hit.sort((a, b) => a.piece.tiles.length - b.piece.tiles.length)
  if (hit.length) takeTurn(hit.at(-1).i)
})

// The same for a keyboard: a button on each pivot, which lets clicks through to the canvas
const pivots = puzzle.pieces.map(({ pivot }, i) => {
  const button = document.createElement("button")
  button.setAttribute("aria-label", `Turn the piece at ${pivot.join(", ")}`)
  button.addEventListener("click", () => takeTurn(i))
  $("#play .board").append(button)
  return button
})
left.onFit = () => {
  const { offsetLeft, offsetTop, offsetWidth, offsetHeight } = left.canvas
  const [w, h] = puzzle.size
  const [tileX, tileY] = [offsetWidth / (w + 2), offsetHeight / (h + 2)]
  puzzle.pieces.forEach(({ pivot: [x, y] }, i) =>
    Object.assign(pivots[i].style, { left: `${offsetLeft + (x + 1) * tileX}px`, top: `${offsetTop + (h - y) * tileY}px`, width: `${tileX}px`, height: `${tileY}px` }),
  )
}

const showToggle = () => ($("#toggle").textContent = playing ? "Pause" : "Play")
$("#toggle").addEventListener("click", () => {
  playing = !playing
  touchedAt = -Infinity
  showToggle()
})

// ---- Start: both boards already showing, and only moving once someone can see them ----

const first = renderScene(puzzle, turns, null, theme)
listScene(first, new Set(), 0)
showInput()
showToggle()
$("#moving").textContent = "Nothing's changed yet."
left.show(first, 0)
right.show(first, 0)
shown = { puzzle, turns }
new IntersectionObserver(([entry]) => (visible = entry.isIntersecting), { threshold: 0.3 }).observe($("main"))
bot()
