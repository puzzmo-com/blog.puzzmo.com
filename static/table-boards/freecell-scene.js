// What Freecell's pmmg bundle does at the table, cut down to what this page needs: its rules, and a board in, a scene
// out. The places, order and pictures are the same as the real one's, which also has line art, phone layouts and themes.

// ---- The game. Cards are 1 to 52, a suit at a time. A board is columns, cells, the rank on each foundation, and which cards are dug out ----

const SUITS = ["spades", "hearts", "diamonds", "clubs"]
const rankOf = (card) => ((card - 1) % 13) + 1
const suitOf = (card) => Math.floor((card - 1) / 13)
const isRed = (card) => suitOf(card) === 1 || suitOf(card) === 2
const builds = (card, onto) => isRed(card) !== isRed(onto) && rankOf(card) === rankOf(onto) - 1

const copy = ({ t, c, f, up }) => ({ t: t.map((column) => [...column]), c: [...c], f: [...f], up: new Set(up) })

/** A column's end is dug out, as far down as it's a run */
const dig = (board, column) => {
  for (let i = column.length - 1; i >= 0; i--) {
    if (i < column.length - 1 && !builds(column[i + 1], column[i])) break
    board.up.add(column[i])
  }
}

const dealBoard = (tableau) => {
  const board = copy({ t: tableau, c: [0, 0, 0, 0], f: [0, 0, 0, 0], up: [] })
  for (const column of board.t) {
    dig(board, column)
    for (const card of column) if (rankOf(card) === 1) board.up.add(card)
  }
  return board
}

const isWon = (board) => board.t.every((column) => !column.length) && board.c.every((card) => !card)

/** A card going home digs out the next of its suit, wherever that is */
const sendHome = (board, card) => {
  board.f[suitOf(card)] = rankOf(card)
  const next = card + 1
  const column = rankOf(card) < 13 && !board.up.has(next) && board.t.find((cards) => cards.includes(next))
  if (!column) return
  board.up.add(next)
  if (column.at(-1) === next) dig(board, column)
}

/** How many cards can travel as a run: more with more places to put them down on the way */
const capacity = (board, column) => {
  const spare = board.t.filter((cards) => !cards.length).length - (column.length ? 0 : 1)
  return (board.c.filter((card) => !card).length + 1) * 2 ** spare
}

/** The cards a pile would give, or null when it can't */
const lift = (board, pile, count) => {
  const cards = pile[0] === "t" ? board.t[pile[1]].slice(-count) : [board.c[pile[1]]].filter(Boolean)
  if (cards.length !== count || cards.some((card, i) => i && !builds(card, cards[i - 1]))) return null
  return cards
}

/** The board after a move between piles ("t0" to "t7", "c0" to "c3", "f0" to "f3"), or null when it isn't one */
const moveCards = (board, from, to, count) => {
  const cards = lift(board, from, count)
  if (!cards || from === to) return null
  const next = copy(board)
  const column = to[0] === "t" ? next.t[to[1]] : null
  if (to[0] === "f" && (count > 1 || +to[1] !== suitOf(cards[0]) || board.f[to[1]] !== rankOf(cards[0]) - 1)) return null
  if (to[0] === "c" && (count > 1 || board.c[to[1]])) return null
  if (column && (count > capacity(board, column) || (column.length && !builds(cards[0], column.at(-1))))) return null

  if (from[0] === "t") {
    next.t[from[1]].length -= count
    dig(next, next.t[from[1]])
  } else next.c[from[1]] = 0
  for (const card of cards) next.up.add(card)
  if (to[0] === "f") sendHome(next, cards[0])
  else if (column) {
    column.push(...cards)
    dig(next, column)
  } else next.c[to[1]] = cards[0]
  return next
}

/** Aces and twos can always go home, others once nothing left could need to sit on them */
const isSafeHome = (board, card) => {
  if (!board.up.has(card) || board.f[suitOf(card)] !== rankOf(card) - 1) return false
  return rankOf(card) <= 2 || (isRed(card) ? [0, 3] : [1, 2]).every((suit) => board.f[suit] >= rankOf(card) - 1)
}

