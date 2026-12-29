// Plays the three steps: a move on the left board, the scene it makes, and that scene animated on the right board

const $ = (selector) => document.querySelector(selector)
const still = matchMedia("(prefers-reduced-motion: reduce)")
const wait = (ms) => new Promise((done) => setTimeout(done, ms))

// ---- The sprites, which the real bundle drew: a row for each suit's buried, covered and open cards, then the two bases ----

const SHEET = { scale: 3.2, pad: { x: 6, top: 5 }, cell: { width: 34, height: 48 }, base: { width: 200, height: 86 } }
const sheet = new Image()

/** Where a sprite is on the sheet and the point it's placed by, in board units */
const onSheet = (sprite) => {
  const { cell, base, pad } = SHEET
  if (sprite.startsWith("base")) return { x: sprite === "base" ? 0 : base.width, y: 12 * cell.height, ...base, anchor: [0, 0] }
  const [, suit, rank, look] = sprite.match(/^([a-z]+)(\d+)\|(...)$/)
  // A column closed up so far that its cards lose their shadow uses the ones with it
  const row = SUITS.indexOf(suit) * 3 + (look[0] === "b" ? 0 : look[1] === "c" ? 1 : 2)
  return { x: (rank - 1) * cell.width, y: row * cell.height, ...cell, anchor: [pad.x + CARD.width / 2, pad.top + CARD.height / 2] }
}

// ---- A board on a canvas: keeps where each key is, and moves it to wherever the next scene says ----

/** cubic-bezier(0.2, 0.8, 0.2, 1), the game's */
const ease = (progress) => {
  const at = (t, a, b) => 3 * (1 - t) ** 2 * t * a + 3 * (1 - t) * t ** 2 * b + t ** 3
  let [low, high] = [0, 1]
  for (let i = 0; i < 20; i++) {
    const middle = (low + high) / 2
    if (at(middle, 0.2, 0.2) < progress) low = middle
    else high = middle
  }
  return at(low, 0.8, 1)
}

class Board {
  constructor(canvas) {
    this.canvas = canvas
    this.ctx = canvas.getContext("2d")
    this.live = new Map()
    this.leaving = []
    new ResizeObserver(() => this.fit()).observe(canvas.parentElement)
  }

  /** Scenes one after another. Asked again before they're done, it goes on to the newer ones from wherever its cards are */
  async play(scenes, duration) {
    const turn = (this.turn = {})
    for (const scene of still.matches ? scenes.slice(-1) : scenes) {
      this.show(scene, still.matches ? 0 : duration)
      if (still.matches) return
      await wait(duration + 40)
      if (this.turn !== turn) return
    }
    if (scenes.at(-1).nodes[0].sprite === "base|won") {
      this.wonAt = performance.now()
      this.animate(1000)
      await wait(1000)
    }
  }

  show(scene, duration) {
    const now = performance.now()
    const before = this.live
    const held = new Map(scene.effects.map(({ key, sprite }) => [key, sprite]))
    this.live = new Map(
      scene.nodes.map((node) => {
        const old = before.get(node.key)
        const from = old ? this.placeOf(old, now) : node
        return [node.key, { ...node, from, start: now, duration: old ? duration : 0, held: held.get(node.key) }]
      }),
    )
    // Gone from the scene, like a card covered on its foundation: it stays until the card landing on it arrives
    this.leaving = duration ? [...before.values()].filter(({ key }) => !this.live.has(key)).map((node) => ({ ...node, from: node, duration: 0 })) : []
    this.wonAt = undefined
    const isFirst = !this.scene
    this.scene = scene
    this.landsAt = now + duration
    if (isFirst) this.fit()
    this.animate(duration)
  }

  placeOf({ from, x, y, start, duration }, now) {
    const progress = duration ? ease(Math.min(1, (now - start) / duration)) : 1
    return { x: from.x + (x - from.x) * progress, y: from.y + (y - from.y) * progress }
  }

  animate(duration) {
    this.until = performance.now() + duration
    if (!this.frame) this.tick()
  }

