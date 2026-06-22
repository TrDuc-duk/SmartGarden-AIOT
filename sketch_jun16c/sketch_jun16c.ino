#include <WiFi.h>
#include <PubSubClient.h>
#include <ArduinoJson.h>
#include <DHT.h>
#include "McpXiaozhi.h"
// ==========================================
// CẤU HÌNH WIFI
// ==========================================
const char* WIFI_SSID = "your_username";
const char* WIFI_PASSWORD = "your_password";

// ==========================================
// CẤU HÌNH MQTT BROKER
// ==========================================
const char* MQTT_BROKER = "your_ip";  // IP máy tính chạy server (thay đổi theo IP)
const int MQTT_PORT = 1883;
const char* MQTT_CLIENT_ID = "ESP32_001";  // ID thiết bị (phải unique)

// Garden ID - phải khớp với garden trong database
const int GARDEN_ID = 1; 
// ==========================================
// CẤU HÌNH CHÂN GPIO
// ==========================================
#define DHTPIN 4
#define DHTTYPE DHT11
DHT dht(DHTPIN, DHTTYPE);

#define SOIL_PIN 32    // Cảm biến độ ẩm đất (Analog)
#define LIGHT_DO 34    // Cảm biến ánh sáng (Digital)
#define RELAY_PUMP 25  // Relay điều khiển máy bơm
#define LED_PIN 27     // LED

#define ON HIGH
#define OFF LOW
// Cấu hình logic cho Đèn LED (Đảo ngược lại: HIGH là sáng)
#define LED_ON   HIGH
#define LED_OFF  LOW

// MQTT TOPICS

char TOPIC_SENSORS[50];
char TOPIC_STATUS[50];
char TOPIC_COMMAND[50];
char TOPIC_COMMAND_ACK[50];

WiFiClient espClient;
PubSubClient mqttClient(espClient);

// Trạng thái thiết bị
bool pumpStatus = false;
bool ledStatus = false;
bool isConnected = false;

// Timing
unsigned long lastSensorSend = 0;
unsigned long lastStatusSend = 0;
unsigned long lastReconnectAttempt = 0;

const unsigned long SENSOR_INTERVAL = 3000;     // Gửi sensor mỗi 3 giây
const unsigned long STATUS_INTERVAL = 10000;    // Gửi status mỗi 10 giây
const unsigned long RECONNECT_INTERVAL = 5000;  // Thử reconnect mỗi 5 giây

// Auto pump off timer
unsigned long pumpStartTime = 0;
unsigned long pumpDuration = 0;
bool autoPumpOff = false;


// ==========================================
// HÀM ĐIỀU KHIỂN THIẾT BỊ (Dùng chung cho MQTT & MCP)
// ==========================================
void controlPump(bool state, int duration = 60) {
  if (state) {
    digitalWrite(RELAY_PUMP, ON);
    pumpStatus = true;
    pumpStartTime = millis();
    pumpDuration = duration * 1000UL;
    autoPumpOff = true;
    Serial.printf("💧 [CONTROL] Pump ON (duration: %d seconds)\n", duration);
  } else {
    digitalWrite(RELAY_PUMP, OFF);
    pumpStatus = false;
    autoPumpOff = false;
    Serial.println("💧 [CONTROL] Pump OFF");
  }
  sendDeviceStatus(); // Cập nhật trạng thái lên MQTT ngay lập tức
}

void controlLed(bool state) {
  if (state) {
    digitalWrite(LED_PIN, LED_ON);
    ledStatus = true;
    Serial.println("💡 [CONTROL] LED ON");
  } else {
    digitalWrite(LED_PIN, LED_OFF);
    ledStatus = false;
    Serial.println("💡 [CONTROL] LED OFF");
  }
  sendDeviceStatus(); // Cập nhật trạng thái lên MQTT ngay lập tức
}

// SETUP

void setup() {
  Serial.begin(115200);
  Serial.println("\n\n=================================");
  Serial.println("   SMART GARDEN ESP32 STARTING   ");
  Serial.println("=================================\n");

  // Khởi tạo GPIO
  setupGPIO();

  // Khởi tạo DHT sensor
  dht.begin();

  // Tạo MQTT topics
  setupTopics();

  // Kết nối WiFi
  connectWiFi();

  // Khởi tạo MCP Xiaozhi (Thêm dòng này)
  setupMCP();

  // Cấu hình MQTT
  mqttClient.setServer(MQTT_BROKER, MQTT_PORT);
  mqttClient.setCallback(mqttCallback);
  mqttClient.setBufferSize(512);

  // Kết nối MQTT
  connectMQTT();

  Serial.println("\n Setup completed!");
  Serial.println("=================================\n");
}

