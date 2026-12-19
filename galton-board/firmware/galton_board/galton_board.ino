// Galton Board peg sensor firmware (ESP32)
//
// Each peg is a split contact: two copper-tape strips with a small gap.
// One strip goes to GND, the other to a 74HC165 input with a 10k pull-up
// to 3.3V. A metal-rimmed puck bridges the gap for a few milliseconds.
//
// Sends one line per hit at 115200 baud:  HIT,<peg>,<ms>
// Pegs are numbered from 0, top-left, left to right, row by row
// (12 rows alternating 9 and 8 pegs = 102 pegs).

const int N_PEGS = 102;          // must match the board layout
const int LOAD = 5;              // 74HC165 SH/LD (pin 1)
const int CLK  = 18;             // 74HC165 CLK  (pin 2)
const int DATA = 19;             // 74HC165 QH   (pin 9) of the last chip in the chain
const int BITS = ((N_PEGS + 7) / 8) * 8;
const uint32_t DEBOUNCE_MS = 40;

bool prevClosed[N_PEGS];
uint32_t lastHit[N_PEGS];

void setup() {
  Serial.begin(115200);
  pinMode(LOAD, OUTPUT);
  pinMode(CLK, OUTPUT);
  pinMode(DATA, INPUT);
  digitalWrite(LOAD, HIGH);
  digitalWrite(CLK, LOW);
}

void loop() {
  // Latch all inputs at once, then shift them out one bit at a time.
  digitalWrite(LOAD, LOW);
  delayMicroseconds(1);
  digitalWrite(LOAD, HIGH);

  uint32_t now = millis();
  for (int i = 0; i < BITS; i++) {
    bool closed = digitalRead(DATA) == LOW;   // contact pulls the input to ground
    if (i < N_PEGS) {
      if (closed && !prevClosed[i] && now - lastHit[i] > DEBOUNCE_MS) {
        // If pegs come out in the wrong order, remap i with a lookup table here.
        Serial.printf("HIT,%d,%lu\n", i, now);
        lastHit[i] = now;
      }
      prevClosed[i] = closed;
    }
    digitalWrite(CLK, HIGH);
    digitalWrite(CLK, LOW);
  }
}
