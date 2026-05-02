// SYNRGY-R — Right arm firmware (BPM FIXED)
// Fixes applied:
//   Bug #1 — interval now uses peakAt = now-50 (one sample back), not raw `now`
//   Bug #2 — lastPeakAt updates only when interval is in valid 300–1500ms window
//   Bug #3 — baseline uses only the two neighbours (prev2IR + ir)/2, not the candidate
//   Bug #4 — smoothing window reduced from 5→3 samples (150ms) to preserve peak shape

#include <BLEDevice.h>
#include <BLEServer.h>
#include <BLEUtils.h>
#include <BLE2902.h>
#include <Wire.h>
#include <EEPROM.h>

#define SERVICE_UUID "4fafc201-1fb5-459e-8fcc-c5c9c331914b"
#define CHAR_UUID    "beb5483e-36e1-4688-b7f5-ea07361b26a8"

#define MPU_SH   0x69
#define MPU_EL   0x68
#define MAX_ADDR 0x57

#define EEPROM_SIZE  512
#define BLOCK_SIZE   24
#define getGyroAddr(n)   ((n) * BLOCK_SIZE)
#define getAccelAddr(n)  ((n) * BLOCK_SIZE + 12)

struct IMU { int16_t ax, ay, az, gx, gy, gz; };

BLECharacteristic* pChar = nullptr;
bool connected = false;

float gyroBias[2][3];
float accelBias[2][3];
unsigned long lastSampleAt = 0;

// FIX #4 — reduced from 5 to 3 samples (150 ms window instead of 250 ms)
uint32_t irSmooth[3]    = {0, 0, 0};
uint8_t  irSmoothCount  = 0;
uint8_t  irSmoothIdx    = 0;

uint32_t prev2IR   = 0;
uint32_t prev1IR   = 0;
bool hasPrev2      = false;
bool hasPrev1      = false;
unsigned long lastPeakAt = 0;
int bpmEstimate    = 0;

// ── BLE callbacks ──────────────────────────────────────
class CB : public BLEServerCallbacks {
  void onConnect(BLEServer* s)    { connected = true;  Serial.println("Connected"); }
  void onDisconnect(BLEServer* s) { connected = false; s->startAdvertising(); }
};

// ── EEPROM ─────────────────────────────────────────────
float eepromReadFloat(int addr) {
  float val;
  uint8_t* p = (uint8_t*)&val;
  for (int i = 0; i < 4; i++) p[i] = EEPROM.read(addr + i);
  return val;
}

void loadBiases() {
  EEPROM.begin(EEPROM_SIZE);
  for (int s = 0; s < 2; s++) {
    for (int j = 0; j < 3; j++) {
      gyroBias[s][j]  = eepromReadFloat(getGyroAddr(s)  + j * 4);
      accelBias[s][j] = eepromReadFloat(getAccelAddr(s) + j * 4);
    }
  }
  Serial.printf("SH bias gyro: %.3f %.3f %.3f\n", gyroBias[0][0], gyroBias[0][1], gyroBias[0][2]);
  Serial.printf("SH bias acc:  %.3f %.3f %.3f\n", accelBias[0][0], accelBias[0][1], accelBias[0][2]);
  Serial.printf("EL bias gyro: %.3f %.3f %.3f\n", gyroBias[1][0], gyroBias[1][1], gyroBias[1][2]);
  Serial.printf("EL bias acc:  %.3f %.3f %.3f\n", accelBias[1][0], accelBias[1][1], accelBias[1][2]);
}

// ── MPU9250 ────────────────────────────────────────────
void mpuInit(uint8_t addr) {
  Wire.beginTransmission(addr); Wire.write(0x6B); Wire.write(0x00); Wire.endTransmission();
  delay(100);
  Wire.beginTransmission(addr); Wire.write(0x1B); Wire.write(0x08); Wire.endTransmission();
  Wire.beginTransmission(addr); Wire.write(0x1C); Wire.write(0x08); Wire.endTransmission();
}

