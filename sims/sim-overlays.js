(function () {
  const descriptions = {
    "1ParticleMotion.html": {
      title: "电子崩与碰撞电离物理仿真",
      principle: "在均匀电场中，初始电子受电场加速后与气体分子碰撞。当电子获得的能量超过分子电离能时，会产生新的电子和正离子，从而形成电子崩。该过程对应气体放电中最基本的碰撞电离机理。",
      phenomena: [
        "电场增强时，电子速度增大、碰撞更频繁，电子数随时间快速增长。",
        "粒子运动路径逐渐由单一电子演变为分叉扩展的电子崩通道。",
        "若碰撞电离不足，粒子数量增长缓慢，难以形成明显崩发展。",
      ],
    },
    "2ElectronegativeGas.html": {
      title: "电负性气体放电过程仿真",
      principle: "电负性气体容易俘获自由电子形成负离子，从而削弱电子崩的持续发展。仿真展示电子附着、带电粒子迁移及其对放电发展的抑制作用。",
      phenomena: [
        "引入电负性气体后，自由电子数量减少，放电发展速度下降。",
        "负离子增多时，空间电荷分布发生变化，放电更难自持。",
        "在相同外加电场下，击穿趋势通常弱于普通空气间隙。",
      ],
    },
    "3VoltAmpere.html": {
      title: "气体间隙击穿伏安特性仿真",
      principle: "通过改变外加电压，观察气体间隙电流与电压之间的关系，从而体现击穿前后的典型伏安特性变化，分析非自持及自持放电。",
      phenomena: [
        "低压区电流较小，主要表现为背景光电离。",
        "随着电压升高，电流上升加快，开始发生碰撞电离，发生非自持放电。",
        "达到临界条件后，电流突增，对应气隙击穿，发生自持放电。",
      ],
    },
    "4TownsendTheory.html": {
      title: "汤逊理论放电仿真",
      principle: "汤逊理论强调初级电离系数和二次电离过程对自持放电的作用。仿真用电子崩倍增和阴极二次发射来说明自持放电条件。",
      phenomena: [
        "电压提高后，电子崩增长更显著，倍增效应增强。",
        "当二次发射满足条件时，放电可由外部激发转为自持。",
        "在较小 pd 条件下，汤逊理论对辉光放电前期现象解释更直观。",
      ],
    },
    "5GasPressure.html": {
      title: "气压对放电影响仿真",
      principle: "气压会影响粒子平均自由程，从而影响碰撞概率、电离效率与击穿条件。仿真用于观察不同气压下放电发展和击穿趋势的变化。",
      phenomena: [
        "气压升高时，碰撞更频繁，但单次加速距离缩短。",
        "气压过低或过高都可能提高击穿电压，体现巴申曲线特征。",
        "在适中的 pd 条件下，更容易出现明显的放电增强现象。",
      ],
    },
    "6StreamerTheory.html": {
      title: "流注理论放电仿真",
      principle: "流注理论考虑空间电荷与光电离作用，解释较大 pd 条件下快速通道式放电的发展。仿真展示主崩、二次崩及流注头部前进过程。",
      phenomena: [
        "放电由单纯电子崩向通道化发展，形成明显流注头部。",
        "空间电荷作用增强后，前沿电场被畸变并推动流注加速前进。",
        "放电形态更接近实际长间隙或强场条件下的击穿过程。",
      ],
    },
    "7ElectricFieldEffect.html": {
      title: "电场分布及对放电影响仿真",
      principle: "通过比较不同电极结构和场强分布，分析均匀场与不均匀场对起晕、电离和击穿路径的影响。",
      phenomena: [
        "尖端或曲率半径较小的区域更易出现局部场强集中。",
        "不均匀电场中，放电更容易从高场强区起始。",
        "优化电极形状后，电场分布趋于均匀，击穿电压通常提高。",
      ],
    },
    "8DipolePolarization.html": {
      title: "偶极子极化及影响因素仿真",
      principle: "在电场作用下，极性分子取向逐渐有序，形成偶极子极化。仿真反映温度、频率和场强变化对极化程度与响应滞后的影响。",
      phenomena: [
        "电场增强时，分子取向更明显，介质极化增强。",
        "频率升高后，偶极子来不及完全跟随外场变化，极化减弱。",
        "温度变化会影响取向运动能力和极化损耗。",
      ],
    },
    "9BubbleBreakdown.html": {
      title: "含气泡液体的击穿过程仿真",
      principle: "气泡内电场高，气泡先放电，导致气泡增大，最终引起击穿。",
      phenomena: [
        "液体中的微小气泡或气穴在强电场作用下会先发生电离，产生局部放电。",
        "放电使气泡内的温度、压力升高，并促使周围液体汽化，导致气泡扩大或形成新的气泡。",
        "当气泡贯穿电极间隙时，即引发液体介质的完全击穿。",
      ],
    },
    "10ImpurityBreakdown.html": {
      title: "工程液体电介质击穿过程仿真",
      principle: "工程液体中杂质、水分和纤维会形成局部高场或导电微桥，降低绝缘性能。仿真体现杂质含量对击穿发展的影响。",
      phenomena: [
        "杂质特性：纤维具有强吸湿性，其介电常数约 4 到 6，明显高于液体介质约 2.2，且潮湿后电导率大幅上升。",
        "极化与排列：电场作用下，纤维因介电泳力被吸引至高场强区，并沿电场方向定向排列，首尾相接形成细长的杂质桥。",
        "局部电流与发热：杂质桥的电导远高于液体，导致泄漏电流集中流过桥体，产生焦耳热，使桥内水分汽化、纤维局部碳化。",
        "气泡产生与扩展：发热促使周围液体汽化，在桥体附近形成微小气泡。气泡的介电强度极低，先于液体发生电离。",
        "连锁击穿：气泡放电进一步加热液体与纤维，使气泡扩大或串联成气桥；一旦气桥贯通电极间隙，便引发完全击穿。",
      ],
    },
    "11RefractiveReflection.html": {
      title: "电磁波反射与折射仿真",
      principle: "当行波传播到介质分界面时，由于波阻抗变化会发生反射与折射。仿真用于帮助理解线路波过程与边界条件之间的关系。",
      phenomena: [
        "波阻抗差越大，反射越明显。",
        "不同介质中传播速度和幅值变化不同。",
        "入射、反射、透射波共同决定边界点瞬态响应。",
      ],
    },
    "12LightningProcess.html": {
      title: "雷电放电过程仿真",
      principle: "雷电放电经历先导发展、回击及后续通道放电过程。仿真展示云地之间电场建立、先导下行与主放电形成的全过程。",
      phenomena: [
        "先导发展阶段呈现逐步向地发展的分段式放电路径。",
        "回击阶段电流陡升，对应强光和强电磁暂态。",
        "不同雷电参数会改变通道形态和地面过电压响应。",
      ],
    },
    "13GapArrester.html": {
      title: "间隙避雷器工作原理仿真",
      principle: "间隙避雷器在过电压超过间隙放电电压时导通泄放能量，过后再恢复绝缘。仿真体现其削峰和保护设备的基本机理。",
      phenomena: [
        "正常工况下间隙保持绝缘，不影响系统运行。",
        "雷电或操作过电压出现时，间隙被击穿，过电压得到限制。",
        "过电压结束后，装置重新恢复阻断状态。",
      ],
    },
    "14SiCArrester.html": {
      title: "串联间隙阀式避雷器工作原理仿真",
      principle: "阀式避雷器利用串联间隙与非线性阀片配合，在过电压时迅速导通并限制残压。仿真体现其导通、限压和灭弧过程。",
      phenomena: [
        "过电压出现时，间隙先放电，阀片参与分流限压。",
        "残压明显低于无保护工况。",
        "电弧熄灭后装置恢复高阻状态。",
      ],
    },
    "15ZnOArrester.html": {
      title: "无间隙氧化锌避雷器工作原理仿真",
      principle: "氧化锌避雷器依靠 ZnO 阀片强非线性伏安特性直接限制过电压，无需串联间隙。仿真表现其快速响应和低残压特性。",
      phenomena: [
        "正常电压下泄漏电流很小，装置近似绝缘。",
        "过电压来临时导通电流迅速上升并限制端电压。",
        "保护特性优于传统间隙型装置，响应更快。",
      ],
    },
    "16InducedVoltage.html": {
      title: "感应过电压产生机理仿真",
      principle: "雷击线路附近大地时，在空间产生电磁场，在线路上耦合产生过电压。",
      phenomena: [
        "雷云感应，束缚电荷出现：当雷云先导通道充满电荷，且雷击点距线路较远时，线路处于雷云与大地形成的静电场中。在静电场作用下，导线上的自由电子被吸引或排斥，使导线靠近雷云的一侧感应出与雷云电荷极性相反的束缚电荷，而导线另一侧则出现等量的同极性电荷。这些束缚电荷通过线路对地电容被束缚在导线上。",
        "主放电发生，电场突变：当雷云对地发生主放电时，先导通道中的电荷在几十微秒内迅速与大地中和，导致雷云与线路之间的空间电场发生急剧变化，几乎瞬间消失。",
        "束缚电荷释放，形成过电压：电场消失后，导线上原先被束缚的异性电荷不再受电场力作用，变为自由电荷。这些电荷会向导线两端移动，以行波形式传播。这一过程相当于有一个电压波叠加在线路原有的工作电压上，从而在导线上产生幅值可观的感应过电压，其静电分量即来源于此。",
      ],
    },
    "17LightningGroundWire.html": {
      title: "雷击避雷线行波传播及过电压仿真",
      principle: "雷击避雷线后，电流和电压行波沿避雷线传播，并在杆塔处反射后，与入射电压叠加。仿真帮助分析雷击避雷线中的波传播与过电压形成。",
      phenomena: [
        "雷击点附近首先出现过电压，再向两侧传播。",
        "波在杆塔处发生反射，反射波向避雷线档距中央传播，与初始电压叠加。",
        "档距、雷击位置等会影响过电压水平。",
      ],
    },
    "18LightningSubstation.html": {
      title: "变电站侵入波分析及过电压计算仿真",
      principle: "输电线路上的雷电波会侵入变电站设备，并在站内通过避雷器、母线和设备绝缘相互作用。仿真用于观察侵入波受限与保护效果。",
      phenomena: [
        "侵入波向变压器传播。",
        "变压器发生正全反射，反射电压与入射电压叠加。",
        "母线电压增大，达到避雷器动作电压后，避雷器动作，产生 2 倍斜率反射电压，经过 T 时间后传播到变压器。",
        "变电站存在引线时，变压器上电压大于避雷器残压，电压升高与引线长度、侵入波陡度、避雷器残压等有关。",
      ],
    },
    "19CompositeElectricField.html": {
      title: "组合绝缘电场分布仿真",
      principle: "组合绝缘由多种介质串并联构成，各介质介电常数不同，导致电场分配不均。仿真用于分析界面、电极与介质参数变化对场分布的影响。",
      phenomena: [
        "介电常数差异越大，界面附近电场畸变越明显。",
        "结构边缘和尖角位置更易形成局部高场强。",
        "优化层间参数后，整体电场分布更均匀。",
      ],
    },
  };

  const replacements = {
    "Î±": "α",
    "Î²": "β",
    "Î³": "γ",
    "Î´": "δ",
    "Îµ": "ε",
    "Î»": "λ",
    "Î¼": "μ",
    "Î½": "ν",
    "Ï€": "π",
    "Ïƒ": "σ",
    "Ï‰": "ω",
    "Î©": "Ω",
    "â‰¤": "≤",
    "â‰¥": "≥",
    "â‰ˆ": "≈",
    "â‰ ": "≠",
    "âˆž": "∞",
    "Ã—": "×",
    "Ã·": "÷",
    "Â·": "·",
    "Âµ": "μ",
    "Â°": "°",
    "â†’": "→",
    "â†": "←",
    "â†‘": "↑",
    "â†“": "↓",
  };

  function normalizeText(text) {
    return String(text || "").replace(/Î±|Î²|Î³|Î´|Îµ|Î»|Î¼|Î½|Ï€|Ïƒ|Ï‰|Î©|â‰¤|â‰¥|â‰ˆ|â‰ |âˆž|Ã—|Ã·|Â·|Âµ|Â°|â†’|â†|â†‘|â†“/g, (match) => replacements[match] || match);
  }

  function patchCanvasText() {
    if (!window.CanvasRenderingContext2D) return;
    const proto = window.CanvasRenderingContext2D.prototype;
    if (proto.__hvPatched) return;
    const rawFillText = proto.fillText;
    const rawStrokeText = proto.strokeText;
    proto.fillText = function (text, ...rest) {
      return rawFillText.call(this, normalizeText(text), ...rest);
    };
    proto.strokeText = function (text, ...rest) {
      return rawStrokeText.call(this, normalizeText(text), ...rest);
    };
    proto.__hvPatched = true;
  }

  function normalizeDomText() {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        if (!node.parentElement) return NodeFilter.FILTER_REJECT;
        const tagName = node.parentElement.tagName;
        if (["SCRIPT", "STYLE", "TEXTAREA"].includes(tagName)) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      },
    });
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach((node) => {
      const normalized = normalizeText(node.nodeValue);
      if (normalized !== node.nodeValue) node.nodeValue = normalized;
    });
  }

  function renderOverlay() {
    const fileName = (window.location.pathname.split("/").pop() || "").trim();
    const data = descriptions[fileName];
    if (!data || document.getElementById("simOverlayCard")) return;

    const card = document.createElement("aside");
    card.id = "simOverlayCard";
    card.className = "sim-overlay-card";
    card.hidden = false;
    card.innerHTML = `
      <button class="sim-overlay-card__close" type="button" aria-label="关闭说明">×</button>
      <div class="sim-overlay-card__eyebrow">实验说明</div>
      <h3>${data.title}</h3>
      <h4>实验原理</h4>
      <p class="sim-formula">${data.principle}</p>
      <h4>实验现象</h4>
      <ul>${(data.phenomena || []).map((item) => `<li class="sim-formula">${item}</li>`).join("")}</ul>
    `;

    const toggle = document.createElement("button");
    toggle.id = "simOverlayToggle";
    toggle.className = "sim-overlay-toggle";
    toggle.type = "button";
    toggle.textContent = "实验说明";

    toggle.addEventListener("click", () => {
      card.hidden = !card.hidden;
    });
    card.querySelector(".sim-overlay-card__close").addEventListener("click", () => {
      card.hidden = true;
    });

    document.body.appendChild(card);
    document.body.appendChild(toggle);
  }

  patchCanvasText();
  document.addEventListener("DOMContentLoaded", () => {
    normalizeDomText();
    renderOverlay();
  });
})();
