#include <Arduino.h>
#include <BLEDevice.h>
#include <BLEServer.h>
#include <BLEUtils.h>
#include <BLE2902.h>
#include <Wire.h>
#include <MPU9250.h>

// ─── BLE UUIDs ───────────────────────────────────────────────
#define SERVICE_UUID      "ABCD1234-0000-1000-8000-00805F9B34FB"
#define CHAR_ACCEL        "ABCD1234-0001-1000-8000-00805F9B34FB"
#define CHAR_GYRO         "ABCD1234-0002-1000-8000-00805F9B34FB"
#define CHAR_MAG          "ABCD1234-0003-1000-8000-00805F9B34FB"
#define CHAR_EULER        "ABCD1234-0004-1000-8000-00805F9B34FB"

MPU9250 mpu;

BLEServer*         pServer         = nullptr;
BLECharacteristic* pCharAccel      = nullptr;
BLECharacteristic* pCharGyro       = nullptr;
BLECharacteristic* pCharMag        = nullptr;
BLECharacteristic* pCharEuler      = nullptr;
bool               deviceConnected = false;

unsigned long lastSend = 0;
const int     SEND_RATE = 20; // 50 Hz

// ─────────────────────────────────────────────────────────────
class ServerCallbacks : public BLEServerCallbacks {
  void onConnect(BLEServer* pS) override {
    deviceConnected = true;
    Serial.println("[BLE] Підключено!");
  }
  void onDisconnect(BLEServer* pS) override {
    deviceConnected = false;
    BLEDevice::startAdvertising();
  }
};

// ─────────────────────────────────────────────────────────────
void initBLE() {
  BLEDevice::init("SYNRGY-B");
  pServer = BLEDevice::createServer();
  pServer->setCallbacks(new ServerCallbacks());

  BLEService* pService = pServer->createService(BLEUUID(SERVICE_UUID), 20);

  auto makeChar = [&](const char* uuid) -> BLECharacteristic* {
    BLECharacteristic* c = pService->createCharacteristic(
      uuid,
      BLECharacteristic::PROPERTY_READ | BLECharacteristic::PROPERTY_NOTIFY
    );
    c->addDescriptor(new BLE2902());
    return c;
  };

  pCharAccel = makeChar(CHAR_ACCEL);
  pCharGyro  = makeChar(CHAR_GYRO);
  pCharMag   = makeChar(CHAR_MAG);
  pCharEuler = makeChar(CHAR_EULER);

  pService->start();
  BLEDevice::getAdvertising()->addServiceUUID(SERVICE_UUID);
  BLEDevice::startAdvertising();
  Serial.println("[BLE] SYNRGY-B готовий...");
}

// ─────────────────────────────────────────────────────────────
void computeEuler(float& roll, float& pitch, float& yaw) {
  float ax = mpu.getAccX(), ay = mpu.getAccY(), az = mpu.getAccZ();
  float mx = mpu.getMagX(), my = mpu.getMagY(), mz = mpu.getMagZ();

  roll  = atan2(ay, az) * RAD_TO_DEG;
  pitch = atan2(-ax, sqrt(ay*ay + az*az)) * RAD_TO_DEG;

  float cosR = cos(roll * DEG_TO_RAD), sinR = sin(roll * DEG_TO_RAD);
  float cosP = cos(pitch * DEG_TO_RAD), sinP = sin(pitch * DEG_TO_RAD);

  float Mx = mx * cosP + mz * sinP;
  float My = mx * sinR * sinP + my * cosR - mz * sinR * cosP;
  yaw = atan2(-My, Mx) * RAD_TO_DEG;
  if (yaw < 0) yaw += 360.0f;
}

// ─────────────────────────────────────────────────────────────
void sendSensorData() {
  if (!mpu.update()) return;

  float accelData[3] = { mpu.getAccX(), mpu.getAccY(), mpu.getAccZ() };
  pCharAccel->setValue((uint8_t*)accelData, sizeof(accelData));
  pCharAccel->notify();

  float gyroData[3] = { mpu.getGyroX(), mpu.getGyroY(), mpu.getGyroZ() };
  pCharGyro->setValue((uint8_t*)gyroData, sizeof(gyroData));
  pCharGyro->notify();

  float magData[3] = { mpu.getMagX(), mpu.getMagY(), mpu.getMagZ() };
  pCharMag->setValue((uint8_t*)magData, sizeof(magData));
  pCharMag->notify();

  float roll, pitch, yaw;
  computeEuler(roll, pitch, yaw);
  float eulerData[3] = { roll, pitch, yaw };
  pCharEuler->setValue((uint8_t*)eulerData, sizeof(eulerData));
  pCharEuler->notify();
}

// ─────────────────────────────────────────────────────────────
void setup() {
  Serial.begin(115200);
  Wire.begin(21, 22);
  delay(100);

  if (!mpu.setup(0x68)) {
    Serial.println("[ERROR] MPU9250 не знайдено!");
    while (1) delay(100);
  }

  initBLE();
  Serial.println("[OK] SYNRGY-B запущено!");
}

void loop() {
  if (deviceConnected && millis() - lastSend >= SEND_RATE) {
    lastSend = millis();
    sendSensorData();
  }

  static unsigned long lastPrint = 0;
  if (millis() - lastPrint >= 2000) {
    lastPrint = millis();
    if (mpu.update()) {
      Serial.printf("[DATA] Roll:%.1f Pitch:%.1f Yaw:%.1f | BLE:%s\n",
        mpu.getRoll(), mpu.getPitch(), mpu.getYaw(),
        deviceConnected ? "ON" : "OFF");
    }
  }
}