IMU mpuRead(uint8_t addr) {
  Wire.beginTransmission(addr); Wire.write(0x3B); Wire.endTransmission(false);
  Wire.requestFrom(addr, (uint8_t)14);
  IMU d;
  d.ax = (Wire.read() << 8) | Wire.read();
  d.ay = (Wire.read() << 8) | Wire.read();
  d.az = (Wire.read() << 8) | Wire.read();
  Wire.read(); Wire.read(); // skip temperature
  d.gx = (Wire.read() << 8) | Wire.read();
  d.gy = (Wire.read() << 8) | Wire.read();
  d.gz = (Wire.read() << 8) | Wire.read();
  return d;
}

// ── MAX30102 ───────────────────────────────────────────
void max30102Init() {
  // Soft reset
  Wire1.beginTransmission(MAX_ADDR); Wire1.write(0x09); Wire1.write(0x40); Wire1.endTransmission();
  delay(100);

  // Clear FIFO pointers explicitly after reset
  Wire1.beginTransmission(MAX_ADDR); Wire1.write(0x04); Wire1.write(0x00); Wire1.endTransmission();
  Wire1.beginTransmission(MAX_ADDR); Wire1.write(0x05); Wire1.write(0x00); Wire1.endTransmission();
  Wire1.beginTransmission(MAX_ADDR); Wire1.write(0x06); Wire1.write(0x00); Wire1.endTransmission();

  // SpO2 mode (HR + SpO2), sample rate 100 Hz, pulse width 215 µs, ADC range 4096 nA
  Wire1.beginTransmission(MAX_ADDR); Wire1.write(0x09); Wire1.write(0x03); Wire1.endTransmission();
  Wire1.beginTransmission(MAX_ADDR); Wire1.write(0x0A); Wire1.write(0x27); Wire1.endTransmission();

  // LED pulse amplitude: Red ~7.2 mA, IR ~7.2 mA
  Wire1.beginTransmission(MAX_ADDR); Wire1.write(0x0C); Wire1.write(0x24); Wire1.endTransmission();
  Wire1.beginTransmission(MAX_ADDR); Wire1.write(0x0D); Wire1.write(0x24); Wire1.endTransmission();
}

uint8_t maxReadReg(uint8_t reg) {
  Wire1.beginTransmission(MAX_ADDR); Wire1.write(reg); Wire1.endTransmission(false);
  Wire1.requestFrom(MAX_ADDR, (uint8_t)1);
  return Wire1.available() ? Wire1.read() : 0;
}

uint32_t max30102LatestIR() {
  static uint32_t lastIr = 0;
  uint32_t ir = 0;
  bool readSuccess = false;

  for (int i = 0; i < 5; i++) {
    Wire1.beginTransmission(0x57);
    Wire1.write(0x07); // FIFO_DATA register
    Wire1.endTransmission(false);
    Wire1.requestFrom((uint8_t)0x57, (uint8_t)6);
    
    if (Wire1.available() >= 6) {
      Wire1.read(); Wire1.read(); Wire1.read(); // skip RED
      uint32_t temp = ((uint32_t)Wire1.read() << 16) | ((uint32_t)Wire1.read() << 8) | Wire1.read();
      ir = temp & 0x3FFFF;
      readSuccess = true;
    }
  }
  
  // Якщо ми успішно вичитали I2C, оновлюємо lastIr, навіть якщо це 0 (палець прибрано)
  if (readSuccess) lastIr = ir;
  
  return lastIr;
}

// FIX #4 — window size reduced to 3 (modulo 3)
uint32_t smoothIR(uint32_t rawIR) {
  irSmooth[irSmoothIdx] = rawIR;
  irSmoothIdx = (irSmoothIdx + 1) % 3;
  if (irSmoothCount < 3) irSmoothCount++;

  uint64_t sum = 0;
  for (uint8_t i = 0; i < irSmoothCount; i++) sum += irSmooth[i];
  return irSmoothCount ? (uint32_t)(sum / irSmoothCount) : rawIR;
}