  tick() {
    this.frame = requestAnimationFrame(() => {
      const now = performance.now()
      this.draw(now)
      this.frame = 0
      if (now < this.until) this.tick()
    })
  }

  fit() {
    const { scene, canvas } = this
    if (!scene) return
    const { clientWidth, clientHeight } = canvas.parentElement
    const width = Math.min(clientWidth, (clientHeight * scene.width) / scene.height)
    canvas.width = Math.round(width * devicePixelRatio)
    canvas.height = Math.round((canvas.width * scene.height) / scene.width)
    canvas.style.width = `${canvas.width / devicePixelRatio}px`
    canvas.style.height = `${canvas.height / devicePixelRatio}px`
    this.draw(performance.now())
    this.onFit?.()
  }

  draw(now) {
    const { ctx, canvas, scene } = this
    const scale = canvas.width / scene.width
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.imageSmoothingQuality = "high"
    const [base, ...cards] = this.live.values()
    for (const node of [base, ...(now < this.landsAt ? this.leaving : []), ...cards]) {
      const { x, y } = this.placeOf(node, now)
      const sprite = node.held && now < node.start + node.duration / 2 ? node.held : node.sprite
      const art = onSheet(sprite)
      // On a finished game each foundation's top card grows and shines in turn
      const shine = this.wonAt && node !== base ? shineAt(now - this.wonAt - 80 * cards.indexOf(node)) : 0
      const size = scale * (1 + 0.12 * shine)
      ctx.setTransform(size, 0, 0, size, x * scale, y * scale)
      const paint = () =>
        ctx.drawImage(sheet, ...[art.x, art.y, art.width, art.height].map((n) => n * SHEET.scale), -art.anchor[0], -art.anchor[1], art.width, art.height)
      paint()
      if (!shine) continue
      ctx.globalCompositeOperation = "lighter"
      ctx.globalAlpha = 0.8 * shine
      paint()
      ctx.globalCompositeOperation = "source-over"
      ctx.globalAlpha = 1
    }
  }
}

const shineAt = (time) => Math.max(0, Math.min(1, time / 156, (520 - time) / 364))

// ---- The scene, as the nodes which changed ----

const plural = (count, word) => `${count} ${word}${count === 1 ? "" : "s"}`
const madeSprites = new Set()

/** A sprite as CSS, a card's own size without its shadow */
const picture = (sprite) => {
  const { x, y } = onSheet(sprite)
  const size = 1.5
  const at = [x + SHEET.pad.x, y + SHEET.pad.top].map((n) => `${-n * size}px`).join(" ")
  const across = (sheet.width / SHEET.scale) * size
  return `<i style="width:${CARD.width * size}px;height:${CARD.height * size}px;background-image:url(${sheet.src});background-size:${across}px auto;background-position:${at}"></i>`
}

/** The cards with a new place, then the ones with only a new picture */
const changesBetween = (before, after) => {
  const was = new Map(layOut(before).map((card) => [card.key, card]))
  const cards = layOut(after).filter(({ key }) => was.has(key)).map((card) => ({ ...card, was: was.get(card.key) }))
  const moved = ({ x, y, was }) => Math.abs(x - was.x) + Math.abs(y - was.y) > 0.01
  return [...cards.filter(moved), ...cards.filter((card) => !moved(card) && card.sprite !== card.was.sprite)]
}

const listNodes = (cards, scenes, gone, skipped) => {
  const shown = cards.length > 4 ? cards.slice(0, 3) : cards
  const place = (now, was) => (was === undefined || Math.abs(now - was) < 0.01 ? Math.round(now) : `${Math.round(was)} → ${Math.round(now)}`)
  const items = shown.map(({ key, x, y, sprite, was }) => {
    const sameplace = was && Math.abs(x - was.x) + Math.abs(y - was.y) < 0.01
    const about = sameplace ? "new sprite<br>same place" : `x ${place(x, was?.x)}<br>y ${place(y, was?.y)}`
    return `<li class="${was ? "changed" : ""}">${picture(sprite)}<span><b>${key}</b>${about}</span></li>`
  })
  if (cards.length > shown.length) items.push(`<li class="more changed">and ${cards.length - shown.length} more</li>`)
  $("#scene ul").innerHTML = items.join("")

  const before = madeSprites.size
  for (const scene of scenes) for (const { sprite } of scene.nodes) madeSprites.add(sprite)
  const added = madeSprites.size - before
  const total = scenes.at(-1).nodes.length
  const notes = [cards[0]?.was ? `${plural(cards.length, "node")} changed out of ${total + gone}` : `${total} nodes, one for each card and one for the table`]
  if (before) notes.push(added ? plural(added, "new sprite") : "every sprite reused")
  if (gone) notes.push(`${gone} covered up at home`)
  if (scenes.length > 1) notes.push(`${scenes.length} scenes in a row`)
  if (skipped) notes.push(`skipped ${plural(skipped, "older update")}`)
  $("#sprites").textContent = notes.join(", ")
}

