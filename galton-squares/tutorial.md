# Galton Squares

A variation on the Galton Board. Each time a puck hits a peg, a small square is drawn around that peg. If the peg already has a square, it's redrawn slightly bigger and takes the colour of the puck that just hit it. Over many drops, the busy pegs in the middle grow large overlapping squares, and the quiet pegs at the edges stay small or bare.

## Controls

**drop / burst ×10 / auto:** drop pucks. You can also tap the board to drop one at that spot.

**growth:** how much a square grows with each hit (medium, fast or slow).

**palette:** the colours the squares take on.

**clear:** resets every square.

## Connecting a real board

This sketch reads the same messages as the Galton Board over USB serial (115200 baud):

```
HIT,<peg>,<ms>
SLOT,<n>
```

Pegs are numbered from 0 at the top left, left to right, row by row: 12 rows alternating 9 and 8 pegs, 102 in all. Click **connect board** in desktop Chrome or Edge. The ESP32 firmware and wiring notes are in `../galton-board/firmware/galton_board/galton_board.ino` and the Galton Board tutorial.