/** The boards after each card the game sends home for you */
const sweep = (board) => {
  const boards = []
  for (;;) {
    const cell = board.c.findIndex((card) => card && isSafeHome(board, card))
    const column = board.t.findIndex((cards) => cards.length && isSafeHome(board, cards.at(-1)))
    if (cell < 0 && column < 0) return boards
    const from = cell >= 0 ? `c${cell}` : `t${column}`
    board = moveCards(board, from, `f${suitOf(lift(board, from, 1)[0])}`, 1)
    boards.push(board)
  }
}

/** The board as the start of the game's save: how many cards each pile has, the cards, then which are dug out */
const saveBoard = (board) => {
  const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_"
  const home = board.f.map((top, suit) => Array.from({ length: top }, (_, i) => suit * 13 + i + 1))
  const piles = [...board.c.map((card) => (card ? [card] : [])), ...home, ...board.t]
  const cards = piles.flat()
  const bits = Array.from({ length: Math.ceil(cards.length / 6) }, (_, i) =>
    cards.slice(i * 6, i * 6 + 6).reduce((sum, card, bit) => sum | (board.up.has(card) ? 1 << bit : 0), 0),
  )
  return [piles.map((pile) => pile.length), cards.map((card) => card - 1), bits].map((part) => part.map((n) => letters[n]).join("")).join("")
}

// ---- The scene. Everything's in board units, where a card is 22 across ----

const CARD = { width: 22, height: 22 * 1.44 }
const BOARD = { width: 200, height: 190 }
const PX = CARD.width / 70 // the game's own pixels, from its 70px card
const COLUMN = CARD.width + 6 * PX
const LEFT = 5
const TOP = 4
const CELLS_TOP = TOP + CARD.height * 0.22 // the foundations sit a little higher
const COLUMNS_TOP = CELLS_TOP + CARD.height * (1 + 0.16 * 2) + 2.8 * PX

/** Every card showing, bottom first, with its pile, place and picture */
const layOut = (board) => {
  const cards = []
  const place = (card, pile, x, y, gap = Infinity) => {
    const up = board.up.has(card) || pile[0] === "f"
    // Buried or dug out, covered or open, and whether enough shows for a shadow
    const look = (up ? "u" : "b") + (gap === Infinity ? "o" : "c") + (gap >= CARD.height * (up ? 0.1 : 0.5) ? "s" : "n")
    cards.push({ key: `card:${card}`, pile, x: x + CARD.width / 2, y: y + CARD.height / 2, sprite: `${SUITS[suitOf(card)]}${rankOf(card)}|${look}` })
  }
  board.c.forEach((card, i) => card && place(card, `c${i}`, LEFT + i * COLUMN, CELLS_TOP))
  board.f.forEach((top, i) => top && place(i * 13 + top, `f${i}`, LEFT + (4 + i) * COLUMN, TOP))
  board.t.forEach((column, i) => {
    // Long columns close up to fit
    const room = BOARD.height - 6 - COLUMNS_TOP - CARD.height - 4
    const step = Math.min(CARD.height * 0.28, room / Math.max(1, column.length - 1))
    column.forEach((card, row) => place(card, `t${i}`, LEFT + i * COLUMN, COLUMNS_TOP + row * step, row < column.length - 1 ? step : Infinity))
  })
  return cards
}

/** `previous` is the board being shown, or null for one that's new */
const renderScene = (board, previous) => {
  const was = new Map(previous ? layOut(previous).map((card) => [card.key, card]) : [])
  const cards = layOut(board)
  // Cards which change pile are drawn last, so they fly over the rest
  const lifted = ({ key, pile }) => was.has(key) && was.get(key).pile !== pile
  const ordered = [...cards.filter((card) => !lifted(card)), ...cards.filter(lifted)]
  const nodes = [{ key: "base", sprite: isWon(board) ? "base|won" : "base", x: 0, y: 0 }]
  const effects = []
  for (const { key, x, y, sprite } of ordered) {
    nodes.push({ key, sprite, x, y })
    // A card with a new picture keeps its old one until the move is half way
    if (was.has(key) && was.get(key).sprite !== sprite) effects.push({ key, sprite: was.get(key).sprite })
  }
  return { ...BOARD, nodes, effects }
}