// ---- The loop ----

const left = new Board($("#play canvas"))
const right = new Board($("#draw canvas"))

let dealt = 0
let board = dealBoard(DEALS[0].tableau)
/** How far along the deal's solution the other player is, or null once you've taken over */
let line = 0
/** What the right board is showing, the newest update waiting to follow it, and how many it replaced */
let shown = null
let waiting = null
let skipped = 0
let running = false
let playing = !still.matches
let visible = false

const showInput = (before) => {
  const save = saveBoard(board)
  const old = before ? saveBoard(before) : save
  // The first 16 letters are how many cards each pile has
  const counts = [...save.slice(0, 16)].map((letter, i) => (letter === old[i] ? letter : `<mark>${letter}</mark>`))
  $("#input").innerHTML = `v11:${counts.join("")}${save.slice(16)}…`
}

const showControls = (note) => {
  $("#toggle").textContent = playing ? "Pause" : "Play"
  $("#hint").textContent = note ?? (line === null ? "You're playing. Press Play to hand it back." : "Pick a card on the left to take over. Slowed down so you can follow along.")
}

const send = (update) => {
  if (waiting) skipped++
  waiting = update
  if (!running) run()
}

/** `boards` are the move, then a board for each card the game sent home after it */
const advance = (boards) => {
  const before = board
  board = boards.at(-1)
  left.play(boards.map((next, i) => renderScene(next, i ? boards[i - 1] : before)), 260)
  showInput(before)
  send({ dealt, before, boards })
}

const deal = () => {
  dealt++
  line = 0
  board = dealBoard(DEALS[dealt % DEALS.length].tableau)
  left.play([renderScene(board, null)], 0)
  showInput()
  showControls()
  send({ dealt, before: null, boards: [board] })
}

const activate = (id) => document.querySelectorAll(".lane").forEach((lane) => lane.classList.toggle("active", lane.id === id))

const travel = async (id) => {
  const dot = $(`#${id} i`)
  if (still.matches) return wait(250)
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
    const latest = update.boards.at(-1)
    const previous = shown.dealt === update.dealt ? shown.board : null
    // The cards sent home play in turn, unless updates were skipped: then it goes straight to the newest board
    const boards = previous && previous === update.before ? update.boards : [latest]
    const scenes = boards.map((next, i) => renderScene(next, i ? boards[i - 1] : previous))
    const changes = previous ? changesBetween(previous, latest) : []
    activate("scene")
    const gone = previous ? layOut(previous).length - layOut(latest).length : 0
    listNodes(previous ? changes : layOut(latest).slice(-4), scenes, gone, passed)
    await wait(1100)
    await travel("returned")
    activate("draw")
    const sliding = changes.filter(({ x, y, was }) => Math.abs(x - was.x) + Math.abs(y - was.y) > 0.01).length
    $("#moving").textContent = !previous
      ? "A new deal, so nothing animates."
      : `Same ${sliding === 1 ? "key, new place, so it slides" : "keys, new places, so they slide"}.`
    shown = { dealt: update.dealt, board: latest }
    // A long run of cards going home gets quicker, as the game's does
    await right.play(scenes, Math.max(220, Math.min(900, 2600 / scenes.length)))
    await wait(300)
  }
  activate(null)
  running = false
}

