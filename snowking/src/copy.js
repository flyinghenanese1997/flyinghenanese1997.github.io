(function (global) {
  const DEFAULT_COPY = {
    ui_title: '雪王大战上海滩',
    ui_subtitle: '冰雪王超人紧急出动：从外星人手里救回东方明珠！',
    ui_start_btn: '披上披风，出发！',
    ui_tip_mobile: '倾斜/单指滑动走位 · 自动扔雪球 · 右下角放大招',
    ui_tip_pc: '方向键/WASD移动 · 空格挥棒弹反 · K键放神炮',
    ui_btn_ult: '发射神炮',
    ui_skip: '跳过 >>',

    comic_1_cap: '上海 · 外滩之夜',
    comic_1_say: '夜上海，夜上海，你是个不夜城……',
    comic_2_say: '俺姓王，冰雪聪明一超人，大伙都叫俺冰雪王超人！',
    comic_2_sfx: '俺瞅这亮闪闪的东方明珠真美哩',
    comic_3_say: '拍张照发朋友圈！',
    comic_3_sfx: '咔嚓! CLICK!',
    comic_4_cap: '突发事件!!',
    comic_4_say: 'What R U 弄啥咧!!!',
    comic_4_sfx: 'ZAP!! 嗖—!',
    comic_tap_hint: '点击画面或右下角按钮切下一格',

    intro_launch_2: '外星人：“这根亮闪闪滴大糖葫芦俺外星人拾走了！”',
    intro_launch_3: '冰雪王超人：“站住！看俺把塔给恁抢回来！”',

    banner_canton_title: '【广东驰援】广州塔空投到位！',
    banner_canton_sub: '',
    banner_fulushou_title: '【河北驰援】福禄寿天团显灵！',
    banner_fulushou_sub: '回血 + 变金币 + 雪球升级扔大寿桃！',
    banner_lujiazui_title: '【陆家嘴亲友团】三件套全军出击！',
    banner_lujiazui_sub: '清弹 + 破防 + 打一针回血！',
    banner_cctv_title: '【北京驰援】大裤衩空投到位！',
    banner_cctv_sub: '',
    banner_kiss_title: '【重庆驰援】飞天之吻空投到位！',
    banner_kiss_sub: '',
    banner_guangxi_title: '【广西神秘驰援】充能完毕！',
    banner_guangxi_sub: '要释放了！',
    banner_gates_title: '【跨省补给站】二选一穿门强化！',
    banner_gates_sub: '左穿大秋裤丝滑穿弹，右穿大铜钱火力速充！',
    banner_gates2_title: '【三件套二选一】强力支援空降！',
    banner_gates2_sub: '左选陆家嘴破防爆发，右选福禄寿三老头护体！',
    gate_left_label: '苏州大秋裤：丝滑+穿弹虚化',
    gate_right_label: '沈阳大铜钱：火力+速充大招',
    gate2_left_label: '陆家嘴三件套',
    gate2_right_label: '福禄寿三件套',
    banner_miniboss_title: '【高空警报】外星巡逻母舰拦截！',
    banner_miniboss_sub: '击破母舰掉落火力核心，突破三排散射！',
    banner_miniboss_clear_title: '巡逻母舰已击毁！',
    banner_miniboss_clear_sub: '火力核心掉落！快接住突破火力上限！',

    dm_hype_1: '哈哈哈哈哈哈哈',
    dm_hype_2: 'wwwwwww',
    dm_hype_3: '草草草草草',
    dm_hype_4: '笑死我了',
    dm_hype_5: '6666666',
    dm_hype_6: '前方高能！！',
    dm_hype_7: '这游戏精神状态太超前了',
    dm_hype_8: '弹幕护体！',

    dm_intro_1: '哈哈哈哈这河南话怎么这么上头',
    dm_intro_2: '俺姓王，冰雪王超人，中嘞',
    dm_intro_3: '弄啥嘞哈哈哈',
    dm_intro_4: '刚拍完照塔就没了哈哈哈',
    dm_intro_5: '美漫画风配河南话笑死我了',
    dm_intro_6: 'wwwwww',

    dm_launch_1: '不好啦，东方明珠被外星人抓走啦',
    dm_launch_2: '河南人真的会飞！',
    dm_launch_3: '飞翔的河南人！',
    dm_launch_4: '超天酱：升天！',
    dm_launch_5: '冰雪王超人冲啊！！',
    dm_launch_6: '哈哈哈哈哈哈',
    dm_launch_7: 'wwwwww',
    dm_launch_8: '师傅被妖怪抓走啦',

    dm_canton_1: '获得神器广州塔！',
    dm_canton_2: '广州人民发来贺电！',
    dm_canton_3: '广州塔不是这样用的啊喂！',
    dm_canton_4: '小蛮腰：我怎么成棒球棍了',
    dm_canton_5: '物理意义上的小蛮腰暴击',
    dm_canton_6: '哈哈哈哈哈哈',
    dm_canton_7: 'wwwwww',

    dm_canton_re_1: '广州塔又双叒来了！',
    dm_canton_re_2: '广东顺丰今天发了两趟特快？',
    dm_canton_re_3: '小蛮腰：怎么又是我加班！',
    dm_canton_re_4: '外星人：求求别再拿塔抽我了！',
    dm_canton_re_5: '第二根小蛮腰！双倍本垒打！',
    dm_canton_re_6: '广州塔打成职业棒球手了哈哈哈',
    dm_canton_re_7: '广东老铁太够意思了！',
    dm_canton_re_8: '小蛮腰：这班非加不可是吧',

    dm_homerun_1: '本垒打！！',
    dm_homerun_2: '完美弹反！这球直接抽回陆家嘴了！',
    dm_homerun_3: '脆响！！外星人吃我一记小蛮腰！',
    dm_homerun_4: '广州塔：这辈子没想过自己这么能打',
    dm_homerun_5: '好球！！',
    dm_homerun_6: '666666',

    dm_fulushou_1: '河北人民发来贺电！',
    dm_fulushou_2: '福禄寿三老头显灵啦！',
    dm_fulushou_3: '寿星加持！雪球全变成大寿桃了！',
    dm_fulushou_4: '沾沾喜气沾沾喜气',
    dm_fulushou_5: '哈哈哈哈三老头绕着转太离谱了',
    dm_fulushou_6: 'wwwwww',
    dm_fulushou_7: '草草草',
    dm_fulushou_8: '6666666666',

    dm_fulushou_re_1: '福禄寿三老头太空返场！！',
    dm_fulushou_re_2: '三老头追到外太空送寿桃来了！',
    dm_fulushou_re_3: '寿桃管够，外星人吃撑了哈哈哈',
    dm_fulushou_re_4: '河北天团太空加班中！',
    dm_fulushou_re_5: '福禄寿：这把必须保你无伤！',
    dm_fulushou_re_6: '太空沾喜气！666666',

    dm_lujiazui_1: '陆家嘴亲友团参上！',
    dm_lujiazui_2: '打蛋器开瓶器注射器全部到位！！',
    dm_lujiazui_3: '上海中心：把外星人全打成蛋花！',
    dm_lujiazui_4: '开瓶器：啵~撬开UFO盖子！',
    dm_lujiazui_5: '金茂大厦：冰雪王超人被扎了一针！',
    dm_lujiazui_6: '邻居叮嘱：一定要把东方明珠带回陆家嘴啊！',
    dm_lujiazui_7: '哈哈哈哈厨房医疗三件套太强了',

    dm_lujiazui_re_1: '陆家嘴三件套太空支援到位！',
    dm_lujiazui_re_2: '邻居追到近地轨道来救塔了！',
    dm_lujiazui_re_3: '打蛋器太空版上线！！',
    dm_lujiazui_re_4: '金茂大厦：再来一针超频！',
    dm_lujiazui_re_5: '开瓶器太空直捣黄龙！',
    dm_lujiazui_re_6: '陆家嘴亲友团：谁敢动我邻居！',

    dm_cctv_1: '北京人民发来贺电！',
    dm_cctv_2: '大裤衩推进器点火起飞！！',
    dm_cctv_3: '大裤衩：我怎么成喷气背包了啊喂！',
    dm_cctv_4: '双裤管喷蓝火笑死我了',
    dm_cctv_5: '物理意义上的双引擎推进！',
    dm_cctv_6: '冰雪王超人开启超音速模式！',
    dm_cctv_7: '哈哈哈哈哈哈',

    dm_cctv_re_1: '大裤衩返场！再来一条！',
    dm_cctv_re_2: '北京加急快递又送了一条大裤衩！',
    dm_cctv_re_3: '雪王：两条大裤衩轮着穿！',
    dm_cctv_re_4: '漂移停不下来了救命哈哈哈',
    dm_cctv_re_5: '大裤衩：我成常驻外挂了？',
    dm_cctv_re_6: '系好安全带又要超音速了！',
    dm_cctv_re_7: '大裤衩二周目漂移起步！',
    dm_cctv_re_8: '北京老铁：裤衩管够！',

    dm_kiss_1: '重庆人民发来贺电！',
    dm_kiss_2: '物理意义上的爱的夹击！',
    dm_kiss_3: '仙女和王子从两边夹过来了哈哈哈',
    dm_kiss_4: '哈哈哈哈哈哈',
    dm_kiss_5: 'wwwwww',

    dm_kiss_boom_1: '这是狗粮吗？',
    dm_kiss_boom_2: '强行喂狗粮了！',
    dm_kiss_boom_3: '撒狗粮了！',
    dm_kiss_boom_4: '外星人被强行喂了一嘴狗粮！',
    dm_kiss_boom_5: '东方明珠：我怎么成电灯泡了？',

    dm_kiss_re_1: '飞天之吻梅开二度！！',
    dm_kiss_re_2: '重庆今天狗粮管饱哈哈哈',
    dm_kiss_re_3: '这是狗粮吗？又来一顿！',
    dm_kiss_re_4: '强行喂狗粮了！双倍甜蜜！',
    dm_kiss_re_5: '撒狗粮了！外星人吃撑了！',
    dm_kiss_re_6: '东方明珠：我又当电灯泡了！！',
    dm_kiss_re_7: '外星人：别亲了别亲了我投降！',
    dm_kiss_re_8: '物理意义上的连环暴击狗粮！',

    dm_miniboss_1: '哇靠！外星巡逻母舰来拦路了！',
    dm_miniboss_2: '先拆这艘大飞碟，爆装备！',
    dm_miniboss_3: '小心两侧激光！',
    dm_miniboss_4: '把紫球抽回它脸上！',
    dm_miniboss_5: '前方中场高能！！',
    dm_miniboss_6: '冲冲冲！拿下火力核心！',

    dm_qiuku_1: '苏州人民发来贺电！',
    dm_qiuku_2: '穿上苏州大秋裤！丝滑滑步穿弹！',
    dm_qiuku_3: '秋裤战甲启动！',
    dm_qiuku_4: '哈哈哈哈哈大秋裤护体',
    dm_qiuku_5: 'wwwwww',
    dm_qiuku_6: '秋裤丝滑到子弹都挂不住',

    dm_coin_1: '沈阳人民发来贺电！',
    dm_coin_2: '穿过沈阳大铜钱！雪球火力升级！',
    dm_coin_3: '有钱能使雪王推磨',
    dm_coin_4: '火力全开！！',
    dm_coin_5: '666666',

    dm_cannon_1: '这不是阿姆斯特朗回旋加速喷气式阿姆斯特朗炮吗？！',
    dm_cannon_2: '还原度也太高了吧喂！！',
    dm_cannon_3: '广西人民发来终极贺电！',
    dm_cannon_4: '完成度真高啊喂！',
    dm_cannon_5: '这栋楼怎么还带激光的啊',
    dm_cannon_6: '哈哈哈哈哈哈哈哈',
    dm_cannon_7: 'wwwwwww',

    dm_cannon_re_1: '第二发阿姆斯特朗炮！！',
    dm_cannon_re_2: '广西大厦：充能这么快我也没想到',
    dm_cannon_re_3: '外星人：怎么还有第二发啊喂！！',
    dm_cannon_re_4: '物理超度再来亿遍！',
    dm_cannon_re_5: '还原度高到外星人都报警了！',
    dm_cannon_re_6: '广西老铁火力管够！！',

    dm_boss_1: '警告！外星魔改东方明珠来了！',
    dm_boss_2: '东方明珠高达出击！',
    dm_boss_3: '保护我方东方明珠，别拆坏了！',
    dm_boss_4: '前方高能！弹幕护体！',
    dm_boss_5: '冰雪王超人冲啊！',
    dm_boss_6: 'wwwwww',

    dm_hit_1: '哎哟！冰雪王超人化了一口！',
    dm_hit_2: '差点掉回黄浦江里！',
    dm_hit_3: '别打脸，还要上热搜呢！',
    dm_hit_4: '痛痛痛快躲开啊',
    dm_hit_5: '哈哈哈哈躲一下啊喂',

    dm_win_zz_1: '？？？？？',
    dm_win_zz_2: '卧槽！无伤大佬把隐藏结局打出来了！！',
    dm_win_zz_3: '等等，这背景怎么看着像郑州？！',
    dm_win_zz_4: '福禄寿三老头：不是让你送回上海吗你怎么抱郑州去了？！',
    dm_win_zz_5: '辛辛苦苦打个无伤结果给抱回郑州了！！',
    dm_win_zz_6: '大玉米和二七塔都看傻了哈哈哈',
    dm_win_zz_7: '河南人民发来贺电！！',
    dm_win_zz_8: '谢谢上海老铁送来的东方明珠！',
    dm_win_zz_9: '公主抱笑死我了',
    dm_win_zz_10: '哈哈哈哈哈哈哈哈',
    dm_win_zz_11: 'wwwwwww',

    dm_win_sh_1: '成功把东方明珠安全送回上海陆家嘴了！！',
    dm_win_sh_2: '陆家嘴三件套感动哭了：兄弟你终于回来了！',
    dm_win_sh_3: '上海人民发来贺电！！',
    dm_win_sh_4: '冰雪王超人公主抱太帅了！',
    dm_win_sh_5: '外滩游客全都看呆了哈哈哈',
    dm_win_sh_6: '外滩夜景恢复和平啦！',
    dm_win_sh_7: '6666666',
    dm_win_sh_8: 'wwwwwww',

    boss_appear: '警告！被外星人魔改的「星际东方明珠」出现了！',
    boss_p1_say: '外星人：“见识一下魔改三球战舰的推进力吧！”',
    boss_p2_break: '底部外星推进器已清除！小心中球的外星能量球！',
    boss_p2_hint: '广州塔棒球棍空投上线！快接住把紫色能量球抽回去！',
    boss_p3_break: '触手已清理！塔顶 UFO 控制舱暴露，准备终结它！',
    boss_p3_ult: '广西驰援充能 +20%！攒满能量发射阿姆斯特朗炮！',

    end_win_1: '外星人：“冰雪王超人你不要过来啊！！！”',
    end_win_2_zz: '冰雪王超人一个公主抱稳稳接住东方明珠\n安全返回地球',
    end_win_title_zz: '可喜可贺！冰雪王超人拯救了郑州东方明珠电视塔！',
    end_win_badge_zz: '🏆 隐藏结局解锁 · 无伤通关 + 福禄寿三件套',
    end_win_2_sh: '冰雪王超人一个公主抱稳稳接住东方明珠\n安全返回地球',
    end_win_title_sh: '可喜可贺！冰雪王超人把东方明珠安全送回了上海！',
    end_win_badge_sh: '营救成功 · 上海滩恢复和平',
    end_win_retry: '再救一次东方明珠',

    end_lose_title: '冰雪王超人融化了……',
    end_lose_sub: '东方明珠正被外星人拖向火星，快冰箱续命再来一把！',
    end_lose_retry: '重新冻硬，再战外滩！'
  };

  function parseCopyText(text) {
    const parsed = {};
    const lines = text.split(/\r?\n/);
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const eqIdx = line.indexOf('=');
      if (eqIdx <= 0) continue;
      const key = line.slice(0, eqIdx).trim();
      const val = line.slice(eqIdx + 1).trim().replace(/\\n/g, '\n');
      if (key) parsed[key] = val;
    }
    return parsed;
  }

  const CopyStore = {
    map: { ...DEFAULT_COPY },
    source: 'default',

    async load() {
      let timer = null;
      try {
        const isDevOrDebug =
          (typeof location !== 'undefined' &&
            (location.hostname === '127.0.0.1' ||
              location.hostname === 'localhost' ||
              new URLSearchParams(location.search).get('debug') === '1'));
        const ver = isDevOrDebug ? Date.now() : (global.APP_VERSION || '20261224c');
        const fetchOpts = isDevOrDebug ? { cache: 'no-store' } : {};
        let controller = null;
        if (typeof AbortController === 'function') {
          controller = new AbortController();
          fetchOpts.signal = controller.signal;
          timer = setTimeout(() => controller.abort(), 3500);
        }
        const res = await fetch('./data/copy.txt?v=' + ver, fetchOpts);
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const text = await res.text();
        const parsed = parseCopyText(text);
        // Keep parsed copy cleanly: if user edited/removed dm_* lines in copy.txt, respect copy.txt for dm_* prefixes present
        const merged = { ...DEFAULT_COPY };
        const parsedPrefixes = new Set(
          Object.keys(parsed)
            .filter((k) => k.startsWith('dm_'))
            .map((k) => k.replace(/_\d+$/, '_'))
        );
        for (const k of Object.keys(merged)) {
          if (k.startsWith('dm_')) {
            const pref = k.replace(/_\d+$/, '_');
            if (parsedPrefixes.has(pref)) delete merged[k];
          }
        }
        this.map = { ...merged, ...parsed };
        this.source = 'data/copy.txt';
      } catch (_err) {
        this.map = { ...DEFAULT_COPY };
        this.source = 'fallback';
      } finally {
        if (timer) clearTimeout(timer);
      }
      return this.map;
    },

    get(id) {
      return this.map[id] ?? DEFAULT_COPY[id] ?? id;
    },

    getList(prefix) {
      return Object.keys(this.map)
        .filter((k) => k.startsWith(prefix))
        .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
        .map((k) => this.map[k])
        .filter(Boolean);
    },

    pick(prefix) {
      const list = this.getList(prefix);
      if (!list.length) return prefix;
      return list[Math.floor(Math.random() * list.length)];
    }
  };

  global.CopyStore = CopyStore;
})(window);