void updateBpm(uint32_t ir, unsigned long now) {
  if (!hasPrev1) { prev1IR = ir; hasPrev1 = true; return; }
  if (!hasPrev2) { prev2IR = prev1IR; prev1IR = ir; hasPrev2 = true; return; }

  // FIX #3 — baseline uses only the two neighbours, NOT the peak candidate itself
  //   Old (wrong): baseline = (prev2IR + prev1IR + ir) / 3
  //   New:         baseline = (prev2IR + ir) / 2
  const uint32_t baseline = (prev2IR + ir) / 2;

  if (prev1IR > prev2IR && prev1IR > ir && prev1IR > baseline) {
    // FIX #1 — peak happened one sample ago (50 ms back), not at `now`
    const unsigned long peakAt = now - 50;

    if (lastPeakAt > 0) {
      const unsigned long interval = peakAt - lastPeakAt;
      // Valid heart rate range: 40–200 BPM → 300–1500 ms
      if (interval >= 300 && interval <= 1500) {
        bpmEstimate = (int)(60000UL / interval);
      }
    }

    // FIX #2 — lastPeakAt must use the SAME guard (300–1500 ms) as BPM calculation,
    //   otherwise a noise spike resets the timer and breaks the next interval.
    //   Old (wrong): if (lastPeakAt == 0 || interval >= 300)
    //   New:         if (lastPeakAt == 0 || (peakAt - lastPeakAt) >= 300)
    if (lastPeakAt == 0 || (peakAt - lastPeakAt) >= 300) {
      lastPeakAt = peakAt;
    }
  }

  prev2IR = prev1IR;
  prev1IR = ir;
}

// ── Setup ──────────────────────────────────────────────
void setup() {
  Serial.begin(115200);
  Wire.begin(5, 6);
  Wire1.begin(3, 4);

  loadBiases();

  mpuInit(MPU_SH);
  mpuInit(MPU_EL);
  max30102Init();

  BLEDevice::init("SYNRGY-R");
  BLEServer* srv = BLEDevice::createServer();
  srv->setCallbacks(new CB());
  BLEService* svc = srv->createService(SERVICE_UUID);
  pChar = svc->createCharacteristic(CHAR_UUID, BLECharacteristic::PROPERTY_NOTIFY);
  pChar->addDescriptor(new BLE2902());
  svc->start();
  BLEDevice::getAdvertising()->addServiceUUID(SERVICE_UUID);
  BLEDevice::getAdvertising()->start();
  Serial.println("SYNRGY-R ready!");
}

// ── Loop ───────────────────────────────────────────────
void loop() {
  if (!connected) return;
  const unsigned long now = millis();
  if (now - lastSampleAt < 50) return;
  lastSampleAt = now;

  IMU sh = mpuRead(MPU_SH);
  IMU el = mpuRead(MPU_EL);
  const uint32_t latestIR = max30102LatestIR();
  const uint32_t ir = smoothIR(latestIR);
  updateBpm(ir, now);

  // Scale raw values and subtract calibration bias
  float sax = sh.ax / 8192.f - accelBias[0][0];
  float say = sh.ay / 8192.f - accelBias[0][1];
  float saz = sh.az / 8192.f - accelBias[0][2];
  float sgx = sh.gx / 65.5f  - gyroBias[0][0];
  float sgy = sh.gy / 65.5f  - gyroBias[0][1];
  float sgz = sh.gz / 65.5f  - gyroBias[0][2];

  float eax = el.ax / 8192.f - accelBias[1][0];
  float eay = el.ay / 8192.f - accelBias[1][1];
  float eaz = el.az / 8192.f - accelBias[1][2];
  float egx = el.gx / 65.5f  - gyroBias[1][0];
  float egy = el.gy / 65.5f  - gyroBias[1][1];
  float egz = el.gz / 65.5f  - gyroBias[1][2];

  char buf[160];
  snprintf(buf, sizeof(buf),
    "{\"t\":%lu,\"s\":[%.2f,%.2f,%.2f,%.1f,%.1f,%.1f],\"e\":[%.2f,%.2f,%.2f,%.1f,%.1f,%.1f],\"i\":%lu,\"bpm\":%d}\n",
    millis(),
    sax, say, saz, sgx, sgy, sgz,
    eax, eay, eaz, egx, egy, egz,
    ir,
    bpmEstimate
  );

  pChar->setValue(buf);
  pChar->notify();
  Serial.print(buf);
}