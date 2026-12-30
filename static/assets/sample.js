const sampleHome = {
  "devices": [
    {
      "entity_id": "light.living_room_main",
      "name": "客厅主灯",
      "domain": "light",
      "state": "on",
      "room": "客厅",
      "attributes": {
        "brightness": 80,
        "supported_color_modes": [
          "color_temp"
        ],
        "min_color_temp_kelvin": 2700,
        "max_color_temp_kelvin": 6500,
        "color_temp_kelvin": 4000
      },
      "capabilities": [
        "turn_on",
        "turn_off",
        "set_brightness",
        "set_color_temp"
      ]
    },
    {
      "entity_id": "cover.curtain",
      "name": "落地窗帘",
      "domain": "cover",
      "state": "open",
      "room": "客厅",
      "attributes": {
        "current_position": 100,
        "device_class": "curtain",
        "supported_features": 15
      },
      "capabilities": [
        "open_cover",
        "close_cover",
        "set_position",
        "stop_cover"
      ]
    },
    {
      "entity_id": "climate.living",
      "name": "中央空调",
      "domain": "climate",
      "state": "cool",
      "room": "客厅",
      "attributes": {
        "temperature": 26,
        "current_temperature": 24,
        "hvac_mode": "cool",
        "hvac_modes": [
          "cool",
          "heat",
          "auto",
          "dry",
          "fan_only",
          "off"
        ],
        "min_temp": 16,
        "max_temp": 30,
        "target_temp_step": 0.5,
        "unit_of_measurement": "°C"
      },
      "capabilities": [
        "turn_on",
        "turn_off",
        "set_hvac_mode",
        "set_temperature"
      ]
    },
    {
      "entity_id": "switch.tv",
      "name": "电视",
      "domain": "switch",
      "state": "off",
      "room": "客厅",
      "attributes": {},
      "capabilities": [
        "turn_on",
        "turn_off"
      ]
    },
    {
      "entity_id": "binary_sensor.presence",
      "name": "人体存在传感器",
      "domain": "binary_sensor",
      "state": "on",
      "room": "客厅",
      "attributes": {
        "device_class": "occupancy"
      },
      "capabilities": []
    },
    {
      "entity_id": "sensor.humidity",
      "name": "湿度传感器",
      "domain": "sensor",
      "state": "48",
      "room": "客厅",
      "attributes": {
        "unit_of_measurement": "%",
        "device_class": "humidity"
      },
      "capabilities": []
    },
    {
      "entity_id": "light.bedside",
      "name": "床头灯",
      "domain": "light",
      "state": "off",
      "room": "卧室",
      "attributes": {
        "brightness": 30
      },
      "capabilities": [
        "turn_on",
        "turn_off",
        "set_brightness"
      ]
    },
    {
      "entity_id": "climate.bedroom_ac",
      "name": "卧室空调",
      "domain": "climate",
      "state": "off",
      "room": "卧室",
      "attributes": {
        "temperature": 25,
        "hvac_mode": "cool",
        "hvac_modes": [
          "cool",
          "dry",
          "fan_only",
          "off"
        ],
        "unit_of_measurement": "°C"
      },
      "capabilities": [
        "turn_on",
        "turn_off",
        "set_hvac_mode",
        "set_temperature"
      ]
    },
    {
      "entity_id": "light.desk_lamp",
      "name": "书桌台灯",
      "domain": "light",
      "state": "on",
      "room": "书房",
      "attributes": {
        "brightness": 65
      },
      "capabilities": [
        "turn_on",
        "turn_off",
        "set_brightness"
      ]
    },
    {
      "entity_id": "fan.study",
      "name": "循环扇",
      "domain": "fan",
      "state": "off",
      "room": "书房",
      "attributes": {},
      "capabilities": [
        "turn_on",
        "turn_off"
      ]
    }
  ],
  "scenes": [
    {
      "id": "home",
      "name": "回家",
      "icon": "house",
      "actions": [
        {
          "entity_id": "light.living_room_main",
          "action": "set_brightness",
          "value": 85
        },
        {
          "entity_id": "cover.curtain",
          "action": "set_position",
          "value": 100
        },
        {
          "entity_id": "switch.tv",
          "action": "turn_off",
          "value": null
        }
      ],
      "time": ""
    },
    {
      "id": "movie",
      "name": "观影",
      "icon": "clapperboard",
      "actions": [
        {
          "entity_id": "light.living_room_main",
          "action": "set_brightness",
          "value": 15
        },
        {
          "entity_id": "cover.curtain",
          "action": "set_position",
          "value": 0
        },
        {
          "entity_id": "switch.tv",
          "action": "turn_on",
          "value": null
        }
      ],
      "time": ""
    },
    {
      "id": "night",
      "name": "晚安",
      "icon": "moon",
      "actions": [
        {
          "entity_id": "light.living_room_main",
          "action": "set_brightness",
          "value": 0
        },
        {
          "entity_id": "cover.curtain",
          "action": "set_position",
          "value": 0
        },
        {
          "entity_id": "switch.tv",
          "action": "turn_off",
          "value": null
        },
        {
          "entity_id": "light.desk_lamp",
          "action": "turn_off",
          "value": null
        },
        {
          "entity_id": "climate.living",
          "action": "turn_off",
          "value": null
        },
        {
          "entity_id": "fan.study",
          "action": "turn_off",
          "value": null
        }
      ],
      "time": ""
    },
    {
      "id": "away",
      "name": "离家",
      "icon": "door-open",
      "actions": [
        {
          "entity_id": "light.living_room_main",
          "action": "set_brightness",
          "value": 0
        },
        {
          "entity_id": "cover.curtain",
          "action": "set_position",
          "value": 0
        },
        {
          "entity_id": "switch.tv",
          "action": "turn_off",
          "value": null
        },
        {
          "entity_id": "light.desk_lamp",
          "action": "turn_off",
          "value": null
        },
        {
          "entity_id": "climate.living",
          "action": "turn_off",
          "value": null
        },
        {
          "entity_id": "fan.study",
          "action": "turn_off",
          "value": null
        },
        {
          "entity_id": "light.bedside",
          "action": "turn_off",
          "value": null
        },
        {
          "entity_id": "climate.bedroom_ac",
          "action": "turn_off",
          "value": null
        }
      ],
      "time": ""
    }
  ],
  "events": [],
  "mode": "mock",
  "llm": false
};
