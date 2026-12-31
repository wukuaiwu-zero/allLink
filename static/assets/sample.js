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
      ],
      "product": {
        "key": "ceiling",
        "brand": "Yeelight",
        "model": "Arwen 450C",
        "category": "吸顶灯",
        "mm": [
          495,
          495,
          92
        ],
        "spec": "2700–6500 K · 适用 10–20 m²",
        "source": "https://en.yeelight.com/wp-content/uploads/sites/4/2022/06/Yeelight-product-brochure-2022-5-31.pdf#page=11"
      },
      "pose": [
        2.22,
        2.32,
        2.64,
        0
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
      ],
      "product": {
        "key": "curtain",
        "brand": "SwitchBot",
        "model": "Curtain 3 · Rod",
        "category": "窗帘电机",
        "mm": [
          78,
          71,
          205
        ],
        "spec": "罗马杆版 · 静音模式低于 25 dB",
        "source": "https://us.switch-bot.com/products/switchbot-curtain-3/"
      },
      "pose": [
        2.23,
        0.19,
        2.1,
        0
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
      ],
      "product": {
        "key": "cassette",
        "brand": "Daikin",
        "model": "FFA35A",
        "category": "嵌入式空调",
        "mm": [
          620,
          620,
          306
        ],
        "spec": "含装饰面板 · 机体宽深各 575 mm",
        "source": "https://my.daikin.eu/content/dam/Affiliates/DAUK/dauk/document-library/data-sheet/ac/split_skyair_r410a/small_sky-air/FFA-ARXS-L_Datasheet_1021.pdf#page=2"
      },
      "pose": [
        2.5,
        4.87,
        2.43,
        0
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
      ],
      "product": {
        "key": "tv",
        "brand": "Xiaomi",
        "model": "TV A Pro 55 2025",
        "category": "电视",
        "mm": [
          1226.4,
          81.7,
          715
        ],
        "spec": "不含底座 · 3840 × 2160 · HDMI × 3",
        "source": "https://www.mi.com/global/product/xiaomi-tv-a-pro-55-2025/specs/"
      },
      "pose": [
        4.26,
        1.12,
        0.46,
        -1.571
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
      "capabilities": [],
      "product": {
        "key": "radar",
        "brand": "Aqara",
        "model": "Presence Sensor FP2",
        "category": "人体存在传感器",
        "mm": [
          64,
          29.5,
          64
        ],
        "spec": "60–64 GHz 毫米波 · 2.4 GHz Wi-Fi",
        "source": "https://eu.aqara.com/products/aqara-presence-sensor-fp2"
      },
      "pose": [
        0.14,
        3.28,
        1.45,
        1.57
      ]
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
      "capabilities": [],
      "product": {
        "key": "meter",
        "brand": "Xiaomi",
        "model": "LYWSD03MMC",
        "category": "蓝牙温湿度计 2",
        "mm": [
          43,
          12.5,
          43
        ],
        "spec": "LCD · 蓝牙低功耗 · CR2032",
        "source": "https://ams-go.buy.mi.com/it/servicecenter/file/Mi_Temperature_and_Humidity_Monitor_2_it?binaryId=28078&namespaceId=2&publicationId=28083#page=9"
      },
      "pose": [
        3.8,
        0.13,
        1.3,
        0
      ]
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
      ],
      "product": {
        "key": "bulb",
        "brand": "Philips Hue",
        "model": "White Ambiance A60 E27",
        "category": "智能灯泡",
        "mm": [
          60,
          60,
          110
        ],
        "spec": "2200–6500 K · 最高 1055 lm",
        "source": "https://www.philips-hue.com/en-gb/p/hue-white-ambiance-bombilla-inteligente-a60---e27---1100/8719514291119"
      },
      "pose": [
        7.65,
        0.32,
        0.48,
        0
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
      ],
      "product": {
        "key": "ac",
        "brand": "Xiaomi",
        "model": "Mijia Pro Eco Inverter 1.5 HP",
        "category": "壁挂空调",
        "mm": [
          840,
          200,
          311
        ],
        "spec": "变频室内机 · 黑色 LED 窗",
        "source": "https://www.mi.com/global/support/faq/details/KA-594565/"
      },
      "pose": [
        5.18,
        0.2,
        2.04,
        0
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
      ],
      "product": {
        "key": "lamp",
        "brand": "Xiaomi",
        "model": "Mi LED Desk Lamp 1S",
        "category": "台灯",
        "mm": [
          440,
          150,
          420
        ],
        "spec": "展开尺寸 · 底座直径 150 mm",
        "source": "https://www.mi.com/ph/support/faq/details/KA-07549/"
      },
      "pose": [
        7.65,
        4,
        0.77,
        -1.57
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
      ],
      "product": {
        "key": "fan",
        "brand": "Xiaomi",
        "model": "Mi Smart Standing Fan 2",
        "category": "落地扇",
        "mm": [
          343,
          330,
          1000
        ],
        "spec": "15 W · 风量 20 m³/min",
        "source": "https://www.mi.com/global/product/mi-smart-standing-fan-2/specs/"
      },
      "pose": [
        5.05,
        3.9,
        0,
        1.1
      ]
    },
    {
      "entity_id": "switch.humidifier",
      "name": "加湿器",
      "domain": "switch",
      "state": "off",
      "room": "卧室",
      "attributes": {},
      "capabilities": [
        "turn_on",
        "turn_off"
      ],
      "product": {
        "key": "humidifier",
        "brand": "Xiaomi",
        "model": "Smart Humidifier 2",
        "category": "加湿器",
        "mm": [
          190,
          190,
          335
        ],
        "spec": "4.5 L · 28 W",
        "source": "https://www.mi.com/global/product/xiaomi-smart-humidifier-2/specs/"
      },
      "pose": [
        4.98,
        0.88,
        0,
        0.3
      ]
    },
    {
      "entity_id": "camera.entry",
      "name": "玄关摄像机",
      "domain": "camera",
      "state": "idle",
      "room": "客厅",
      "attributes": {},
      "capabilities": [],
      "product": {
        "key": "camera",
        "brand": "Xiaomi",
        "model": "Smart Camera C400",
        "category": "云台摄像机",
        "mm": [
          78,
          78,
          119
        ],
        "spec": "2560 × 1440 · MJSXJ23CM",
        "source": "https://www.mi.com/ae-en/product/xiaomi-smart-camera-c400/specs/"
      },
      "pose": [
        0.18,
        5.23,
        1.56,
        2.45
      ]
    },
    {
      "entity_id": "vacuum.s20",
      "name": "扫拖机器人",
      "domain": "vacuum",
      "state": "docked",
      "room": "客厅",
      "attributes": {},
      "capabilities": [],
      "product": {
        "key": "vacuum",
        "brand": "Xiaomi",
        "model": "Robot Vacuum S20",
        "category": "扫拖机器人",
        "mm": [
          325,
          325,
          98
        ],
        "spec": "机身 · 45 W · 3.5 kg",
        "source": "https://www.mi.com/uk/product/xiaomi-robot-vacuum-s20/specs/"
      },
      "pose": [
        0.58,
        4.16,
        0,
        0.5
      ]
    },
    {
      "entity_id": "lock.entry",
      "name": "入户门锁",
      "domain": "lock",
      "state": "locked",
      "room": "客厅",
      "attributes": {},
      "capabilities": [],
      "product": {
        "key": "lock",
        "brand": "Aqara",
        "model": "Smart Lock U200",
        "category": "门锁",
        "mm": [
          62.3,
          60.6,
          152.5
        ],
        "spec": "室内锁体 · 可充电电池或 4 节 AA",
        "source": "https://www.aqara.com/en/product/smart-lock-u200/smart-lock-u200-specs/"
      },
      "pose": [
        1.38,
        5.87,
        1.02,
        3.14
      ]
    },
    {
      "entity_id": "binary_sensor.window",
      "name": "卧室窗磁",
      "domain": "binary_sensor",
      "state": "off",
      "room": "卧室",
      "attributes": {
        "device_class": "window"
      },
      "capabilities": [],
      "product": {
        "key": "contact",
        "brand": "Aqara",
        "model": "Door and Window Sensor P2",
        "category": "门窗传感器",
        "mm": [
          22,
          22,
          77
        ],
        "spec": "主件 · 磁体 36 × 11.5 × 7.3 mm · Thread",
        "source": "https://www.aqara.com/en/product/detail/specs?product_id=115"
      },
      "pose": [
        6.32,
        0.1,
        1.08,
        0
      ]
    },
    {
      "entity_id": "binary_sensor.leak",
      "name": "水浸报警",
      "domain": "binary_sensor",
      "state": "off",
      "room": "卫生间",
      "attributes": {
        "device_class": "moisture"
      },
      "capabilities": [],
      "product": {
        "key": "leak",
        "brand": "Aqara",
        "model": "Water Leak Sensor",
        "category": "水浸传感器",
        "mm": [
          50,
          50,
          15
        ],
        "spec": "Zigbee · CR2032",
        "source": "https://www.aqara.com/wp-content/uploads/2023/06/Water-Leak-Sensor_Manuals_EU.pdf#page=16"
      },
      "pose": null
    },
    {
      "entity_id": "media_player.mini",
      "name": "客厅音箱",
      "domain": "media_player",
      "state": "playing",
      "room": "客厅",
      "attributes": {},
      "capabilities": [],
      "product": {
        "key": "speaker",
        "brand": "Apple",
        "model": "HomePod mini",
        "category": "智能音箱",
        "mm": [
          97.9,
          97.9,
          84.3
        ],
        "spec": "球形网布音箱 · AirPlay",
        "source": "https://support.apple.com/en-ug/111914"
      },
      "pose": [
        2.09,
        2.53,
        0.37,
        0.2
      ]
    },
    {
      "entity_id": "switch.plug",
      "name": "书房插座",
      "domain": "switch",
      "state": "on",
      "room": "书房",
      "attributes": {},
      "capabilities": [
        "turn_on",
        "turn_off"
      ],
      "product": {
        "key": "plug",
        "brand": "TP-Link",
        "model": "Tapo P110 · US",
        "category": "计量插座",
        "mm": [
          38,
          40,
          66
        ],
        "spec": "美版 · Wi-Fi · 能耗监测",
        "source": "https://www.tp-link.com/us/home-networking/smart-plug/tapo-p110/"
      },
      "pose": [
        8.02,
        5.56,
        0.34,
        -1.57
      ]
    },
    {
      "entity_id": "switch.panel",
      "name": "墙面开关",
      "domain": "switch",
      "state": "off",
      "room": "客厅",
      "attributes": {},
      "capabilities": [
        "turn_on",
        "turn_off"
      ],
      "product": {
        "key": "panel",
        "brand": "SONOFF",
        "model": "NSPanel Pro Gen2 86",
        "category": "中控面板",
        "mm": [
          86,
          39.5,
          86
        ],
        "spec": "86 型 · 双路继电器",
        "source": "https://sonoff.tech/en-de/products/sonoff-nspanel-pro-gen2-dual-channel-relay-smart-home-control-panel-86-type"
      },
      "pose": [
        4.36,
        3.49,
        1.3,
        -1.57
      ]
    },
    {
      "entity_id": "fan.dyson",
      "name": "净化扇",
      "domain": "fan",
      "state": "on",
      "room": "客厅",
      "attributes": {},
      "capabilities": [
        "turn_on",
        "turn_off"
      ],
      "product": {
        "key": "tower",
        "brand": "Dyson",
        "model": "Purifier Cool TP07",
        "category": "无叶净化扇",
        "mm": [
          220,
          220,
          1050
        ],
        "spec": "底座直径 220 mm · 风环深 120 mm",
        "source": "https://www.dyson.com/content/dam/dyson/maintenance/user-guides/en_US/airtreatment/purifiers/TP07/Dyson%20Purifier%20Cool%20%28TP07%29%20Tech%20Spec.pdf#page=1"
      },
      "pose": [
        3.85,
        5.4,
        0,
        -2.4
      ]
    },
    {
      "entity_id": "sensor.fridge",
      "name": "冷藏室温度",
      "domain": "sensor",
      "state": "4",
      "room": "厨房",
      "attributes": {
        "device_class": "temperature",
        "unit_of_measurement": "°C"
      },
      "capabilities": [],
      "product": {
        "key": "fridge",
        "brand": "Samsung",
        "model": "Family Hub RF65A9771SG/SS",
        "category": "四门冰箱",
        "mm": [
          912,
          723,
          1825
        ],
        "spec": "549 L · SmartThings · 新加坡版",
        "source": "https://images.samsung.com/is/content/samsung/assets/sg/offer/bespokemylife/Samsung-Digital-Appliances_BespokeMyLife_2May-5July_16PP.pdf#page=9"
      },
      "pose": null
    },
    {
      "entity_id": "sensor.washer",
      "name": "洗衣剩余时间",
      "domain": "sensor",
      "state": "26",
      "room": "阳台",
      "attributes": {
        "device_class": "duration",
        "unit_of_measurement": " min"
      },
      "capabilities": [],
      "product": {
        "key": "washer",
        "brand": "Midea",
        "model": "MF200W100WB/T",
        "category": "滚筒洗衣机",
        "mm": [
          595,
          630,
          850
        ],
        "spec": "澳版 · 10 kg · 1950 W",
        "source": "https://www.midea.com/content/dam/midea-aem/au/au-new/pdp/laundry/washing-machines/front-load/mf200w100wb-t/Spec-Sheet-MF200W100WBT-10KG-FLW-Titanium-copy.pdf#page=2"
      },
      "pose": null
    },
    {
      "entity_id": "binary_sensor.router",
      "name": "路由器",
      "domain": "binary_sensor",
      "state": "on",
      "room": "书房",
      "attributes": {
        "device_class": "connectivity"
      },
      "capabilities": [],
      "product": {
        "key": "router",
        "brand": "Xiaomi",
        "model": "Router AX3000T",
        "category": "路由器",
        "mm": [
          225,
          172,
          208.8
        ],
        "spec": "Wi-Fi 6 · 4 个千兆网口",
        "source": "https://www.mi.com/global/product/xiaomi-router-ax3000t/specs/"
      },
      "pose": [
        5.43,
        5.68,
        1.51,
        3.14
      ]
    },
    {
      "entity_id": "fan.purifier",
      "name": "空气净化器",
      "domain": "fan",
      "state": "on",
      "room": "卧室",
      "attributes": {},
      "capabilities": [
        "turn_on",
        "turn_off"
      ],
      "product": {
        "key": "purifier",
        "brand": "Xiaomi",
        "model": "Smart Air Purifier 4 Compact",
        "category": "空气净化器",
        "mm": [
          220,
          220,
          355
        ],
        "spec": "颗粒物 CADR 230 m³/h",
        "source": "https://www.mi.com/global/product/xiaomi-smart-air-purifier-4-compact/specs/"
      },
      "pose": [
        5.19,
        2.89,
        0,
        2.82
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