/** The other player, following the deal's solution until you take over */
const bot = async () => {
  for (;;) {
    await wait(600)
    if (!playing || !visible || running) continue
    if (isWon(board)) {
      await wait(1500)
      if (playing) deal()
      continue
    }
    const next = moveCards(board, ...DEALS[dealt % DEALS.length].line[line++])
    advance([next, ...sweep(next)])
  }
}

// ---- Taking a turn yourself ----

/** Where some cards can go: home, onto a column, then a free cell or an empty column */
const destinationFor = (from, count) =>
  [
    ...[0, 1, 2, 3].map((i) => `f${i}`),
    ...board.t.flatMap((column, i) => (column.length ? `t${i}` : [])),
    ...(from[0] === "c" ? [] : [0, 1, 2, 3].map((i) => `c${i}`)),
    // A whole column has nothing to gain from another empty one
    ...board.t.flatMap((column, i) => (column.length || (from[0] === "t" && board.t[from[1]].length === count) ? [] : `t${i}`)),
  ].find((to) => moveCards(board, from, to, count))

/** Moves up to `count` cards from a pile, or as many as can go */
const takeTurn = (from, count) => {
  if (isWon(board)) return deal()
  for (let n = count; n > 0; n--) {
    const to = destinationFor(from, n)
    if (!to) continue
    playing = false
    line = null
    showControls()
    const next = moveCards(board, from, to, n)
    return advance([next, ...sweep(next)])
  }
  showControls("There's nowhere for that card to go.")
}

$("#play canvas").addEventListener("click", (event) => {
  const box = event.target.getBoundingClientRect()
  const x = ((event.clientX - box.left) / box.width) * BOARD.width
  const y = ((event.clientY - box.top) / box.height) * BOARD.height
  // The top card under the pointer
  const hit = layOut(board).findLast((card) => Math.abs(card.x - x) <= COLUMN / 2 && Math.abs(card.y - y) <= CARD.height / 2)
  if (!hit || hit.pile[0] === "f") return
  const column = hit.pile[0] === "t" ? board.t[hit.pile[1]] : null
  takeTurn(hit.pile, column ? column.length - column.indexOf(+hit.key.slice(5)) : 1)
})

// The same for a keyboard: a button on each column and cell, which lets clicks through to the canvas
const piles = [...[0, 1, 2, 3].map((i) => ["c", i, "free cell"]), ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => ["t", i, "column"])]
const buttons = piles.map(([kind, i, name]) => {
  const button = document.createElement("button")
  button.setAttribute("aria-label", `Move from ${name} ${i + 1}`)
  button.addEventListener("click", () => takeTurn(kind + i, kind === "t" ? board.t[i].length : 1))
  $("#play .board").append(button)
  return button
})
left.onFit = () => {
  const { offsetLeft, offsetTop, offsetWidth } = left.canvas
  const scale = offsetWidth / BOARD.width
  piles.forEach(([kind, i], n) => {
    const [top, height] = kind === "c" ? [CELLS_TOP, CARD.height] : [COLUMNS_TOP, BOARD.height - COLUMNS_TOP - 6]
    const place = { left: offsetLeft + (LEFT + i * COLUMN) * scale, top: offsetTop + top * scale, width: CARD.width * scale, height: height * scale }
    Object.assign(buttons[n].style, Object.fromEntries(Object.entries(place).map(([side, px]) => [side, `${px}px`])))
  })
}

$("#toggle").addEventListener("click", () => {
  playing = !playing
  if (playing && line === null) deal()
  showControls()
})

// ---- Start: both boards already showing, and only moving once someone can see them ----

const start = async () => {
  sheet.src = "freecell-cards.webp"
  await sheet.decode()
  const first = renderScene(board, null)
  listNodes(layOut(board).slice(-4), [first], 0, 0)
  showInput()
  showControls()
  $("#moving").textContent = "Nothing's changed yet."
  left.show(first, 0)
  right.show(first, 0)
  shown = { dealt, board }
  new IntersectionObserver(([entry]) => (visible = entry.isIntersecting), { threshold: 0.3 }).observe($("main"))
  bot()
}
start()
