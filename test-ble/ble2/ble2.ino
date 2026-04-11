#include <BLEDevice.h>
#include <BLEUtils.h>
#include <BLEServer.h>

// Використовуйте різні імена для кожного модуля: "XIAO_ESP32_1" та "XIAO_ESP32_2"
#define DEVICE_NAME "XIAO_ESP32_2" 
#define SERVICE_UUID        "4fafc201-1fb5-459e-8fcc-c5c9c331914b"
#define CHARACTERISTIC_UUID "beb5483e-36e1-4688-b7f5-ea07361b26a8"

BLECharacteristic *pCharacteristic;
bool deviceConnected = false;
int counter = 0;

class MyServerCallbacks: public BLEServerCallbacks {
    void onConnect(BLEServer* pServer) {
      deviceConnected = true;
    };
    void onDisconnect(BLEServer* pServer) {
      deviceConnected = false;
      // Перезапуск реклами, щоб можна було підключитися знову
      BLEDevice::startAdvertising();
    }
};

void setup() {
  Serial.begin(115200);
  BLEDevice::init(DEVICE_NAME);
  
  BLEServer *pServer = BLEDevice::createServer();
  pServer->setCallbacks(new MyServerCallbacks());

  BLEService *pService = pServer->createService(SERVICE_UUID);

  pCharacteristic = pService->createCharacteristic(
                      CHARACTERISTIC_UUID,
                      BLECharacteristic::PROPERTY_READ |
                      BLECharacteristic::PROPERTY_NOTIFY
                    );

  pService->start();
  BLEAdvertising *pAdvertising = BLEDevice::getAdvertising();
  pAdvertising->addServiceUUID(SERVICE_UUID);
  pAdvertising->setScanResponse(true);
  BLEDevice::startAdvertising();
  Serial.println("BLE сервер запущено. Чекаю на підключення...");
}

void loop() {
  if (deviceConnected) {
    String value = "Data: " + String(counter++);
    pCharacteristic->setValue(value.c_str());
    pCharacteristic->notify(); // Надсилаємо дані додатку
    Serial.println("Відправлено: " + value);
    delay(2000); 
  }
}