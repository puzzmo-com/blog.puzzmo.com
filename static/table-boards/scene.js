// What Flipart's pmmg bundle does, cut down to what this page needs: a puzzle and its turns in, a scene out. It gives
// the same scenes as the real one, which also has line art, invisible pieces and the SDK's types.

const TILE = 70 // a tile's size in board units

/** The game's smallest test puzzle. Tiles are right of and above the pivot; `start` is quarter turns from solved */
const PUZZLE = {
  size: [5, 7],
  pieces: [
    { pivot: [3, 2], start: 2, colour: 1, tiles: [[0, 0], [0, 1], [1, 0], [0, -1], [-1, 1], [-2, 1]] },
    { pivot: [2, 1], start: 1, colour: 2, tiles: [[0, 0], [-1, 0], [-1, 1], [0, -1], [-2, 0], [0, 1]] },
    { pivot: [4, 4], start: 2, colour: 2, tiles: [[0, 0], [0, -1], [-1, 0], [-2, 0]] },
    { pivot: [4, 6], start: 1, colour: 0, tiles: [[0, 0], [0, -1], [-1, 0]] },
    { pivot: [1, 4], start: 1, colour: 3, tiles: [[0, 0], [0, 1]] },
    { pivot: [0, 5], start: 3, colour: 0, tiles: [[0, 0], [0, -1], [0, -2], [0, -3], [0, 1]] },
    { pivot: [3, 5], start: 1, colour: 1, tiles: [[0, 0], [-1, 0], [-1, 1], [-2, 1]] },
    { pivot: [3, 0], start: 0, colour: 0, tiles: [[0, 0], [1, 0], [1, 1]] },
    { pivot: [1, 0], start: 3, colour: 0, tiles: [[0, 0], [-1, 0]] },
  ],
}

/** Where a tile is on the board after a number of clockwise quarter turns */
const placed = ({ pivot }, [x, y], quarters) => {
  for (let i = 0; i < quarters % 4; i++) [x, y] = [y, -x]
  return [pivot[0] + x, pivot[1] + y]
}

const onBoard = ([x, y], [w, h]) => x >= 0 && x < w && y >= 0 && y < h

const isWon = (puzzle, turns) => {
  const cells = puzzle.pieces.flatMap((piece, i) => piece.tiles.map((tile) => placed(piece, tile, piece.start + turns[i])))
  return cells.every((cell) => onBoard(cell, puzzle.size)) && new Set(cells.map(String)).size === cells.length
}

/** `previous` is the turns of the board being shown, or null for a board that's new */
const renderScene = (puzzle, turns, previous, theme) => {
  const colours = [theme.g_key, theme.alt2, theme.player, theme.alt1]
  const [w, h] = puzzle.size
  const won = isWon(puzzle, turns)
  const nodes = [
    { key: "frame", sprite: won ? "frame:won" : "frame", x: TILE, y: TILE },
    { key: "pieces", x: 0, y: 0, isolate: true },
  ]
  // Bigger pieces on top, as the game stacks them
  const order = puzzle.pieces.map((piece, i) => ({ piece, i })).sort((a, b) => a.piece.tiles.length - b.piece.tiles.length)
  for (const { piece, i } of order) {
    const [gx, gy] = piece.pivot
    const key = `piece:${gx},${gy}`
    const quarters = piece.start + turns[i]
    nodes.push({
      key,
      parent: "pieces",
      x: TILE + gx * TILE + TILE / 2,
      y: TILE + (h - gy - 1) * TILE + TILE / 2,
      rotation: quarters * 90, // never wrapped, so a piece only ever turns clockwise
      transition: previous ? { duration: 250, easing: "ease-out" } : false,
    })
    // A piece is drawn at rest, and turned by its node. Tiles which hang off the board are a sprite of their own
    const cells = { off: [], on: [] }
    for (const tile of piece.tiles) cells[onBoard(placed(piece, tile, quarters), puzzle.size) ? "on" : "off"].push([tile[0], 0 - tile[1]])
    for (const part of ["off", "on"]) {
      if (!cells[part].length) continue
      const sprite = `cells|${cells[part].map((cell) => cell.join(",")).sort().join(";")}`
      const tint = part === "on" ? colours[piece.colour] : theme.g_outline
      nodes.push({ key: `${key}:${part}`, parent: key, sprite, x: 0, y: 0, tint, blend: "hard-light" })
    }
  }
  return { width: (w + 2) * TILE, height: (h + 2) * TILE, nodes, justWon: won && !!previous && !isWon(puzzle, previous) }
}
