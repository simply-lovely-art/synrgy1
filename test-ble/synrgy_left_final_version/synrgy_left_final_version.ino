// SYNRGY-L — Left arm firmware
// Identical to SYNRGY-R except: no MAX30102, JSON keys sl/el, CHAR_UUID ...b8

#include <BLEDevice.h>
#include <BLEServer.h>
#include <BLEUtils.h>
#include <BLE2902.h>
#include <Wire.h>
#include <EEPROM.h>

#define SERVICE_UUID "4fafc201-1fb5-459e-8fcc-c5c9c331914b"
#define CHAR_UUID    "beb5483e-36e1-4688-b7f5-ea07361b26b8"

#define MPU_SH  0x69
#define MPU_EL  0x68

#define EEPROM_SIZE  512
#define BLOCK_SIZE   24
#define getGyroAddr(n)   ((n) * BLOCK_SIZE)
#define getAccelAddr(n)  ((n) * BLOCK_SIZE + 12)

struct IMU { int16_t ax,ay,az,gx,gy,gz; };

BLECharacteristic* pChar = nullptr;
bool connected = false;

float gyroBias[2][3];
float accelBias[2][3];
unsigned long lastSampleAt = 0;

// ── BLE callbacks ──────────────────────────────────────
class CB : public BLEServerCallbacks {
  void onConnect(BLEServer* s)    { connected = true;  Serial.println("Connected"); }
  void onDisconnect(BLEServer* s) { connected = false; s->startAdvertising(); }
};

// ── EEPROM ─────────────────────────────────────────────
float eepromReadFloat(int addr) {
  float val; uint8_t* p = (uint8_t*)&val;
  for (int i = 0; i < 4; i++) p[i] = EEPROM.read(addr + i);
  return val;
}

void loadBiases() {
  EEPROM.begin(EEPROM_SIZE);
  for (int s = 0; s < 2; s++) {
    for (int j = 0; j < 3; j++) {
      gyroBias[s][j]  = eepromReadFloat(getGyroAddr(s)  + j*4);
      accelBias[s][j] = eepromReadFloat(getAccelAddr(s) + j*4);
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
  d.ax=(Wire.read()<<8)|Wire.read(); d.ay=(Wire.read()<<8)|Wire.read(); d.az=(Wire.read()<<8)|Wire.read();
  Wire.read(); Wire.read();
  d.gx=(Wire.read()<<8)|Wire.read(); d.gy=(Wire.read()<<8)|Wire.read(); d.gz=(Wire.read()<<8)|Wire.read();
  return d;
}

// ── Setup ──────────────────────────────────────────────
void setup() {
  Serial.begin(115200);
  Wire.begin(5, 6);

  loadBiases();

  mpuInit(MPU_SH);
  mpuInit(MPU_EL);

  BLEDevice::init("SYNRGY-L");
  BLEServer* srv = BLEDevice::createServer();
  srv->setCallbacks(new CB());
  BLEService* svc = srv->createService(SERVICE_UUID);
  pChar = svc->createCharacteristic(CHAR_UUID, BLECharacteristic::PROPERTY_NOTIFY);
  pChar->addDescriptor(new BLE2902());
  svc->start();
  BLEDevice::getAdvertising()->addServiceUUID(SERVICE_UUID);
  BLEDevice::getAdvertising()->start();
  Serial.println("SYNRGY-L ready!");
}

// ── Loop ───────────────────────────────────────────────
void loop() {
  if (!connected) return;
  const unsigned long now = millis();
  if (now - lastSampleAt < 50) return;
  lastSampleAt = now;

  IMU sh = mpuRead(MPU_SH);
  IMU el = mpuRead(MPU_EL);

  // Масштабування + відніманя bias
  float sax = sh.ax/8192.f - accelBias[0][0];
  float say = sh.ay/8192.f - accelBias[0][1];
  float saz = sh.az/8192.f - accelBias[0][2];
  float sgx = sh.gx/65.5f  - gyroBias[0][0];
  float sgy = sh.gy/65.5f  - gyroBias[0][1];
  float sgz = sh.gz/65.5f  - gyroBias[0][2];

  float eax = el.ax/8192.f - accelBias[1][0];
  float eay = el.ay/8192.f - accelBias[1][1];
  float eaz = el.az/8192.f - accelBias[1][2];
  float egx = el.gx/65.5f  - gyroBias[1][0];
  float egy = el.gy/65.5f  - gyroBias[1][1];
  float egz = el.gz/65.5f  - gyroBias[1][2];

  char buf[128];
  snprintf(buf, sizeof(buf),
    "{\"t\":%lu,\"sl\":[%.2f,%.2f,%.2f,%.1f,%.1f,%.1f],\"el\":[%.2f,%.2f,%.2f,%.1f,%.1f,%.1f]}\n",
    millis(),
    sax,say,saz,sgx,sgy,sgz,
    eax,eay,eaz,egx,egy,egz
  );

  pChar->setValue(buf);
  pChar->notify();
  Serial.print(buf);
}