// LOOP
void loop() {
  // Duy trì kết nối MCP (Thêm dòng này)
  loopMCP();
  // Kiểm tra kết nối MQTT
  if (!mqttClient.connected()) {
    unsigned long now = millis();
    if (now - lastReconnectAttempt > RECONNECT_INTERVAL) {
      lastReconnectAttempt = now;
      connectMQTT();
    }
  } else {
    mqttClient.loop();
  }

  // Gửi dữ liệu sensor định kỳ
  unsigned long now = millis();
  if (now - lastSensorSend >= SENSOR_INTERVAL) {
    lastSensorSend = now;
    sendSensorData();

    checkAutoPumpOn(); // check bật bơm
  }

  // Gửi status định kỳ
  if (now - lastStatusSend >= STATUS_INTERVAL) {
    lastStatusSend = now;
    sendDeviceStatus();
  }

  // Kiểm tra auto pump off
  checkAutoPumpOff();
}

// SETUP FUNCTIONS
void setupGPIO() {
  // 1. Ghi sẵn mức LOW (Tắt) vào chân GPIO TRƯỚC (Sửa lại chữ HIGH thành LOW)
  digitalWrite(RELAY_PUMP, OFF); 
  digitalWrite(LED_PIN, LED_OFF);

  // 2. SAU ĐÓ mới cấu hình chân thành OUTPUT
  pinMode(RELAY_PUMP, OUTPUT);
  pinMode(LED_PIN, OUTPUT);

  // Input pins
  pinMode(SOIL_PIN, INPUT);
  pinMode(LIGHT_DO, INPUT);

  Serial.println(" GPIO initialized");
}

void setupTopics() {
  sprintf(TOPIC_SENSORS, "garden/%d/sensors", GARDEN_ID);
  sprintf(TOPIC_STATUS, "garden/%d/status", GARDEN_ID);
  sprintf(TOPIC_COMMAND, "garden/%d/command", GARDEN_ID);
  sprintf(TOPIC_COMMAND_ACK, "garden/%d/command/ack", GARDEN_ID);

  Serial.println("📡 MQTT Topics:");
  Serial.printf("   Sensors: %s\n", TOPIC_SENSORS);
  Serial.printf("   Status:  %s\n", TOPIC_STATUS);
  Serial.printf("   Command:  %s\n", TOPIC_COMMAND);
  Serial.printf("   ACK:     %s\n", TOPIC_COMMAND_ACK);
}

// WIFI FUNCTIONS

void connectWiFi() {
  Serial.printf(" Connecting to WiFi:  %s", WIFI_SSID);

  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);

  int attempts = 0;
  while (WiFi.status() != WL_CONNECTED && attempts < 30) {
    delay(500);
    Serial.print(".");
    attempts++;
  }

  if (WiFi.status() == WL_CONNECTED) {
    Serial.println(" Connected!");
    Serial.printf("   IP Address: %s\n", WiFi.localIP().toString().c_str());
    Serial.printf("   Signal Strength: %d dBm\n", WiFi.RSSI());
  } else {
    Serial.println(" Failed!");
    Serial.println("<!> Restarting in 5 seconds.. .");
    delay(5000);
    ESP.restart();
  }
}

// MQTT FUNCTIONS
void connectMQTT() {
  Serial.printf("🔌 Connecting to MQTT Broker: %s:%d\n", MQTT_BROKER, MQTT_PORT);

  if (mqttClient.connect(MQTT_CLIENT_ID)) {
    Serial.println("MQTT Connected!");
    isConnected = true;

    // Subscribe to command topic
    mqttClient.subscribe(TOPIC_COMMAND);
    Serial.printf(" Subscribed to: %s\n", TOPIC_COMMAND);

    // Gửi status ngay khi kết nối
    sendDeviceStatus();
  } else {
    Serial.printf(" MQTT Connection failed, rc=%d\n", mqttClient.state());
    isConnected = false;
  }
}

