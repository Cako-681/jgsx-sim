/* 自动生成：python sim/tools/encode.py --examples （请勿手改，改 scenes/*.json 后重新生成） */
window.JGSX_EXAMPLES = [
 {
  "id": "drill",
  "title": "台钻钻通孔：切削速度与进给",
  "desc": "平口钳装夹板料，在台钻上用麻花钻钻通孔；调转速、钻头直径看切削速度是否超限",
  "scene": {
   "version": 1,
   "subject": "jgsx",
   "title": "台钻钻通孔：切削速度与进给",
   "desc": "平口钳装夹板料，在台钻上用麻花钻钻通孔；调转速、钻头直径看切削速度是否超限",
   "speed": 2,
   "camera": {
    "pos": [
     330,
     330,
     480
    ],
    "target": [
     0,
     95,
     0
    ]
   },
   "params": [
    {
     "key": "d",
     "label": "钻头直径",
     "unit": "mm",
     "min": 3,
     "max": 20,
     "step": 0.5,
     "value": 10
    },
    {
     "key": "n",
     "label": "主轴转速",
     "unit": "r/min",
     "min": 200,
     "max": 3000,
     "step": 10,
     "value": 800
    },
    {
     "key": "f",
     "label": "进给量",
     "unit": "mm/r",
     "min": 0.05,
     "max": 0.5,
     "step": 0.01,
     "value": 0.15
    },
    {
     "key": "t",
     "label": "板厚",
     "unit": "mm",
     "min": 4,
     "max": 30,
     "step": 1,
     "value": 12
    },
    {
     "key": "vmax",
     "label": "工件材料（高速钢钻头推荐切削速度上限）",
     "type": "select",
     "value": 30,
     "options": [
      {
       "label": "低碳钢 Q235（≤30 m/min）",
       "value": 30
      },
      {
       "label": "45 钢（≤20 m/min）",
       "value": 20
      },
      {
       "label": "灰铸铁 HT200（≤25 m/min）",
       "value": 25
      },
      {
       "label": "铝合金（≤60 m/min）",
       "value": 60
      }
     ]
    },
    {
     "key": "coolant",
     "label": "加注切削液",
     "type": "bool",
     "value": 1
    }
   ],
   "derived": [
    {
     "key": "v",
     "label": "切削速度 v = πdn/1000",
     "unit": "m/min",
     "expr": "PI*d*n/1000",
     "digits": 1
    },
    {
     "key": "vf",
     "label": "进给速度 vf = f·n",
     "unit": "mm/min",
     "expr": "f*n",
     "digits": 0
    },
    {
     "key": "n_rec",
     "label": "推荐最高转速",
     "unit": "r/min",
     "expr": "vmax*1000/(PI*d)",
     "digits": 0
    },
    {
     "key": "depth",
     "label": "钻削行程（板厚+钻尖）",
     "unit": "mm",
     "expr": "t + 0.3*d + 2",
     "digits": 1
    },
    {
     "key": "tm",
     "label": "钻削时间",
     "unit": "s",
     "expr": "depth / vf * 60",
     "digits": 1
    },
    {
     "key": "top",
     "expr": "100",
     "show": false
    }
   ],
   "objects": [
    {
     "id": "press",
     "type": "drill_press",
     "pos": [
      0,
      0,
      0
     ],
     "head_h": 300,
     "label": "台钻"
    },
    {
     "id": "vise",
     "type": "machine_vise",
     "pos": [
      0,
      95,
      0
     ],
     "open": 60,
     "seat": "{5 - t}",
     "label": "平口钳"
    },
    {
     "id": "plate",
     "type": "plate",
     "size": [
      110,
      "{t}",
      60
     ],
     "material": "mild_steel",
     "pos": [
      0,
      "{top - t/2}",
      0
     ],
     "label": "工件（板料）",
     "label_pos": [
      80,
      40,
      0
     ]
    },
    {
     "id": "drill",
     "type": "twist_drill",
     "dia": "{d}",
     "pos": [
      0,
      160,
      0
     ],
     "label": "麻花钻 Φ{d}",
     "label_pos": [
      -70,
      110,
      0
     ]
    }
   ],
   "actions": [
    {
     "type": "spin",
     "target": "drill",
     "rpm": "{n}"
    },
    {
     "type": "feed",
     "target": "drill",
     "to": [
      0,
      "{top + 6}",
      0
     ],
     "duration": 1.2,
     "label": "钻头快速接近工件"
    },
    {
     "type": "feed",
     "target": "drill",
     "to": [
      0,
      "{top - depth}",
      0
     ],
     "speed": "{vf}",
     "label": "钻削进给（f={f} mm/r）",
     "cut": {
      "type": "drill",
      "on": "plate"
     }
    },
    {
     "type": "feed",
     "target": "drill",
     "to": [
      0,
      160,
      0
     ],
     "duration": 1.5,
     "label": "退刀"
    }
   ],
   "checks": [
    {
     "when": "v > vmax",
     "level": "error",
     "msg": "切削速度 {v|1} m/min 超过该材料推荐上限 {vmax} m/min，钻头会过热烧损。Φ{d} 钻头建议转速 ≤ {n_rec|0} r/min"
    },
    {
     "when": "v < 0.35*vmax",
     "level": "info",
     "msg": "切削速度只有 {v|1} m/min，效率偏低，可适当提高转速"
    },
    {
     "when": "f > 0.3 || (d < 6 && f > 0.15)",
     "level": "warn",
     "msg": "进给量 {f} mm/r 对 Φ{d} 钻头偏大，容易折断钻头；台钻钻孔一般取 0.1~0.3 mm/r，小钻头取小值"
    },
    {
     "when": "d > 13",
     "level": "warn",
     "msg": "台钻一般用于钻 Φ13 mm 以下的孔，Φ{d} 的孔宜在立式钻床上钻，或先钻小孔再扩孔"
    },
    {
     "when": "!coolant && vmax != 25",
     "level": "warn",
     "msg": "钻钢件、铝件应加注切削液（冷却润滑），否则钻头易磨损、孔壁粗糙"
    },
    {
     "when": "plate_cut > t - 2 && plate_cut < t + 0.3*d && !done",
     "level": "info",
     "msg": "即将钻通：应减小进给力，防止钻头被工件“咬住”或折断"
    },
    {
     "when": "1",
     "level": "info",
     "msg": "安全：钻孔时严禁戴手套，工件必须夹紧，不能用手直接扶持小工件"
    }
   ]
  }
 },
 {
  "id": "file",
  "title": "锉削平面：台虎钳装夹方料",
  "desc": "推锉加压、回程不加压，观察锉削速度、行程和工件伸出高度对锉削的影响",
  "scene": {
   "version": 1,
   "subject": "jgsx",
   "title": "锉削平面：台虎钳装夹方料",
   "desc": "推锉加压、回程不加压，观察锉削速度、行程和工件伸出高度对锉削的影响",
   "speed": 5,
   "camera": {
    "pos": [
     260,
     360,
     330
    ],
    "target": [
     0,
     -10,
     0
    ]
   },
   "params": [
    {
     "key": "rate",
     "label": "锉削频率",
     "unit": "次/分",
     "min": 15,
     "max": 100,
     "step": 1,
     "value": 40
    },
    {
     "key": "stroke",
     "label": "锉削行程",
     "unit": "mm",
     "min": 40,
     "max": 240,
     "step": 5,
     "value": 180
    },
    {
     "key": "a",
     "label": "每次锉削量（为便于观察已放大）",
     "unit": "mm",
     "min": 0.005,
     "max": 0.1,
     "step": 0.005,
     "value": 0.03
    },
    {
     "key": "count",
     "label": "锉削次数",
     "unit": "次",
     "min": 10,
     "max": 150,
     "step": 1,
     "value": 60
    },
    {
     "key": "above",
     "label": "工件高出钳口",
     "unit": "mm",
     "min": 2,
     "max": 30,
     "step": 1,
     "value": 10
    },
    {
     "key": "grade",
     "label": "锉刀",
     "type": "select",
     "value": 1,
     "options": [
      {
       "label": "粗齿平锉（粗锉，余量大）",
       "value": 1
      },
      {
       "label": "中齿平锉",
       "value": 2
      },
      {
       "label": "细齿平锉（精锉）",
       "value": 3
      }
     ]
    }
   ],
   "derived": [
    {
     "key": "removed",
     "label": "预计锉去厚度",
     "unit": "mm",
     "expr": "a*count",
     "digits": 2
    },
    {
     "key": "tm",
     "label": "锉削时间",
     "unit": "s",
     "expr": "count*60/rate",
     "digits": 0
    },
    {
     "key": "use",
     "label": "锉刀全长利用率",
     "unit": "%",
     "expr": "stroke/250*100",
     "digits": 0
    },
    {
     "key": "H",
     "expr": "40",
     "show": false
    }
   ],
   "objects": [
    {
     "id": "bench",
     "type": "workbench",
     "pos": [
      0,
      -147,
      40
     ],
     "length": 900,
     "width": 520,
     "height": 780
    },
    {
     "id": "vise",
     "type": "bench_vise",
     "pos": [
      0,
      0,
      0
     ],
     "open": 30,
     "label": "台虎钳",
     "label_pos": [
      0,
      -40,
      -140
     ]
    },
    {
     "id": "work",
     "type": "square_bar",
     "size": [
      80,
      "{H}",
      30
     ],
     "material": "mild_steel",
     "pos": [
      0,
      "{above - H/2}",
      0
     ],
     "label": "工件（方料 30×40）",
     "label_pos": [
      0,
      40,
      60
     ]
    },
    {
     "id": "file",
     "type": "file_tool",
     "length": 250,
     "pos": [
      0,
      "{above}",
      0
     ],
     "label": "平锉",
     "label_pos": [
      130,
      30,
      0
     ]
    }
   ],
   "actions": [
    {
     "type": "reciprocate",
     "target": "file",
     "axis": "x",
     "stroke": "{stroke}",
     "rate": "{rate}",
     "count": "{count}",
     "feed": [
      0,
      "{-a}",
      0
     ],
     "label": "推锉（加压）—回程（不加压）",
     "cut": {
      "type": "file",
      "on": "work"
     }
    }
   ],
   "checks": [
    {
     "when": "rate > 60",
     "level": "warn",
     "msg": "锉削速度过快（{rate} 次/分），一般控制在 30~60 次/分；推锉时加压、回程时不加压"
    },
    {
     "when": "rate < 25",
     "level": "info",
     "msg": "锉削速度偏慢（{rate} 次/分），效率低"
    },
    {
     "when": "above > 15",
     "level": "warn",
     "msg": "工件高出钳口 {above} mm，锉削时工件易振动、产生噪声，一般高出钳口 10 mm 左右为宜"
    },
    {
     "when": "above < 5",
     "level": "warn",
     "msg": "工件高出钳口只有 {above} mm，锉刀容易锉到钳口"
    },
    {
     "when": "use < 60",
     "level": "info",
     "msg": "锉削行程只用了锉刀长度的 {use|0}%，应尽量利用锉刀全长锉削，锉齿磨损均匀、效率高"
    },
    {
     "when": "grade == 3 && a > 0.05",
     "level": "warn",
     "msg": "细齿锉每次锉削量不宜大，否则锉齿易被切屑堵塞，应先用粗齿锉去除大余量"
    },
    {
     "when": "grade == 1 && a < 0.015",
     "level": "info",
     "msg": "余量很小时宜换用细齿锉精锉，表面更光整"
    },
    {
     "when": "done",
     "level": "info",
     "msg": "锉削完成：用刀口直尺以透光法检查平面度，锉刀不能用嘴吹切屑，也不能用手摸锉削面"
    }
   ]
  }
 },
 {
  "id": "saw",
  "title": "手锯锯条料：锯条选择与锯削要点",
  "desc": "台虎钳夹持扁钢条料，在钳口右侧锯断；调锯条齿数、条料厚度、锯缝位置看提示",
  "scene": {
   "version": 1,
   "subject": "jgsx",
   "title": "手锯锯条料：锯条选择与锯削要点",
   "desc": "台虎钳夹持扁钢条料，在钳口右侧锯断；调锯条齿数、条料厚度、锯缝位置看提示",
   "speed": 20,
   "camera": {
    "pos": [
     560,
     330,
     -420
    ],
    "target": [
     70,
     -10,
     0
    ]
   },
   "params": [
    {
     "key": "tpi",
     "label": "锯条齿数",
     "type": "select",
     "value": 18,
     "options": [
      {
       "label": "粗齿 14 齿/25 mm（软材料、厚料）",
       "value": 14
      },
      {
       "label": "中齿 18 齿/25 mm",
       "value": 18
      },
      {
       "label": "细齿 24 齿/25 mm",
       "value": 24
      },
      {
       "label": "细齿 32 齿/25 mm（薄板、薄壁管）",
       "value": 32
      }
     ]
    },
    {
     "key": "W",
     "label": "条料厚度（锯削时锯齿接触长度）",
     "unit": "mm",
     "min": 2,
     "max": 20,
     "step": 1,
     "value": 10
    },
    {
     "key": "rate",
     "label": "锯削频率",
     "unit": "次/分",
     "min": 15,
     "max": 90,
     "step": 1,
     "value": 40
    },
    {
     "key": "stroke",
     "label": "锯削行程",
     "unit": "mm",
     "min": 80,
     "max": 280,
     "step": 5,
     "value": 220
    },
    {
     "key": "s",
     "label": "每次下锯量（为便于观察已放大）",
     "unit": "mm",
     "min": 0.05,
     "max": 0.5,
     "step": 0.01,
     "value": 0.15
    },
    {
     "key": "dist",
     "label": "锯缝离钳口距离",
     "unit": "mm",
     "min": 5,
     "max": 60,
     "step": 1,
     "value": 15
    }
   ],
   "derived": [
    {
     "key": "pitch",
     "label": "齿距 25.4/齿数",
     "unit": "mm",
     "expr": "25.4/tpi",
     "digits": 2
    },
    {
     "key": "teeth",
     "label": "同时工作齿数 ≈ 厚度/齿距",
     "unit": "个",
     "expr": "W/pitch",
     "digits": 1
    },
    {
     "key": "H",
     "label": "锯削高度（条料宽）",
     "unit": "mm",
     "expr": "30"
    },
    {
     "key": "strokes",
     "label": "锯断需往复次数",
     "unit": "次",
     "expr": "ceil((H+1)/s)",
     "digits": 0
    },
    {
     "key": "tm",
     "label": "锯削时间",
     "unit": "s",
     "expr": "strokes*60/rate",
     "digits": 0
    },
    {
     "key": "use",
     "label": "锯条长度利用率",
     "unit": "%",
     "expr": "stroke/300*100",
     "digits": 0
    },
    {
     "key": "kx",
     "expr": "62.5 + dist",
     "show": false
    }
   ],
   "objects": [
    {
     "id": "bench",
     "type": "workbench",
     "pos": [
      40,
      -147,
      40
     ],
     "length": 900,
     "width": 520,
     "height": 780
    },
    {
     "id": "vise",
     "type": "bench_vise",
     "pos": [
      0,
      0,
      0
     ],
     "open": "{W}",
     "label": "台虎钳",
     "label_pos": [
      0,
      -40,
      -140
     ]
    },
    {
     "id": "bar",
     "type": "flat_bar",
     "size": [
      260,
      "{H}",
      "{W}"
     ],
     "material": "mild_steel",
     "pos": [
      70,
      "{15 - H/2}",
      0
     ],
     "label": "条料（扁钢）",
     "label_pos": [
      170,
      30,
      0
     ]
    },
    {
     "id": "saw",
     "type": "hacksaw",
     "length": 300,
     "kerf": 1.0,
     "rot": [
      0,
      90,
      0
     ],
     "pos": [
      "{kx}",
      15,
      0
     ],
     "label": "手锯",
     "label_pos": [
      0,
      120,
      0
     ]
    },
    {
     "id": "mark",
     "type": "line",
     "points": [
      [
       "{kx}",
       15.3,
       -20
      ],
      [
       "{kx}",
       15.3,
       20
      ]
     ],
     "color": "#d63a32",
     "dashed": true
    }
   ],
   "actions": [
    {
     "type": "reciprocate",
     "target": "saw",
     "axis": "z",
     "stroke": "{stroke}",
     "rate": "{rate}",
     "count": "{strokes}",
     "feed": [
      0,
      "{-s}",
      0
     ],
     "label": "推锯切削（加压）—回程（不加压）",
     "cut": {
      "type": "saw",
      "on": "bar"
     }
    }
   ],
   "checks": [
    {
     "when": "teeth < 3",
     "level": "warn",
     "msg": "同时参与锯削的齿数只有 {teeth|1} 个（少于 3 个），锯齿容易崩落。锯薄料应换细齿锯条，或把工件斜着夹持增加接触长度"
    },
    {
     "when": "tpi >= 24 && W >= 15",
     "level": "info",
     "msg": "厚料用细齿锯条，容屑空间小，锯屑易堵塞齿间，可改用粗齿或中齿锯条"
    },
    {
     "when": "rate > 60",
     "level": "warn",
     "msg": "锯削速度过快（{rate} 次/分），锯条易发热磨损，一般以每分钟 40 次左右为宜，锯硬材料还要慢些"
    },
    {
     "when": "dist > 20",
     "level": "warn",
     "msg": "锯缝离钳口 {dist} mm，过远时工件颤动，一般不超过 20 mm"
    },
    {
     "when": "use < 66",
     "level": "info",
     "msg": "锯削行程只用了锯条长度的 {use|0}%，应不小于锯条长度的 2/3，使锯齿磨损均匀"
    },
    {
     "when": "s > 0.3",
     "level": "warn",
     "msg": "下锯压力过大，锯条易折断、锯缝歪斜"
    },
    {
     "when": "bar_cut > H - 3 && !done",
     "level": "info",
     "msg": "快锯断了：压力要减小、速度放慢，并用左手扶住将断开的部分，防止落下伤脚"
    },
    {
     "when": "1",
     "level": "info",
     "msg": "起锯：用左手拇指靠住锯条定位，起锯角约 15°，行程短、压力小"
    }
   ]
  }
 },
 {
  "id": "lathe_cnc",
  "title": "数控车床：车端面、外圆和台阶（教材 8.7 例程）",
  "desc": "金工实习教材图 8-54 例程，补全了选刀、主轴、进给和程序结束指令；可修改程序观察刀路与报警",
  "scene": {
   "version": 1,
   "subject": "jgsx",
   "title": "数控车床：车端面、外圆和台阶（教材 8.7 例程）",
   "desc": "金工实习教材图 8-54 例程，补全了选刀、主轴、进给和程序结束指令；可修改程序观察刀路与报警",
   "speed": 5,
   "camera": {
    "pos": [
     140,
     430,
     250
    ],
    "target": [
     -35,
     -10,
     -40
    ]
   },
   "params": [
    {
     "key": "prog",
     "label": "数控程序（X 为直径值）",
     "type": "gcode",
     "hint": "教材原程序只有 N01~N07（未写 M03/S/F/M30），这里按规范补全；可删掉 M03 或把 N03 改成 G00 X0 Z-5 试试报警",
     "value": "O0001 (教材图8-54 例程，补全 T/M/S/F)\nN01 G50 X100 Z10 ;坐标设定\nN02 T0101 M03 S600 ;补：选刀，主轴正转\nN03 G00 X0 Z2 ;刀尖从P0到P1，快速\nN04 G01 Z0 F0.2 ;直线插补，切入（补F）\nN05 X60 ;车端面\nN06 Z-50 ;车外圆\nN07 X80 ;车台阶\nN08 G00 X100 Z10 ;回到起始位置\nN09 M05 ;补：主轴停\nN10 M30 ;补：程序结束"
    },
    {
     "key": "D",
     "label": "毛坯直径",
     "unit": "mm",
     "min": 60,
     "max": 100,
     "step": 1,
     "value": 80
    },
    {
     "key": "out",
     "label": "毛坯伸出卡爪长度",
     "unit": "mm",
     "min": 30,
     "max": 150,
     "step": 1,
     "value": 70
    },
    {
     "key": "face",
     "label": "端面加工余量",
     "unit": "mm",
     "min": 0,
     "max": 3,
     "step": 0.1,
     "value": 0
    },
    {
     "key": "ap",
     "label": "允许最大背吃刀量（单刀切削层厚度）",
     "unit": "mm",
     "min": 0.5,
     "max": 12,
     "step": 0.5,
     "value": 3
    },
    {
     "key": "rapid",
     "label": "G00 快移速度（仿真显示）",
     "unit": "mm/min",
     "min": 500,
     "max": 6000,
     "step": 100,
     "value": 2000
    }
   ],
   "derived": [
    {
     "key": "L",
     "label": "毛坯总长",
     "unit": "mm",
     "expr": "out + face + 30",
     "digits": 1
    },
    {
     "key": "jawZ",
     "label": "卡爪前端位置 Z",
     "unit": "mm",
     "expr": "-out",
     "digits": 1
    },
    {
     "key": "vc",
     "label": "S600 时外圆切削速度",
     "unit": "m/min",
     "expr": "PI*D*600/1000",
     "digits": 0
    }
   ],
   "objects": [
    {
     "id": "chuck",
     "type": "lathe_chuck",
     "dia": 170,
     "grip": "{D}",
     "jaw": 26,
     "pos": [
      "{-out - 26}",
      0,
      0
     ],
     "bed_len": 600,
     "label": "三爪卡盘",
     "label_pos": [
      0,
      120,
      0
     ]
    },
    {
     "id": "stock",
     "type": "bar",
     "dia": "{D}",
     "length": "{L}",
     "material": "carbon_steel",
     "pos": [
      "{face - L/2}",
      0,
      0
     ],
     "label": "毛坯 Φ{D}",
     "label_pos": [
      0,
      65,
      0
     ]
    },
    {
     "id": "tool",
     "type": "turning_tool",
     "toward": [
      0,
      0,
      1
     ],
     "pos": [
      10,
      0,
      -50
     ],
     "label": "外圆车刀 T01",
     "label_pos": [
      20,
      60,
      -60
     ]
    },
    {
     "id": "o_mark",
     "type": "text",
     "text": "O 工件原点",
     "size": 7,
     "pos": [
      6,
      52,
      0
     ]
    },
    {
     "id": "z_axis",
     "type": "arrow",
     "from": [
      3,
      0,
      0
     ],
     "to": [
      70,
      0,
      0
     ],
     "color": "#2f8f5b",
     "radius": 0.9,
     "text": "+Z",
     "size": 7
    },
    {
     "id": "x_axis",
     "type": "arrow",
     "from": [
      3,
      0,
      0
     ],
     "to": [
      3,
      0,
      -75
     ],
     "color": "#c2410c",
     "radius": 0.9,
     "text": "+X",
     "size": 7
    }
   ],
   "actions": [
    {
     "type": "gcode_path",
     "tool": "tool",
     "stock": "stock",
     "chuck": "chuck",
     "program": "{prog}",
     "origin": [
      0,
      0,
      0
     ],
     "z_dir": "x",
     "x_dir": "-z",
     "start": [
      100,
      10
     ],
     "rapid": "{rapid}",
     "ap_max": "{ap}"
    }
   ],
   "checks": [
    {
     "when": "out > 3*D",
     "level": "warn",
     "msg": "毛坯伸出长度 {out} mm 超过直径的 3 倍，切削时工件易振动、让刀，应用尾座顶尖支承"
    },
    {
     "when": "out < 55",
     "level": "info",
     "msg": "伸出长度只有 {out} mm，车 Z-50 外圆时刀具会靠近卡爪（卡爪前端在 Z{jawZ}），注意防撞"
    },
    {
     "when": "1",
     "level": "info",
     "msg": "安全：装夹后立即取下卡盘扳手；首件应单段运行、降低快移倍率，确认刀路后再自动运行"
    }
   ]
  }
 },
 {
  "id": "chisel",
  "title": "錾削平面：錾子角度（积木拼装场景）",
  "desc": "元件库没有錾子和手锤，本场景用 extrude/cylinder/box/文字/箭头/折线积木拼成；调楔角、后角观察提示",
  "scene": {
   "version": 1,
   "subject": "jgsx",
   "title": "錾削平面：錾子角度（积木拼装场景）",
   "desc": "元件库没有錾子和手锤，本场景用 extrude/cylinder/box/文字/箭头/折线积木拼成；调楔角、后角观察提示",
   "speed": 2,
   "camera": {
    "pos": [
     -60,
     230,
     720
    ],
    "target": [
     -110,
     70,
     0
    ]
   },
   "params": [
    {
     "key": "mat",
     "label": "工件材料",
     "type": "select",
     "value": 1,
     "options": [
      {
       "label": "一般钢件（楔角 50°~60°）",
       "value": 1
      },
      {
       "label": "铸铁、硬钢（楔角 60°~70°）",
       "value": 2
      },
      {
       "label": "铜、铝（楔角 30°~50°）",
       "value": 3
      }
     ]
    },
    {
     "key": "beta",
     "label": "楔角 β",
     "unit": "°",
     "min": 25,
     "max": 75,
     "step": 1,
     "value": 60
    },
    {
     "key": "alpha",
     "label": "后角 α₀（錾子与已加工面夹角）",
     "unit": "°",
     "min": 1,
     "max": 15,
     "step": 0.5,
     "value": 6
    },
    {
     "key": "depth",
     "label": "每次錾削量",
     "unit": "mm",
     "min": 0.3,
     "max": 3,
     "step": 0.1,
     "value": 1
    },
    {
     "key": "rate",
     "label": "锤击频率",
     "unit": "次/分",
     "min": 20,
     "max": 80,
     "step": 1,
     "value": 40
    },
    {
     "key": "count",
     "label": "锤击次数",
     "unit": "次",
     "min": 5,
     "max": 40,
     "step": 1,
     "value": 16
    }
   ],
   "derived": [
    {
     "key": "gamma",
     "label": "前角 γ₀ = 90° − β − α₀",
     "unit": "°",
     "expr": "90 - beta - alpha",
     "digits": 1
    },
    {
     "key": "phi",
     "label": "錾子轴线与工件表面夹角",
     "unit": "°",
     "expr": "alpha + beta/2",
     "digits": 1
    },
    {
     "key": "tm",
     "label": "錾削时间",
     "unit": "s",
     "expr": "count*60/rate",
     "digits": 0
    },
    {
     "key": "wl",
     "expr": "8/tand(beta/2)",
     "show": false
    },
    {
     "key": "y0",
     "expr": "8 - depth",
     "show": false
    }
   ],
   "objects": [
    {
     "id": "vise",
     "type": "bench_vise",
     "pos": [
      0,
      0,
      0
     ],
     "open": 20,
     "label": "台虎钳",
     "label_pos": [
      90,
      -40,
      0
     ]
    },
    {
     "id": "work",
     "type": "block",
     "size": [
      100,
      40,
      20
     ],
     "material": "mild_steel",
     "pos": [
      0,
      -12,
      0
     ]
    },
    {
     "id": "cutline",
     "type": "line",
     "points": [
      [
       -50,
       "{y0}",
       10.3
      ],
      [
       50,
       "{y0}",
       10.3
      ]
     ],
     "color": "#d63a32",
     "dashed": true
    },
    {
     "id": "chisel",
     "type": "extrude",
     "name": "扁錾",
     "material": "tool_steel",
     "depth": 18,
     "points": [
      [
       0,
       0
      ],
      [
       "{wl}",
       8
      ],
      [
       175,
       8
      ],
      [
       182,
       6
      ],
      [
       182,
       -6
      ],
      [
       175,
       -8
      ],
      [
       "{wl}",
       -8
      ]
     ],
     "pos": [
      -35,
      "{y0}",
      0
     ],
     "rot": [
      0,
      0,
      "{180 - phi}"
     ]
    },
    {
     "id": "chisel_head",
     "type": "cylinder",
     "attach": "chisel",
     "axis": "x",
     "r": 8.5,
     "r2": 7,
     "h": 10,
     "material": "steel",
     "pos": [
      187,
      0,
      0
     ]
    },
    {
     "id": "grip",
     "type": "box",
     "attach": "chisel",
     "size": [
      70,
      18,
      20
     ],
     "color": "#c4573a",
     "opacity": 0.9,
     "pos": [
      120,
      0,
      0
     ],
     "label": "扁錾（握持处）",
     "label_pos": [
      0,
      40,
      0
     ]
    },
    {
     "id": "hammer",
     "type": "cylinder",
     "attach": "chisel",
     "axis": "x",
     "r": 14,
     "h": 50,
     "material": "steel",
     "pos": [
      247,
      0,
      0
     ]
    },
    {
     "id": "handle",
     "type": "box",
     "attach": "hammer",
     "size": [
      14,
      170,
      22
     ],
     "material": "wood",
     "pos": [
      0,
      -95,
      0
     ],
     "label": "手锤",
     "label_pos": [
      0,
      -190,
      0
     ]
    },
    {
     "id": "ref",
     "type": "line",
     "points": [
      [
       -35,
       "{y0}",
       12
      ],
      [
       -110,
       "{y0}",
       12
      ]
     ],
     "color": "#6b7684",
     "dashed": true
    },
    {
     "id": "arc_a",
     "type": "line",
     "color": "#c2410c",
     "points": [
      [
       "{-35 + 60*cosd(180)}",
       "{y0 + 60*sind(180)}",
       12
      ],
      [
       "{-35 + 60*cosd(180 - alpha/4)}",
       "{y0 + 60*sind(180 - alpha/4)}",
       12
      ],
      [
       "{-35 + 60*cosd(180 - alpha/2)}",
       "{y0 + 60*sind(180 - alpha/2)}",
       12
      ],
      [
       "{-35 + 60*cosd(180 - 3*alpha/4)}",
       "{y0 + 60*sind(180 - 3*alpha/4)}",
       12
      ],
      [
       "{-35 + 60*cosd(180 - alpha)}",
       "{y0 + 60*sind(180 - alpha)}",
       12
      ]
     ]
    },
    {
     "id": "t_alpha",
     "type": "text",
     "text": "后角 α₀ = {alpha}°",
     "size": 7,
     "color": "#c2410c",
     "pos": [
      -130,
      "{y0 + 8}",
      12
     ]
    },
    {
     "id": "t_beta",
     "type": "text",
     "text": "楔角 β = {beta}°\n前角 γ₀ = {gamma|1}°",
     "size": 7,
     "color": "#1c6dd0",
     "pos": [
      -95,
      95,
      12
     ]
    },
    {
     "id": "feed_arrow",
     "type": "arrow",
     "from": [
      -20,
      40,
      30
     ],
     "to": [
      45,
      40,
      30
     ],
     "color": "#2f8f5b",
     "radius": 1.2,
     "text": "錾削方向",
     "size": 7
    }
   ],
   "actions": [
    {
     "type": "feed",
     "target": "chisel",
     "to": [
      35,
      "{y0}",
      0
     ],
     "duration": "{count*60/rate}",
     "label": "錾子沿錾削线前进"
    },
    {
     "type": "reciprocate",
     "with": "prev",
     "target": "hammer",
     "axis": "x",
     "stroke": 60,
     "rate": "{rate}",
     "count": "{count}",
     "label": "手锤锤击錾子头部"
    }
   ],
   "checks": [
    {
     "when": "alpha > 8",
     "level": "warn",
     "msg": "后角 {alpha}° 过大，錾子容易扎入工件，錾削层越来越深"
    },
    {
     "when": "alpha < 5",
     "level": "warn",
     "msg": "后角 {alpha}° 过小，錾子容易从工件表面滑出，錾不进去"
    },
    {
     "when": "mat == 1 && (beta < 50 || beta > 60)",
     "level": "warn",
     "msg": "錾削一般钢件楔角宜取 50°~60°，当前 {beta}°"
    },
    {
     "when": "mat == 2 && (beta < 60 || beta > 70)",
     "level": "warn",
     "msg": "錾削铸铁、硬钢楔角宜取 60°~70°，当前 {beta}°（太小易崩刃）"
    },
    {
     "when": "mat == 3 && (beta < 30 || beta > 50)",
     "level": "warn",
     "msg": "錾削铜、铝等软材料楔角宜取 30°~50°，当前 {beta}°"
    },
    {
     "when": "depth > 2",
     "level": "warn",
     "msg": "每次錾削量 {depth} mm 偏大，一般取 0.5~2 mm"
    },
    {
     "when": "rate > 60",
     "level": "info",
     "msg": "锤击过快不易控制錾子角度，挥锤要稳、准、有节奏"
    },
    {
     "when": "progress > 0.75",
     "level": "info",
     "msg": "錾到距尽头约 10 mm 时应调头錾去余下部分，防止工件边缘崩裂"
    },
    {
     "when": "1",
     "level": "info",
     "msg": "安全：眼睛注视錾刃而不是錾子头部；錾子头部有毛刺要及时磨掉，对面不能站人"
    }
   ]
  }
 },
 {
  "id": "lathe_manual",
  "title": "普通车床车外圆：切削用量三要素",
  "desc": "三爪卡盘装夹圆棒料，外圆车刀手动对刀后纵向走刀车外圆；调背吃刀量、进给量和转速，看切削速度、切削力和报警",
  "scene": {
   "version": 1,
   "subject": "jgsx",
   "title": "普通车床车外圆：切削用量三要素",
   "desc": "三爪卡盘装夹圆棒料，外圆车刀手动对刀后纵向走刀车外圆；调背吃刀量、进给量和转速，看切削速度、切削力和报警",
   "speed": 5,
   "camera": {
    "pos": [
     140,
     430,
     250
    ],
    "target": [
     -35,
     -10,
     -40
    ]
   },
   "params": [
    {
     "key": "D",
     "label": "毛坯直径",
     "unit": "mm",
     "min": 30,
     "max": 80,
     "step": 1,
     "value": 50
    },
    {
     "key": "ap",
     "label": "背吃刀量 ap",
     "unit": "mm",
     "min": 0.1,
     "max": 6,
     "step": 0.1,
     "value": 1.5
    },
    {
     "key": "f",
     "label": "进给量 f",
     "unit": "mm/r",
     "min": 0.05,
     "max": 1,
     "step": 0.01,
     "value": 0.2
    },
    {
     "key": "n",
     "label": "主轴转速",
     "unit": "r/min",
     "min": 50,
     "max": 1500,
     "step": 10,
     "value": 150
    },
    {
     "key": "vmax",
     "label": "车刀与工件材料（推荐切削速度上限）",
     "type": "select",
     "value": 30,
     "options": [
      {
       "label": "高速钢车刀车钢件（≤30 m/min）",
       "value": 30
      },
      {
       "label": "硬质合金车刀车钢件（≤120 m/min）",
       "value": 120
      },
      {
       "label": "硬质合金车刀车铸铁（≤80 m/min）",
       "value": 80
      }
     ]
    }
   ],
   "derived": [
    {
     "key": "vc",
     "label": "切削速度 vc = πDn/1000",
     "unit": "m/min",
     "expr": "PI*D*n/1000",
     "digits": 1
    },
    {
     "key": "vf",
     "label": "进给速度 vf = f·n",
     "unit": "mm/min",
     "expr": "f*n",
     "digits": 0
    },
    {
     "key": "d1",
     "label": "车后直径 D − 2ap",
     "unit": "mm",
     "expr": "D - 2*ap",
     "digits": 1
    },
    {
     "key": "Fc",
     "label": "主切削力估算 Fc ≈ 2000·ap·f",
     "unit": "N",
     "expr": "2000*ap*f",
     "digits": 0
    },
    {
     "key": "Lc",
     "label": "车削长度",
     "unit": "mm",
     "expr": "50",
     "digits": 0
    },
    {
     "key": "tm",
     "label": "走刀时间",
     "unit": "s",
     "expr": "Lc / vf * 60",
     "digits": 1
    },
    {
     "key": "out",
     "expr": "80",
     "show": false
    },
    {
     "key": "L",
     "expr": "out + 30",
     "show": false
    },
    {
     "key": "r1",
     "expr": "D/2 - ap",
     "show": false
    },
    {
     "key": "safe",
     "expr": "D/2 + 12",
     "show": false
    }
   ],
   "objects": [
    {
     "id": "chuck",
     "type": "lathe_chuck",
     "dia": 170,
     "grip": "{D}",
     "jaw": 26,
     "pos": [
      "{-out - 26}",
      0,
      0
     ],
     "bed_len": 600,
     "label": "三爪卡盘",
     "label_pos": [
      0,
      120,
      0
     ]
    },
    {
     "id": "stock",
     "type": "bar",
     "dia": "{D}",
     "length": "{L}",
     "material": "carbon_steel",
     "pos": [
      "{-L/2}",
      0,
      0
     ],
     "label": "工件 Φ{D}",
     "label_pos": [
      0,
      60,
      0
     ]
    },
    {
     "id": "tool",
     "type": "turning_tool",
     "toward": [
      0,
      0,
      1
     ],
     "pos": [
      20,
      0,
      "{-safe}"
     ],
     "label": "外圆车刀",
     "label_pos": [
      20,
      60,
      -60
     ]
    },
    {
     "id": "feed_arrow",
     "type": "arrow",
     "from": [
      5,
      "{D/2 + 18}",
      0
     ],
     "to": [
      -35,
      "{D/2 + 18}",
      0
     ],
     "color": "#2f8f5b",
     "radius": 0.8,
     "text": "进给方向",
     "size": 7
    }
   ],
   "actions": [
    {
     "type": "spin",
     "target": "chuck",
     "rpm": "{n}"
    },
    {
     "type": "spin",
     "target": "stock",
     "rpm": "{n}"
    },
    {
     "type": "feed",
     "target": "tool",
     "to": [
      3,
      0,
      "{-safe}"
     ],
     "duration": 1,
     "label": "车刀移到端面外 3 mm"
    },
    {
     "type": "feed",
     "target": "tool",
     "to": [
      3,
      0,
      "{-r1}"
     ],
     "duration": 1,
     "label": "横向进刀，调好背吃刀量 ap={ap} mm"
    },
    {
     "type": "feed",
     "target": "tool",
     "to": [
      "{-Lc}",
      0,
      "{-r1}"
     ],
     "speed": "{vf}",
     "label": "纵向走刀车外圆（f={f} mm/r）",
     "cut": {
      "type": "lathe",
      "on": "stock"
     }
    },
    {
     "type": "feed",
     "target": "tool",
     "to": [
      "{-Lc}",
      0,
      "{-safe}"
     ],
     "duration": 1,
     "label": "横向退刀"
    },
    {
     "type": "feed",
     "target": "tool",
     "to": [
      20,
      0,
      "{-safe}"
     ],
     "duration": 1.5,
     "label": "纵向退回起点"
    }
   ],
   "checks": [
    {
     "when": "vc > vmax",
     "level": "error",
     "msg": "切削速度 {vc|1} m/min 超过推荐上限 {vmax} m/min，车刀会很快磨损；Φ{D} 工件建议转速 ≤ {vmax*1000/(PI*D)|0} r/min"
    },
    {
     "when": "ap > 3 && vmax <= 30",
     "level": "warn",
     "msg": "高速钢车刀背吃刀量 {ap} mm 偏大，余量多时应分几刀车削"
    },
    {
     "when": "f > 0.5",
     "level": "warn",
     "msg": "进给量 {f} mm/r 偏大，已加工表面会留下明显刀纹，切削力也大；粗车常取 0.2~0.5，精车取更小值"
    },
    {
     "when": "Fc > 1500",
     "level": "warn",
     "msg": "切削力约 {Fc|0} N，偏大：机床易“闷车”、工件易振动，应减小背吃刀量或进给量"
    },
    {
     "when": "ap < 0.3 && f < 0.15",
     "level": "info",
     "msg": "背吃刀量和进给量都很小，属于精车用量：表面质量好，但效率低"
    },
    {
     "when": "done",
     "level": "info",
     "msg": "车削完成：外圆由 Φ{D} 车到 Φ{d1|1}（直径减少 2ap）"
    },
    {
     "when": "1",
     "level": "info",
     "msg": "安全：装夹后立即取下卡盘扳手；操作时不准戴手套，工件转动时不准测量或用手触摸"
    }
   ]
  }
 }
];
