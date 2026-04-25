/*
 * XIAO ESP32 + 2x GY-9250 (MPU-9250) → BLE  [RIGHT HAND]
 * 
 * WIRING (I2C shared bus):
 *   Both sensors share SDA and SCL pins:
 *     SDA → connect both sensors' SDA to ESP32 SDA pin
 *     SCL → connect both sensors' SCL to ESP32 SCL pin
 *     VCC → 3.3V
 *     GND → GND
 *
 *   Address selection via AD0 pin:
 *     Sensor 1 (wrist):   AD0 → GND   (address 0x68)
 *     Sensor 2 (forearm): AD0 → 3.3V  (address 0x69)
 *
 * BLE: One service, two characteristics (one per sensor).
 *       Each sends CSV: "ax,ay,az,gx,gy,gz"
 *
 * LIBRARY: Install "MPU9250_asukiaaa" via Arduino Library Manager
 *
 * NOTE: This firmware uses DIFFERENT UUIDs from the left-hand device
 *       so both can be connected simultaneously.
 */

#include <BLEDevice.h>
#include <BLEUtils.h>
#include <BLEServer.h>
#include <BLE2902.h>
#include <Wire.h>
#include <MPU9250_asukiaaa.h>

// ── Config ──────────────────────────────────────────────
#define DEVICE_NAME         "XIAO_ESP32_IMU_R"

#define SERVICE_UUID        "6fafc201-1fb5-459e-8fcc-c5c9c331914b"
#define CHAR_SENSOR1_UUID   "deb5483e-36e1-4688-b7f5-ea07361b26a8"
#define CHAR_SENSOR2_UUID   "deb5483e-36e1-4688-b7f5-ea07361b26a9"

// Update interval in ms (100ms = 10 Hz)
// 100ms = 10 Hz — good balance between responsiveness and BLE stability
#define UPDATE_INTERVAL_MS  100

// ── Sensors ─────────────────────────────────────────────
MPU9250_asukiaaa sensor1(0x68);  // AD0 → GND  (wrist)
MPU9250_asukiaaa sensor2(0x69);  // AD0 → 3.3V (forearm)

// ── BLE ─────────────────────────────────────────────────
BLECharacteristic *pCharSensor1;
BLECharacteristic *pCharSensor2;
bool deviceConnected = false;
bool prevConnected = false;

class MyServerCallbacks : public BLEServerCallbacks {
  void onConnect(BLEServer* pServer) override {
    deviceConnected = true;
    Serial.println("Client connected");
  }

  void onDisconnect(BLEServer* pServer) override {
    deviceConnected = false;
    Serial.println("Client disconnected");
  }
};

// ── Format sensor data as CSV string ────────────────────
String formatSensorData(MPU9250_asukiaaa &sensor) {
  char buf[80];
  snprintf(buf, sizeof(buf), "%.2f,%.2f,%.2f,%.2f,%.2f,%.2f",
    sensor.accelX(), sensor.accelY(), sensor.accelZ(),
    sensor.gyroX(),  sensor.gyroY(),  sensor.gyroZ()
  );
  return String(buf);
}

// ── Setup ───────────────────────────────────────────────
void setup() {
  Serial.begin(115200);
  Serial.println("Starting XIAO ESP32 + 2x MPU-9250 [RIGHT HAND]...");

  // Init I2C (uses default SDA/SCL pins for your board)
  Wire.begin();

  // Init sensors
  sensor1.setWire(&Wire);
  sensor2.setWire(&Wire);

  sensor1.beginAccel();
  sensor1.beginGyro();

  sensor2.beginAccel();
  sensor2.beginGyro();

  Serial.println("Sensors initialized");

  // ── Init BLE ──
  BLEDevice::init(DEVICE_NAME);

  BLEServer *pServer = BLEDevice::createServer();
  pServer->setCallbacks(new MyServerCallbacks());

  BLEService *pService = pServer->createService(
    BLEUUID(SERVICE_UUID), 20  // 20 handles (need more for 2 chars + descriptors)
  );

  // Characteristic for Sensor 1 (wrist)
  pCharSensor1 = pService->createCharacteristic(
    CHAR_SENSOR1_UUID,
    BLECharacteristic::PROPERTY_READ | BLECharacteristic::PROPERTY_NOTIFY
  );
  pCharSensor1->addDescriptor(new BLE2902());

  // Characteristic for Sensor 2 (forearm)
  pCharSensor2 = pService->createCharacteristic(
    CHAR_SENSOR2_UUID,
    BLECharacteristic::PROPERTY_READ | BLECharacteristic::PROPERTY_NOTIFY
  );
  pCharSensor2->addDescriptor(new BLE2902());

  pService->start();

  BLEAdvertising *pAdvertising = BLEDevice::getAdvertising();
  pAdvertising->addServiceUUID(SERVICE_UUID);
  pAdvertising->setScanResponse(true);
  pAdvertising->setMinPreferred(0x06);
  BLEDevice::startAdvertising();

  Serial.println("BLE server started [RIGHT HAND]. Waiting for connection...");
}

// ── Loop ────────────────────────────────────────────────
void loop() {
  // Handle reconnection: restart advertising when client disconnects
  if (!deviceConnected && prevConnected) {
    delay(500);
    BLEDevice::startAdvertising();
    Serial.println("Restarted advertising");
  }
  prevConnected = deviceConnected;

  if (deviceConnected) {
    // Read sensor 1 (wrist)
    if (sensor1.accelUpdate() == 0 && sensor1.gyroUpdate() == 0) {
      String data1 = formatSensorData(sensor1);
      pCharSensor1->setValue(data1.c_str());
      pCharSensor1->notify();
    }

    // Read sensor 2 (forearm)
    if (sensor2.accelUpdate() == 0 && sensor2.gyroUpdate() == 0) {
      String data2 = formatSensorData(sensor2);
      pCharSensor2->setValue(data2.c_str());
      pCharSensor2->notify();
    }
  }

  delay(UPDATE_INTERVAL_MS);
}