// Callback khi nhận message từ MQTT
void mqttCallback(char* topic, byte* payload, unsigned int length) {
  // Convert payload to string
  char message[length + 1];
  memcpy(message, payload, length);
  message[length] = '\0';

  Serial.println("\n ====== MESSAGE RECEIVED ======");
  Serial.printf("   Topic: %s\n", topic);
  Serial.printf("   Payload: %s\n", message);

  // Parse JSON
  StaticJsonDocument<256> doc;
  DeserializationError error = deserializeJson(doc, message);

  if (error) {
    Serial.printf(" JSON parse error: %s\n", error.c_str());
    return;
  }

  // Xử lý command
  const char* commandId = doc["command_id"];
  const char* action = doc["action"];

  if (commandId && action) {
    processCommand(commandId, action, doc);
  }

  Serial.println("=================================\n");
}

void processCommand(const char* commandId, const char* action, StaticJsonDocument<256>& doc) {
  Serial.printf("🎮 Processing command: %s - %s\n", commandId, action);

  bool success = true; // Mặc định giả định lệnh hợp lệ
  String resultMessage = "";

  if (strcmp(action, "pump_on") == 0) {
    // Tối ưu: Sử dụng toán tử | của ArduinoJson để gán giá trị mặc định (60s) nếu key không tồn tại
    int duration = doc["parameters"]["duration_seconds"] | 60; 
    
    controlPump(true, duration); // Gọi hàm dùng chung
    resultMessage = "Pump turned ON for " + String(duration) + " seconds";
  } 
  else if (strcmp(action, "pump_off") == 0) {
    controlPump(false); // Gọi hàm dùng chung
    resultMessage = "Pump turned OFF";
  } 
  else if (strcmp(action, "led_on") == 0) {
    controlLed(true); // Gọi hàm dùng chung
    resultMessage = "LED turned ON";
  } 
  else if (strcmp(action, "led_off") == 0) {
    controlLed(false); // Gọi hàm dùng chung
    resultMessage = "LED turned OFF";
  } 
  else {
    success = false;
    resultMessage = "Unknown action: " + String(action);
    Serial.printf("⚠️ Unknown action: %s\n", action);
  }

  // Gửi phản hồi ACK về cho Server
  sendCommandAck(commandId, success, resultMessage.c_str());
  
  // LƯU Ý: Không gọi sendDeviceStatus() ở đây nữa.
  // Việc cập nhật trạng thái đã được xử lý bên trong controlPump() và controlLed().
}

void sendCommandAck(const char* commandId, bool success, const char* message) {
  StaticJsonDocument<256> doc;

  doc["command_id"] = commandId;
  doc["device_id"] = MQTT_CLIENT_ID;
  doc["status"] = success ? "success" : "failed";
  doc["message"] = message;
  doc["timestamp"] = millis();

  char buffer[256];
  serializeJson(doc, buffer);

  mqttClient.publish(TOPIC_COMMAND_ACK, buffer);

  Serial.printf(" ACK sent: %s - %s\n", commandId, success ? "success" : "failed");
}

// SENSOR FUNCTIONS
float readTemperature() {
  float temp = dht.readTemperature();
  if (isnan(temp)) {
    Serial.println("Failed to read temperature!");
    return -999;
  }
  return temp;
}

float readHumidity() {
  float hum = dht.readHumidity();
  if (isnan(hum)) {
    Serial.println("Failed to read humidity!");
    return -999;
  }
  return hum;
}

float readSoilMoisture() {
  int rawValue = analogRead(SOIL_PIN);

  // Chuyển đổi giá trị analog (0-4095) sang phần trăm
  // Lưu ý: Cảm biến độ ẩm đất thường có giá trị cao khi khô, thấp khi ướt
  // Điều chỉnh MIN/MAX theo cảm biến thực tế của bạn
  const int DRY_VALUE = 4095;  // Giá trị khi đất khô hoàn toàn
  const int WET_VALUE = 1500;  // Giá trị khi đất ướt hoàn toàn

  float moisture = map(rawValue, DRY_VALUE, WET_VALUE, 0, 100);
  moisture = constrain(moisture, 0, 100);

  return moisture;
}

