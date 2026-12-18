// This desk has its own issue sequence. The two source abstracts were checked separately.
const deviceIssue = {
  number: '01', start: '2026-12-12', end: '2026-12-18', checked: '2026-12-18',
  coverage: 'partial',
  headline: '要判断是不是 CFET，先看器件剖面',
  finding: 'InSe 实验通过改变沟道极性做出了互补逻辑门。IEDM 作者则报告了上下堆叠、共用栅极的 p 型和 n 型晶体管。判断一项工作是否展示了 CFET，要看器件剖面，单凭逻辑门的输出还不够。',
  studies: [
    {
      topic: 'CFET', label: '会议报告', source: 'N. Yang 等 · IEDM 2026 · 6-1',
      date: '2026-12-14', kind: '会议日程',
      title: '两只晶体管如何共用一个栅极',
      publication: '官方会议摘要', evidence: '实验（作者报告）', depth: '已核议程摘要，全文待核',
      structure: '作者把 p 型和 n 型场效应晶体管上下堆叠，由同一栅极控制，构成互补场效应晶体管（CFET）。摘要未说明哪一层在上，也未给出 n 型沟道材料。',
      mechanism: '栅压改变两只管子的导通状态。作者将亚阈值逻辑运行归因于两管电学特性的匹配。亚阈值指栅压尚未达到通常的开启阈值时，沟道仍有电流流过。',
      metrics: [
        ['单层 WSe₂ pFET', [
          ['接触电阻 Rc', '≈120 Ω·μm', '按宽度归一，提取方法及偏压待核'],
          ['导通电流 Ion', '≈1.25 mA/μm', '漏源电压 VDS = −1 V，栅压待核']
        ]],
        ['堆叠 CFET 逻辑电路', [
          ['静态功耗', '21 pW', '电源电压 VDD = 0.75 V'],
          ['最大电压增益', '42.5 V/V', '对应电源电压待核'],
          ['静态噪声容限', '≈90%', 'VDD = 1.0 V，归一化基准待核']
        ]]
      ],
      manufacturing: '用化学气相沉积（CVD）生长单层 WSe₂，优化 p 型器件工艺后再集成共栅结构。接触金属、层间对准方法及热预算待核。',
      limit: '接触电阻只对应单管。摘要中的 28 nm 不能直接当作实测栅长，良率与批次分布也待核。',
      links: [['IEDM 官方议程 · PDF 第 29 页', 'https://ieee-iedm.org/wp-content/uploads/2026/11/2026_IEDM_Program_v3.pdf#page=29']]
    },
    {
      topic: 'MOSFET', label: '历史背景', source: 'Z. Cheng 等 · Nano Letters',
      date: '2025-08-25', kind: '在线发表',
      title: '用 InSe 的可逆极性做互补逻辑',
      publication: '同行评议期刊论文', evidence: '实验 + 理论计算', depth: '已核 PubMed 摘要，全文待核',
      structure: '同一种层状 InSe 可分别形成 n 型与 p 型沟道。作者制成了反相器、与非门（NAND）和或非门（NOR）。摘要没有展示垂直堆叠 CFET。',
      mechanism: '电学、光谱和显微分析支持氧进入和离开层间的解释。密度泛函理论（DFT）计算显示，插入的氧在价带顶上方引入电子态，作者据此解释 p 型导电。',
      metrics: [
        ['互补逻辑门', [['反相器增益', '待核', '摘要未报告供电电压或增益曲线']]],
        ['同文的 InSe p–n 同质结', [
          ['正反向电流比', '>10⁶', '正、反向测试偏压待核'],
          ['比探测率', '>10¹² Jones', '自供电探测，波长与噪声条件待核']
        ]]
      ],
      manufacturing: '作者使用紫外臭氧氧化与热退火，使沟道在 n 型和 p 型之间可逆转换。处理时间、退火温度与气氛待核。',
      limit: '同质结的整流和探测数据不能用来评价逻辑门。这里按沟道调控主题归入新一代 MOSFET 背景，具体栅介质结构待核。',
      links: [['PubMed 摘要', 'https://pubmed.ncbi.nlm.nih.gov/40853560/'], ['论文 DOI', 'https://doi.org/10.1021/acs.nanolett.5c03444']]
    }
  ]
};