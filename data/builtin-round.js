// Built-in first round. Shape matches docs/data-format.md (round v1).
// Words copied from the review prototype (19 items).

export const builtinRound = {
  "v": 1,
  "roundId": "r-20261201-1",
  "created": "2026-12-01",
  "items": [
    {
      "id": "ebenfalls",
      "de": "ebenfalls",
      "pos": "副词",
      "zh": "也；同样",
      "info": [
        "较礼貌、较书面的“也”，常用来回礼：Danke, ebenfalls!",
        "和 eben（刚才；正是）、besonders（尤其）长得像，别混。"
      ],
      "ex": [
        "— Guten Appetit! — Danke, ebenfalls!",
        "—祝你好胃口！—谢谢，你也一样！"
      ],
      "tag": "error",
      "why": "错题线索：你在热身卡上把它标为“遗忘”",
      "mc": {
        "q": "ebenfalls 的意思是？",
        "options": [
          "刚才；正是",
          "也；同样",
          "尤其；特别",
          "几乎；差不多"
        ],
        "ans": 1,
        "why": "ebenfalls = 也、同样。eben 才是“刚才、正是”，besonders 是“尤其”。记忆：eben（一样平）+ falls（情况下）→ 同样情况下 → 同样。"
      },
      "sp": {
        "prompt": "也；同样（副词）",
        "answers": [
          "ebenfalls"
        ],
        "note": "falls 里有两个 l：eben-falls。"
      },
      "sen": {
        "zh": "对方说他住在亚琛，你也住在亚琛。请用 ebenfalls 写：“我也住在亚琛。”",
        "ref": "Ich wohne ebenfalls in Aachen.",
        "points": [
          "ebenfalls 是副词，放在动词后面，动词仍然第二位",
          "也可以换成 auch：Ich wohne auch in Aachen.",
          "wohnen + in + 地名"
        ]
      }
    },
    {
      "id": "ablegen",
      "de": "ablegen",
      "pos": "可分动词",
      "zh": "放下；脱下；参加（考试）",
      "info": [
        "可分动词：Ich lege den Mantel ab. / hat abgelegt",
        "固定搭配：eine Prüfung ablegen（参加考试，较正式）"
      ],
      "ex": [
        "Sie legt nächste Woche die B2-Prüfung ab.",
        "她下周参加 B2 考试。"
      ],
      "tag": "new",
      "why": "近期新词（11月30日查）",
      "mc": {
        "q": "ablegen 的意思是？",
        "options": [
          "放下；脱下；参加（考试）",
          "铺设；奠基",
          "撤职；停用",
          "完成（课程）"
        ],
        "ans": 0,
        "why": "ablegen = 放下、脱下；搭配 Prüfung 时是“参加考试”。撤职/停用是 absetzen，完成课程是 absolvieren，三个 ab- 词很容易混。"
      },
      "sp": {
        "prompt": "放下；脱下；参加（考试）（可分动词，原形）",
        "answers": [
          "ablegen"
        ],
        "note": "ab + legen，一个 l 一个 g。"
      },
      "sen": {
        "zh": "我下周要参加德语考试。",
        "ref": "Ich lege nächste Woche die Deutschprüfung ab.",
        "points": [
          "可分动词：lege … ab，前缀 ab 放句末",
          "die Prüfung ablegen 是固定搭配（四格）",
          "也可以把时间放句首：Nächste Woche lege ich … ab."
        ]
      }
    },
    {
      "id": "paket",
      "de": "Paket",
      "art": "das",
      "pos": "名词 · 中性",
      "zh": "包裹",
      "info": [
        "das Paket，复数 die Pakete",
        "拼写只有一个 k：Paket，不是 Packet。",
        "小包裹是 das Päckchen。"
      ],
      "ex": [
        "Ich habe gestern ein Paket nach China verschickt.",
        "我昨天寄了一个包裹去中国。"
      ],
      "tag": "error",
      "why": "错题线索：寄包裹句子里曾写成 Packet（这个词不在词库里，补入）",
      "mc": {
        "q": "“包裹”的正确写法（含冠词）是？",
        "options": [
          "das Packet",
          "der Paket",
          "das Paket",
          "die Pakett"
        ],
        "ans": 2,
        "why": "das Paket：中性，只有一个 k 一个 t。Packet 是英文 packet 的写法，别带进德语。"
      },
      "sp": {
        "prompt": "包裹（名词，请带冠词，注意拼写）",
        "answers": [
          "das Paket"
        ],
        "note": "Pa-ket：一个 k。名词首字母要大写。"
      }
    },
    {
      "id": "praktikum",
      "de": "Praktikum",
      "art": "das",
      "pos": "名词 · 中性",
      "zh": "实习",
      "info": [
        "das Praktikum，复数 die Praktika（不是 Praktikums）",
        "常说 ein Praktikum machen / absolvieren",
        "实习生：der Praktikant / die Praktikantin"
      ],
      "ex": [
        "Ich suche ein Praktikum im Bereich Robotik.",
        "我在找机器人方向的实习。"
      ],
      "tag": "old",
      "why": "旧词（11月13日查），和你找实习的目标直接相关",
      "mc": {
        "q": "Praktikum 的意思是？",
        "options": [
          "研讨课",
          "论文",
          "考试",
          "实习"
        ],
        "ans": 3,
        "why": "das Praktikum = 实习。Seminar 是研讨课，别混。"
      },
      "sp": {
        "prompt": "实习（名词，请带冠词）",
        "answers": [
          "das Praktikum"
        ],
        "note": "Prak-ti-kum，中性。"
      },
      "sen": {
        "zh": "我在找一个为期三个月的实习。",
        "ref": "Ich suche ein Praktikum für drei Monate.",
        "points": [
          "suchen + 四格：ein Praktikum（中性，四格和一格同形）",
          "für drei Monate 表示时长，也可以说 ein dreimonatiges Praktikum",
          "动词 suche 在第二位"
        ]
      }
    },
    {
      "id": "absolvieren",
      "de": "absolvieren",
      "pos": "动词（-ieren，不可分）",
      "zh": "完成（课程、训练、实习）",
      "info": [
        "-ieren 动词，Partizip II 不加 ge-：hat absolviert",
        "常搭配：ein Praktikum / ein Studium / eine Ausbildung absolvieren"
      ],
      "ex": [
        "Er absolviert ein Praktikum bei einer Firma in Aachen.",
        "他在亚琛的一家公司做实习。"
      ],
      "tag": "new",
      "why": "近期新词（11月30日查），实习场景常用",
      "mc": {
        "q": "absolvieren 的意思是？",
        "options": [
          "放弃；退出",
          "完成（课程、训练、实习）",
          "申请；宣传",
          "吸收；录制"
        ],
        "ans": 1,
        "why": "absolvieren = 完整修完、完成一段课程或实习。申请是 bewerben，放弃是 verzichten。"
      },
      "sp": {
        "prompt": "完成（课程、训练、实习）（-ieren 动词，原形）",
        "answers": [
          "absolvieren"
        ],
        "note": "abs-olv-ieren：中间是 olv，别写成 abzolvieren。"
      },
      "sen": {
        "zh": "我想在亚琛完成一个实习。",
        "ref": "Ich möchte in Aachen ein Praktikum absolvieren.",
        "points": [
          "möchte 在第二位，absolvieren 原形放句末",
          "ein Praktikum 是四格宾语",
          "in Aachen 是地点"
        ]
      }
    },
    {
      "id": "trotzdem",
      "de": "trotzdem",
      "pos": "副词（连接副词）",
      "zh": "尽管如此；还是",
      "info": [
        "它是副词，不是连词：放句首占第 1 位，动词紧跟第 2 位。",
        "放中间也行：Ich gehe trotzdem joggen.",
        "对比：obwohl（连词）→ 从句，动词在句末。"
      ],
      "ex": [
        "Es regnet. Trotzdem gehe ich joggen.",
        "下雨了。尽管如此我还是去跑步。"
      ],
      "tag": "error",
      "why": "错题线索：你问过 trotzdem 的词类",
      "mc": {
        "q": "trotzdem 的词类，以及放在句首时的语序是？",
        "options": [
          "副词：Trotzdem + 动词 + 主语（动词第二位）",
          "从属连词：动词放句末",
          "介词：后面接第二格",
          "并列连词：Trotzdem ich gehe …（主语紧跟）"
        ],
        "ans": 0,
        "why": "trotzdem 是副词，句首占第 1 位，所以限定动词第 2 位：Trotzdem gehe ich …。要把动词踢到句末的是 obwohl；介词是 trotz。"
      },
      "sp": {
        "prompt": "尽管如此；还是（副词）",
        "answers": [
          "trotzdem"
        ],
        "note": "trotz + dem：tz，不是 ts。"
      },
      "sen": {
        "zh": "下雨了，我还是去跑步。（请用 Trotzdem 放句首）",
        "ref": "Es regnet. Trotzdem gehe ich joggen.",
        "points": [
          "Trotzdem 在句首 = 第 1 位，所以 gehe 第 2 位 → gehe ich",
          "前一句用句号隔开，是两个独立主句",
          "对比：Obwohl es regnet, gehe ich joggen.（动词在句末）"
        ]
      }
    },
    {
      "id": "erwerben",
      "de": "erwerben",
      "pos": "动词（不规则，不可分）",
      "zh": "获得；购得",
      "info": [
        "erwirbt – erwarb – hat erworben（e→i 变化）",
        "常搭配：Kenntnisse / Erfahrung erwerben；ein Grundstück erwerben"
      ],
      "ex": [
        "Im Studium erwirbt man viele Kenntnisse.",
        "在大学学习期间会获得很多知识。"
      ],
      "tag": "new",
      "why": "近期新词（11月30日查）",
      "mc": {
        "q": "erwerben 的意思是？",
        "options": [
          "恢复；休息",
          "决定",
          "邀请",
          "获得；购得"
        ],
        "ans": 3,
        "why": "erwerben = 获得、购得（知识、经验、房产）。恢复是 erholen，决定是 entscheiden。"
      },
      "sp": {
        "prompt": "获得；购得（原形）",
        "answers": [
          "erwerben"
        ],
        "note": "er + werben，e 都是普通的 e，没有变音符。"
      },
      "sen": {
        "zh": "我在实习中获得了很多经验。",
        "ref": "Im Praktikum habe ich viel Erfahrung erworben.",
        "points": [
          "Perfekt：habe … erworben（erwerben 不规则：erworben）",
          "Im Praktikum 放句首后，habe 仍在第二位 → habe ich",
          "viel Erfahrung 或 viele Erfahrungen 都可以"
        ]
      }
    },
    {
      "id": "vereinbaren",
      "de": "vereinbaren",
      "pos": "动词（不可分）",
      "zh": "约定；协调",
      "info": [
        "vereinbart – vereinbarte – hat vereinbart",
        "einen Termin vereinbaren：约时间",
        "名词：die Vereinbarung 约定、协议"
      ],
      "ex": [
        "Wir haben einen Termin für Montag vereinbart.",
        "我们约好了周一的时间。"
      ],
      "tag": "old",
      "why": "旧词（10月20日查），约面试、约看房都用得上",
      "mc": {
        "q": "vereinbaren 的意思是？",
        "options": [
          "约定；协调",
          "比较",
          "建议",
          "规定"
        ],
        "ans": 0,
        "why": "vereinbaren = 约定、商定（也可以是“协调、兼顾”）。比较是 vergleichen，建议是 vorschlagen，规定是 vorschreiben。"
      },
      "sp": {
        "prompt": "约定；协调（原形）",
        "answers": [
          "vereinbaren"
        ],
        "note": "ver-ein-baren：中间有 ein。"
      },
      "sen": {
        "zh": "我想约一个时间。",
        "ref": "Ich möchte einen Termin vereinbaren.",
        "points": [
          "möchte + 原形，vereinbaren 放句末",
          "der Termin 是阳性，四格 einen Termin",
          "可以补充：für nächste Woche"
        ]
      }
    },
    {
      "id": "nicht",
      "de": "nicht",
      "pos": "否定副词",
      "zh": "不；没有",
      "info": [
        "整句否定时，heute 这类时间状语放在 nicht 前面。",
        "nicht 常靠近后面的方向、地点补足语：nicht + zur Uni。",
        "nicht 紧贴 heute 前面，是对比：不是今天（而是别的日子）。"
      ],
      "ex": [
        "Ich gehe heute nicht zur Uni.",
        "我今天不去学校。"
      ],
      "tag": "error",
      "why": "错题线索：你问过 heute 与 nicht 的语序",
      "mc": {
        "q": "整句否定（不带对比）时，哪句语序最自然？",
        "options": [
          "Ich gehe nicht heute zur Uni.",
          "Ich gehe heute nicht zur Uni.",
          "Ich nicht gehe heute zur Uni.",
          "Ich gehe zur Uni heute nicht."
        ],
        "ans": 1,
        "why": "时间 heute 在前，nicht 在后并贴着 zur Uni。第 1 句把 nicht 放到 heute 前，意思变成“不是今天去（别天去）”，是对比否定。"
      },
      "sp": {
        "prompt": "补全：Ich gehe heute ____ zur Uni.（否定词“不”）",
        "answers": [
          "nicht"
        ],
        "note": "nicht = n-i-c-h-t，结尾是 cht。"
      },
      "sen": {
        "zh": "今天我不去上课。（请用 heute 和 nicht）",
        "ref": "Ich gehe heute nicht zur Uni.（或 Heute gehe ich nicht zur Uni.）",
        "points": [
          "heute 在 nicht 之前",
          "Heute 放句首时，动词第二位 → gehe ich",
          "nicht 放在 zur Uni 之前，贴着方向补足语"
        ]
      }
    },
    {
      "id": "aufmerksamkeit",
      "de": "Aufmerksamkeit",
      "art": "die",
      "pos": "名词 · 阴性",
      "zh": "注意力；关注",
      "info": [
        "-keit 结尾的名词都是阴性：die Aufmerksamkeit",
        "来自形容词 aufmerksam（专注的）",
        "演讲结束语：Danke für Ihre Aufmerksamkeit!"
      ],
      "ex": [
        "Danke für Ihre Aufmerksamkeit!",
        "感谢您的关注！"
      ],
      "tag": "new",
      "why": "近期新词（12月1日查），做报告常用",
      "mc": {
        "q": "Aufmerksamkeit 的意思是？",
        "options": [
          "注意力；关注",
          "满意",
          "喜悦",
          "习惯"
        ],
        "ans": 0,
        "why": "die Aufmerksamkeit = 注意力、关注。Zufriedenheit 是满意，Freude 是喜悦，Gewohnheit 是习惯。"
      },
      "sp": {
        "prompt": "注意力；关注（名词，请带冠词）",
        "answers": [
          "die Aufmerksamkeit"
        ],
        "note": "auf-merk-sam-keit，-keit 结尾 → die。"
      },
      "sen": {
        "zh": "（演讲结束时）非常感谢大家的关注！",
        "ref": "Vielen Dank für Ihre Aufmerksamkeit!",
        "points": [
          "danken / Dank für + 四格",
          "Ihre：阴性四格物主代词（因为 Aufmerksamkeit 是 die）",
          "正式场合 Ihre 首字母大写"
        ]
      }
    },
    {
      "id": "fremd",
      "de": "fremd",
      "pos": "形容词",
      "zh": "陌生的；外来的",
      "info": [
        "jdm. fremd sein：对某人来说陌生（三格）",
        "作定语要变尾：ein fremdes Land",
        "名词：der / die Fremde 陌生人"
      ],
      "ex": [
        "Aachen war mir am Anfang noch fremd.",
        "刚开始我对亚琛还很陌生。"
      ],
      "tag": "new",
      "why": "近期新词（12月1日查），初到亚琛的场景",
      "mc": {
        "q": "fremd 的意思是？",
        "options": [
          "富有的",
          "陌生的；外来的",
          "聪明的",
          "满的"
        ],
        "ans": 1,
        "why": "fremd = 陌生的、外来的。reich 是富有，schlau 是聪明，voll 是满。"
      },
      "sp": {
        "prompt": "陌生的；外来的（形容词）",
        "answers": [
          "fremd"
        ],
        "note": "fremd：f-r-e-m-d，只有一个 m。"
      },
      "sen": {
        "zh": "这个城市对我来说还很陌生。",
        "ref": "Diese Stadt ist mir noch fremd.",
        "points": [
          "fremd + 三格：mir（对我来说）",
          "Diese Stadt 阴性，主格",
          "noch 放在 fremd 前"
        ]
      }
    },
    {
      "id": "verschicken",
      "de": "verschicken",
      "pos": "动词（ver- 不可分）",
      "zh": "寄出；发出",
      "info": [
        "verschickt – verschickte – hat verschickt（ver- 开头，Partizip II 不加 ge-）",
        "对比 schicken → hat geschickt",
        "你曾写成 verschicht：词干 schick + t，别丢掉 k。"
      ],
      "ex": [
        "Ich habe das Paket gestern verschickt.",
        "我昨天把包裹寄出去了。"
      ],
      "tag": "error",
      "why": "错题线索：寄包裹句子里曾写成 verschicht（应为 verschickt）",
      "mc": {
        "q": "verschicken 的意思是？",
        "options": [
          "收到；接收",
          "寄出；发出",
          "写错；开药",
          "订购；点单"
        ],
        "ans": 1,
        "why": "verschicken = 寄出、发出。verschreiben 是“写错/开药”，bestellen 是“订购”。"
      },
      "sp": {
        "prompt": "Perfekt 填空：Ich habe das Paket gestern ____.（verschicken 的过去分词）",
        "answers": [
          "verschickt"
        ],
        "alts": [
          "geschickt"
        ],
        "altMsg": "geschickt（schicken 的分词）语法上也对，但这题练的是 verschickt。",
        "note": "ver-schick-t：词干 schick 的 k 不能丢；ver- 开头不加 ge-。"
      },
      "sen": {
        "zh": "我昨天给我的朋友寄了一个包裹。",
        "ref": "Ich habe gestern meinem Freund ein Paket verschickt.（或 geschickt）",
        "points": [
          "Perfekt：habe … verschickt（ver- 不加 ge-，词干 schick + t）",
          "meinem Freund 是三格（寄给谁），不是 mein Freund",
          "ein Paket：四格，中性；Paket 只有一个 k"
        ]
      }
    },
    {
      "id": "bevorzugen",
      "de": "bevorzugen",
      "pos": "动词（不可分）",
      "zh": "偏爱；优先",
      "info": [
        "bevorzugt – bevorzugte – hat bevorzugt",
        "Ich bevorzuge A (gegenüber B).",
        "名词：die Präferenz / der Vorzug"
      ],
      "ex": [
        "Ich bevorzuge Steak mit Kartoffeln.",
        "我更喜欢牛排配土豆。"
      ],
      "tag": "old",
      "why": "旧词（11月10日查）",
      "mc": {
        "q": "bevorzugen 的意思是？",
        "options": [
          "胃口很大",
          "放弃",
          "偏爱；优先",
          "尝试"
        ],
        "ans": 2,
        "why": "bevorzugen = 偏爱、优先选择。verzichten 是放弃，probieren 是尝试。"
      },
      "sp": {
        "prompt": "偏爱；优先（原形）",
        "answers": [
          "bevorzugen"
        ],
        "note": "be-vor-zug-en：vor 后面是 zug。"
      },
      "sen": {
        "zh": "我更喜欢鸡肉配西兰花。",
        "ref": "Ich bevorzuge Hähnchen mit Brokkoli.",
        "points": [
          "bevorzugen 是及物动词，直接接四格",
          "Hähnchen / Hühnchen 都是鸡肉",
          "也可以说：Ich esse lieber Hähnchen mit Brokkoli."
        ]
      }
    },
    {
      "id": "zustimmen",
      "de": "zustimmen",
      "pos": "可分动词 + 三格",
      "zh": "同意",
      "info": [
        "stimmt zu – stimmte zu – hat zugestimmt",
        "后面接三格：Ich stimme dir zu.",
        "近义：einverstanden sein"
      ],
      "ex": [
        "Ich stimme dir völlig zu.",
        "我完全同意你。"
      ],
      "tag": "new",
      "why": "近期新词（12月1日查）",
      "mc": {
        "q": "zustimmen 的意思是？",
        "options": [
          "同意",
          "投票",
          "协调",
          "拒绝"
        ],
        "ans": 0,
        "why": "zustimmen = 同意（接三格）。它和 Stimme（声音、票）有关，但意思是“同意”，不是“投票”。"
      },
      "sp": {
        "prompt": "同意（可分动词，原形）",
        "answers": [
          "zustimmen"
        ],
        "note": "zu + stimmen，stimmen 有两个 m。"
      },
      "sen": {
        "zh": "我同意你的意见。",
        "ref": "Ich stimme deiner Meinung zu.",
        "points": [
          "zustimmen 接三格：deiner Meinung（die Meinung 的三格）",
          "可分前缀 zu 放句末",
          "也可以直接说：Ich stimme dir zu."
        ]
      }
    },
    {
      "id": "nebenkosten",
      "de": "Nebenkosten",
      "art": "die",
      "pos": "名词 · 只有复数",
      "zh": "附加费用（水电暖、物业等）",
      "info": [
        "只有复数：die Nebenkosten，动词用 sind",
        "租房常见：Kaltmiete + Nebenkosten = Warmmiete",
        "Neben-（附加）+ Kosten（费用）"
      ],
      "ex": [
        "Die Nebenkosten sind nicht in der Miete enthalten.",
        "附加费用不包含在房租里。"
      ],
      "tag": "new",
      "why": "较近新词（11月24日查），租房会用到",
      "mc": {
        "q": "Nebenkosten 的意思是？",
        "options": [
          "押金",
          "房租",
          "附加费用（水电暖、物业等）",
          "中介费"
        ],
        "ans": 2,
        "why": "die Nebenkosten = 附加费用，通常是水电暖、物业等，不含基础房租（Kaltmiete）。"
      },
      "sp": {
        "prompt": "附加费用（只有复数，请带冠词）",
        "answers": [
          "die Nebenkosten"
        ],
        "note": "Neben-kosten：复数，冠词是 die。"
      },
      "sen": {
        "zh": "附加费用包含在房租里吗？",
        "ref": "Sind die Nebenkosten in der Miete enthalten?",
        "points": [
          "Nebenkosten 是复数 → 动词用 sind，放句首（是非疑问句）",
          "in der Miete：in + 三格，die Miete 阴性 → der",
          "enthalten 放句末"
        ]
      }
    },
    {
      "id": "fassen",
      "de": "fassen",
      "pos": "动词（规则）",
      "zh": "抓住；容纳；概括",
      "info": [
        "fasst – fasste – hat gefasst",
        "Der Saal fasst 200 Personen.（容纳）",
        "Mut fassen 鼓起勇气；Das kann ich nicht fassen. 我无法相信。"
      ],
      "ex": [
        "Der Hörsaal fasst etwa 300 Studierende.",
        "这间阶梯教室大约能容纳 300 名学生。"
      ],
      "tag": "new",
      "why": "近期新词（12月1日查）",
      "mc": {
        "q": "fassen 的意思是（以下哪组最完整）？",
        "options": [
          "放下；停用",
          "固定；修好",
          "抓住；容纳；概括",
          "疲倦；放松"
        ],
        "ans": 2,
        "why": "fassen = 抓住、容纳、概括。“容纳”最常出现在场馆：fasst 200 Personen。"
      },
      "sp": {
        "prompt": "抓住；容纳；概括（原形）",
        "answers": [
          "fassen"
        ],
        "note": "fassen 的第三人称是 fasst（ss 加 t）。"
      },
      "sen": {
        "zh": "这个大厅能容纳两百人。",
        "ref": "Der Saal fasst zweihundert Personen.",
        "points": [
          "fassen = 容纳，宾语用四格",
          "Saal 阳性 → der Saal（Halle 阴性 → die Halle）",
          "fasst：词干 fass + t"
        ]
      }
    },
    {
      "id": "absetzen",
      "de": "absetzen",
      "pos": "可分动词",
      "zh": "放下（乘客）；停用；撤职",
      "info": [
        "可分动词：setzt ab – hat abgesetzt",
        "Ich setze dich am Bahnhof ab.（在车站让你下车）",
        "Medikament absetzen：停药"
      ],
      "ex": [
        "Der Bus setzt uns direkt vor der Uni ab.",
        "公交车把我们直接放在大学门口。"
      ],
      "tag": "new",
      "why": "近期新词（11月30日查）",
      "mc": {
        "q": "absetzen 的意思是？",
        "options": [
          "参加（考试）",
          "写全；公开征集",
          "放下（乘客）；停用；撤职",
          "完成（课程）"
        ],
        "ans": 2,
        "why": "absetzen = 放下（乘客）、停用、撤职。参加考试是 ablegen，完成课程是 absolvieren。"
      },
      "sp": {
        "prompt": "放下（乘客）；停用；撤职（可分动词，原形）",
        "answers": [
          "absetzen"
        ],
        "note": "ab + setzen，tz 不是 ts。"
      },
      "sen": {
        "zh": "我在火车站让你下车。",
        "ref": "Ich setze dich am Bahnhof ab.",
        "points": [
          "可分动词：setze … ab，前缀放句末",
          "dich 是四格",
          "am Bahnhof = an dem Bahnhof（三格，表示位置）"
        ]
      }
    },
    {
      "id": "unmittelbar",
      "de": "unmittelbar",
      "pos": "形容词 / 副词",
      "zh": "直接的；紧邻的；立即",
      "info": [
        "unmittelbar neben / an / vor + 三格：紧挨着……",
        "unmittelbar nach dem Unterricht：下课后立刻",
        "近义：direkt"
      ],
      "ex": [
        "Die Mensa liegt unmittelbar neben der Bibliothek.",
        "食堂就在图书馆旁边。"
      ],
      "tag": "new",
      "why": "较近新词（11月23日查），描述住处位置",
      "mc": {
        "q": "unmittelbar 的意思是？",
        "options": [
          "大约",
          "直接的；紧邻的；立即",
          "特别",
          "遥远的"
        ],
        "ans": 1,
        "why": "unmittelbar = 没有中介的 → 直接、紧挨着、立即。ungefähr 是大约，fern 是遥远。"
      },
      "sp": {
        "prompt": "直接的；紧邻的；立即",
        "answers": [
          "unmittelbar"
        ],
        "note": "un + Mittel + bar：t 要双写 tt，m 只有一个。"
      },
      "sen": {
        "zh": "我的宿舍就在大学旁边。",
        "ref": "Mein Wohnheim liegt unmittelbar neben der Uni.",
        "points": [
          "unmittelbar neben + 三格：der Uni（die Uni 阴性）",
          "liegen 表示位置",
          "das Wohnheim 中性 → Mein Wohnheim"
        ]
      }
    },
    {
      "id": "weiterbildung",
      "de": "Weiterbildung",
      "art": "die",
      "pos": "名词 · 阴性",
      "zh": "继续教育；进修",
      "info": [
        "-ung 结尾的名词多为阴性：die Weiterbildung，复数 die Weiterbildungen",
        "weiter（继续）+ Bildung（教育）",
        "常说 eine Weiterbildung machen / anbieten"
      ],
      "ex": [
        "Die Firma bietet ihren Mitarbeitern Weiterbildungen an.",
        "公司为员工提供进修机会。"
      ],
      "tag": "new",
      "why": "近期新词（12月1日查），求职相关",
      "mc": {
        "q": "Weiterbildung 的意思是？",
        "options": [
          "工作成果",
          "广告",
          "调查",
          "继续教育；进修"
        ],
        "ans": 3,
        "why": "die Weiterbildung = 继续教育、进修。Umfrage 是调查，Werbung 是广告。"
      },
      "sp": {
        "prompt": "继续教育；进修（名词，请带冠词）",
        "answers": [
          "die Weiterbildung"
        ],
        "note": "weiter + Bildung，两部分连写，-ung → die。"
      },
      "sen": {
        "zh": "这家公司为员工提供进修机会。",
        "ref": "Die Firma bietet ihren Mitarbeitern Weiterbildungen an.",
        "points": [
          "anbieten 可分：bietet … an",
          "ihren Mitarbeitern：三格复数（提供给谁）",
          "Weiterbildung（单数）或 Weiterbildungen 都可以"
        ]
      }
    }
  ]
};