bool readLightSensor() {
  // Digital output:  HIGH = sáng, LOW = tối (hoặc ngược lại tùy module)
  // Kiểm tra module của bạn và điều chỉnh logic phù hợp
  int value = digitalRead(LIGHT_DO);

  // Giả sử:  LOW = tối (is_dark = true), HIGH = sáng (is_dark = false)
  return (value == HIGH);
}

void sendSensorData() {
  float temperature = readTemperature();
  float airHumidity = readHumidity();
  float soilMoisture = readSoilMoisture();
  bool isDark = readLightSensor();

  // Kiểm tra giá trị hợp lệ
  if (temperature == -999 || airHumidity == -999) {
    Serial.println("Skipping sensor data (invalid readings)");
    return;
  }

  StaticJsonDocument<256> doc;

  doc["device_id"] = MQTT_CLIENT_ID;
  doc["timestamp"] = millis();

  JsonObject sensors = doc.createNestedObject("sensors");
  sensors["temperature"] = round(temperature * 10) / 10.0;     // 1 decimal
  sensors["air_humidity"] = round(airHumidity * 10) / 10.0;    // 1 decimal
  sensors["soil_moisture"] = round(soilMoisture * 10) / 10.0;  // 1 decimal
  sensors["is_dark"] = isDark;

  char buffer[256];
  serializeJson(doc, buffer);

  if (mqttClient.publish(TOPIC_SENSORS, buffer)) {
    Serial.printf("Sensor:  T=%.1f°C, H=%.1f%%, Soil=%.1f%%, Dark=%s\n",
                  temperature, airHumidity, soilMoisture, isDark ?"Yes":"No");
  } else {
    Serial.println("Failed to publish sensor data");
  }
}

void sendDeviceStatus() {
  StaticJsonDocument<256> doc;

  doc["device_id"] = MQTT_CLIENT_ID;
  doc["timestamp"] = millis();
  doc["pump_status"] = pumpStatus;
  doc["led_status"] = ledStatus;
  doc["is_connected"] = true;

  char buffer[256];
  serializeJson(doc, buffer);

  if (mqttClient.publish(TOPIC_STATUS, buffer)) {
    Serial.printf("📡 Status:  Pump=%s, LED=%s\n",
                  pumpStatus ? "ON" : "OFF",
                  ledStatus ? "ON" : "OFF");
  } else {
    Serial.println("Failed to publish status");
  }
}

// ==========================================
// UTILITY FUNCTIONS
// ==========================================
void checkAutoPumpOff() {
  if (autoPumpOff && pumpStatus) {
    unsigned long elapsed = millis() - pumpStartTime;
    if (elapsed >= pumpDuration) {
      Serial.println("⏳ Auto pump off triggered");
      
      // CHỈ CẦN 1 DÒNG sẽ tự tắt relay, gán biến false và gửi status.
      controlPump(false); 
    }
  }
}

// ==========================================
// AUTO PUMP THRESHOLD (THÊM MỚI)
// ==========================================
float autoMoistureThreshold = 30.0; // Mặc định dưới 30% thì bơm

// Hàm để MCP lấy ngưỡng hiện tại
float getMoistureThreshold() {
  return autoMoistureThreshold;
}

// Hàm để MCP cài đặt ngưỡng mới
void setMoistureThreshold(float threshold) {
  autoMoistureThreshold = threshold;
  Serial.printf("⚙️ [CONFIG] Đã thay đổi ngưỡng tự động tưới thành: %.1f%%\n", autoMoistureThreshold);
}

// Hàm kiểm tra và tự động bật bơm
void checkAutoPumpOn() {
  // Chỉ kiểm tra khi bơm đang tắt để tránh bật liên tục
  if (!pumpStatus) {
    float currentMoisture = readSoilMoisture();
    
    // Đảm bảo cảm biến không bị lỗi và độ ẩm thấp hơn ngưỡng
    if (currentMoisture != -999 && currentMoisture < autoMoistureThreshold) {
      Serial.printf("🌱 CẢNH BÁO: Đất quá khô (%.1f%% < %.1f%%). Tự động bật máy bơm!\n", currentMoisture, autoMoistureThreshold);
      
      // Tự bật bơm trong 30 giây (bạn có thể đổi số 30 thành số khác)
      controlPump(true, 30); 
    }
  }
}