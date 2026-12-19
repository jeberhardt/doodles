# Galton Board

A Galton board (also called a bean machine or quincunx, and the board behind Plinko) scatters falling pucks through rows of staggered pegs. Here, every peg the puck touches paints the picture.

## The layers

**Paths:** each drop draws arcing light from peg to peg in its own colour, so the strokes pile up into a composition over many drops.

**Ripples:** a ring spreads from every peg that's hit, larger for harder hits.

**Heat:** pegs that get hit often glow warmer and larger.

Tap the board to drop a puck at that spot, or leave auto-drop on. Use *fade* to let old trails dissolve instead of building up forever.

## Connecting a real board

A real board sends one line over USB serial (115200 baud) for each event:

```
HIT,<peg>,<ms>
SLOT,<n>
```

Pegs are numbered from 0 at the top left, left to right, row by row: 12 rows alternating 9 and 8 pegs, 102 in all. `SLOT` (0–8 from the left) is optional. If more than 1.2 seconds pass between hits, the next hit starts a new drop in a new colour.

Click **connect board** in desktop Chrome or Edge and pick the ESP32's port. Simulated drops pause while a board is connected, and real hits drive exactly the same visuals.

## Sensing the pegs

Wrap each peg in two strips of copper tape with a small gap between them. One strip goes to ground, and the other goes to a 74HC165 shift-register input with a 10k pull-up to 3.3V. Give the puck a metal rim, such as copper tape or a steel washer, so it bridges the gap for a few milliseconds each time it touches a peg. Chain 13 shift registers for 102 pegs.

## Firmware

The full sketch is in `firmware/galton_board/galton_board.ino`.

```cpp
const int N_PEGS = 102;
const int LOAD = 5, CLK = 18, DATA = 19;
const int BITS = ((N_PEGS + 7) / 8) * 8;
bool prevClosed[N_PEGS];
uint32_t lastHit[N_PEGS];

void loop() {
  digitalWrite(LOAD, LOW); delayMicroseconds(1); digitalWrite(LOAD, HIGH);
  uint32_t now = millis();
  for (int i = 0; i < BITS; i++) {
    bool closed = digitalRead(DATA) == LOW;
    if (i < N_PEGS) {
      if (closed && !prevClosed[i] && now - lastHit[i] > 40) {
        Serial.printf("HIT,%d,%lu\n", i, now);
        lastHit[i] = now;
      }
      prevClosed[i] = closed;
    }
    digitalWrite(CLK, HIGH); digitalWrite(CLK, LOW);
  }
}
```
