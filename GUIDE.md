# InSe 薄片生长研究动态：公开阅读版

## v5 摄影与玻璃版维护（2026-12-22）

入口是 `index.html`，基础样式位于 `style.css`，第三代重做的覆盖层位于 `glyph.css`，各栏目、检索和论文卡片由 `app.js` 渲染。`visual.js` 管理照片过渡、计数、滚动导航与入场；`glyph.js` 只负责动效预算、掉帧看门狗、翻页预热和 View Transitions / DOM 模糊备选。仓库保持零依赖，可直接发布到 GitHub Pages。

视觉规则：黑白实物摄影承载页面，Geist / Geist Mono 用于西文、数字与数据标签，中文标题使用本地 InSe Display SC 子集。红色只承担少量状态与选择信号。首页是 `optics-laser` 全幅照片，中部为研究主题词带，底部仅保留居中的入口胶囊；不放置跟随指针的透镜或模糊圆盘。论文库页头为规格表式布局，GR / CH 的篇数与占比由 `data.json` 即时计算。筛选年份图使用点阵柱。照片角边不放示意说明小字，标题与导语使用中性的学术表述；数据、证据说明和局限正文保持原貌。

2026-12-22 主页微调：导航栏宽度继续取 `min(100%, 1600px)`，桌面高度由 56px 收至 48px、顶部间距由 12px 收至 8px。七个研究主题词在 `min(100%, 1600px)` 宽度内以 `space-between` 等距分布，左右沿用 64px 站内边距；手机保持单行横向滚动与 26px 间隔。左下标题、副行与右下署名已从 DOM 移除，底部只留居中的「论文库 / 本期精读」玻璃胶囊；为无障碍保留视觉隐藏的 `h1`。构建时无需额外步骤。

动效规则：只动 `transform`、`opacity`、`filter`。翻页由旧页失焦到新页对焦，半径按设备像素封顶；滚动入场为淡入、上移与短暂模糊，照片瓷砖无模糊。连续 6 帧慢于 34ms 时 `glyph.js` 打开 `html.fx-lite`，关闭模糊、照片视差与预热；系统减弱动态效果时同样退化为即时显示。公开站的性能探针使用 `?lite` 对照、`?nowatch` 关闭看门狗、`?filter` 强制 DOM 模糊备选。维护样式时不要恢复已否决的首页透镜，也不要引入外部 CDN、框架、字体或动效库。

### 每周更新

GitHub 的「Actions → 每周发布 InSe 研究动态」在每周五 12:17（北京时间）运行。18:47 补同步一次，用于接收较晚完成的核查。也可从该工作流手动运行。

**已核查论文与周报**从核查站的公开资料读取，并按 DOI、arXiv 标识和题名合入 `data.json`。同步保留本站已有论文、期次和稳定编号，仅发布通过核查的条目。首页期号、资料截至、论文篇数和覆盖年份，与精读、档案、说明及论文导出都以这份数据为准。纯文本阅读页随同一份数据重新生成。

**新论文线索**仍使用 Crossref、arXiv 和必要时的 DataCite 回查近 35 天，单独保存在 `candidates.json`。线索需要核对原文才能收录为论文卡片或计作周报进展。

工作流把三份发布文件一起提交，并逐一从公开站回读校验。已核查数据读取或校验失败时，保留上次发布的资料和核查日期，具体错误可查看 Actions 记录。

### 字体与摄影资源

- Geist 与 Geist Mono 来自随设计提供的字体文件，SIL OFL 许可见 `fonts/LICENSE-geist.txt` 与 `fonts/LICENSE-geist-mono.txt`。
- 两份 InSe Display SC 标题子集由 Noto Sans SC 300/400 生成，其 SIL OFL 许可见 `fonts/LICENSE-noto-sans-sc.txt`。
- INSE 圆点字标由设计文件中的 Doto 字形转绘，许可见 `fonts/LICENSE-doto.txt`。浏览器只使用 SVG 字标。
- 八组黑白照片来自 `网站美术/assets/photos`，文件记录包含裁切、焦点和尺寸。`photos/photos.json` 为清单，`photos/photos.js` 为浏览器读取版本。照片是视觉示意，图片目录未附单独的来源或许可清单。增加素材时，在 `tools/grade-photos.py` 的 `PHOTOS` 中登记裁切与替代文本，把对应 JPG 放在同一源目录并执行 `python tools/grade-photos.py <源图目录>`。脚本会输出 AVIF / WebP 和两份清单。

## 历史版本记录

资料截至：2026-11-13。本部署自动更新尚未连接。

保留研究问题、实验设计、关键机制、性能与测试条件、局限、已核实的复现方法和与既有研究的差异；每张卡片保留原始来源与访问深度。

同行评议论文与预印本分开标记；已发表研究的早期预印本不重复计数。数值必须连同条件阅读，模型迁移率与不同器件的场效应迁移率不可直接排名。

本期无实质新增证据时保留“本期无重大进展”及其检索范围，不能据此断言整个领域没有进展。

- 已发现并核查2026年空间/地面InSe直接对照，不能写成整个InSe领域尚无空间制造证据。
- 该直接对照采用Bridgman块体生长后剥离；本轮检索未核实空间/地面InSe CVD直接对照，不能将块体结论等同CVD薄片结论。
- 2023年Materials Letters地面空间站模拟炉论文 DOI 10.1016/j.matlet.2023.133970 是地面预研：715°C、约30°C/cm、γ相R3m、腐蚀坑密度约10⁴ cm⁻²；它不是微重力实验。来源：https://www.sciencedirect.com/science/article/abs/pii/S0167577X23001556。
- 以上为选择性首轮文献核查，不是穷尽检索，也未据此断言2026-11某周绝无新论文。

本版仅公开阅读及本机收藏，不包含个人账号数据。原 Sites 周更不会自动同步到此部署。


## 2026-11-16 设计改版与维护

采用用户提供的 Opus 设计模板：全宽顶栏、点阵插图、论文库筛选、详情抽屉、三篇对比与手机布局。研究数据未改变，全部插图是艺术示意。

调整页面结构请编辑 index.html；调整颜色、字体、间距和手机布局请编辑 style.css；修改卡片、筛选、对比与展示逻辑请编辑 app.js；更新文献和期次请编辑 data.json。以上四个文件均为直接发布源文件，不需要运行改版归档中的一次性构建程序。可在 GitHub 网页直接修改，也可本地修改后提交，同步后检查 Pages 部署成功。

品牌数字使用内嵌 Doto；中文、英文正文和等宽标签改用系统字体，无字体 CDN 请求。完整字体许可保留供历史版本追溯。收藏沿用原有浏览器存储键，不会因本次改版主动清除。每周手动更新入口仍在本地资料根目录 00_每周手动更新.html，本次没有改变更新任务或接入模型。


## 本地字体许可





Doto
Source: https://raw.githubusercontent.com/google/fonts/main/ofl/doto/OFL.txt

Copyright 2024 The Doto Project Authors (https://github.com/oliverlalan/Doto)

This Font Software is licensed under the SIL Open Font License, Version 1.1.
This license is copied below, and is also available with a FAQ at:
https://openfontlicense.org


-----------------------------------------------------------
SIL OPEN FONT LICENSE Version 1.1 - 26 February 2007
-----------------------------------------------------------

PREAMBLE
The goals of the Open Font License (OFL) are to stimulate worldwide
development of collaborative font projects, to support the font creation
efforts of academic and linguistic communities, and to provide a free and
open framework in which fonts may be shared and improved in partnership
with others.

The OFL allows the licensed fonts to be used, studied, modified and
redistributed freely as long as they are not sold by themselves. The
fonts, including any derivative works, can be bundled, embedded, 
redistributed and/or sold with any software provided that any reserved
names are not used by derivative works. The fonts and derivatives,
however, cannot be released under any other type of license. The
requirement for fonts to remain under this license does not apply
to any document created using the fonts or their derivatives.

DEFINITIONS
"Font Software" refers to the set of files released by the Copyright
Holder(s) under this license and clearly marked as such. This may
include source files, build scripts and documentation.

"Reserved Font Name" refers to any names specified as such after the
copyright statement(s).

"Original Version" refers to the collection of Font Software components as
distributed by the Copyright Holder(s).

"Modified Version" refers to any derivative made by adding to, deleting,
or substituting -- in part or in whole -- any of the components of the
Original Version, by changing formats or by porting the Font Software to a
new environment.

"Author" refers to any designer, engineer, programmer, technical
writer or other person who contributed to the Font Software.

PERMISSION & CONDITIONS
Permission is hereby granted, free of charge, to any person obtaining
a copy of the Font Software, to use, study, copy, merge, embed, modify,
redistribute, and sell modified and unmodified copies of the Font
Software, subject to the following conditions:

1) Neither the Font Software nor any of its individual components,
in Original or Modified Versions, may be sold by itself.

2) Original or Modified Versions of the Font Software may be bundled,
redistributed and/or sold with any software, provided that each copy
contains the above copyright notice and this license. These can be
included either as stand-alone text files, human-readable headers or
in the appropriate machine-readable metadata fields within text or
binary files as long as those fields can be easily viewed by the user.

3) No Modified Version of the Font Software may use the Reserved Font
Name(s) unless explicit written permission is granted by the corresponding
Copyright Holder. This restriction only applies to the primary font name as
presented to the users.

4) The name(s) of the Copyright Holder(s) or the Author(s) of the Font
Software shall not be used to promote, endorse or advertise any
Modified Version, except to acknowledge the contribution(s) of the
Copyright Holder(s) and the Author(s) or with their explicit written
permission.

5) The Font Software, modified or unmodified, in part or in whole,
must be distributed entirely under this license, and must not be
distributed under any other license. The requirement for fonts to
remain under this license does not apply to any document created
using the Font Software.

TERMINATION
This license becomes null and void if any of the above conditions are
not met.

DISCLAIMER
THE FONT SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO ANY WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT
OF COPYRIGHT, PATENT, TRADEMARK, OR OTHER RIGHT. IN NO EVENT SHALL THE
COPYRIGHT HOLDER BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY,
INCLUDING ANY GENERAL, SPECIAL, INDIRECT, INCIDENTAL, OR CONSEQUENTIAL
DAMAGES, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
FROM, OUT OF THE USE OR INABILITY TO USE THE FONT SOFTWARE OR FROM
OTHER DEALINGS IN THE FONT SOFTWARE.


Inter
Source: https://raw.githubusercontent.com/google/fonts/main/ofl/inter/OFL.txt

Copyright 2020 The Inter Project Authors (https://github.com/rsms/inter)

This Font Software is licensed under the SIL Open Font License, Version 1.1.
This license is copied below, and is also available with a FAQ at:
https://scripts.sil.org/OFL


-----------------------------------------------------------
SIL OPEN FONT LICENSE Version 1.1 - 26 February 2007
-----------------------------------------------------------

PREAMBLE
The goals of the Open Font License (OFL) are to stimulate worldwide
development of collaborative font projects, to support the font creation
efforts of academic and linguistic communities, and to provide a free and
open framework in which fonts may be shared and improved in partnership
with others.

The OFL allows the licensed fonts to be used, studied, modified and
redistributed freely as long as they are not sold by themselves. The
fonts, including any derivative works, can be bundled, embedded, 
redistributed and/or sold with any software provided that any reserved
names are not used by derivative works. The fonts and derivatives,
however, cannot be released under any other type of license. The
requirement for fonts to remain under this license does not apply
to any document created using the fonts or their derivatives.

DEFINITIONS
"Font Software" refers to the set of files released by the Copyright
Holder(s) under this license and clearly marked as such. This may
include source files, build scripts and documentation.

"Reserved Font Name" refers to any names specified as such after the
copyright statement(s).

"Original Version" refers to the collection of Font Software components as
distributed by the Copyright Holder(s).

"Modified Version" refers to any derivative made by adding to, deleting,
or substituting -- in part or in whole -- any of the components of the
Original Version, by changing formats or by porting the Font Software to a
new environment.

"Author" refers to any designer, engineer, programmer, technical
writer or other person who contributed to the Font Software.

PERMISSION & CONDITIONS
Permission is hereby granted, free of charge, to any person obtaining
a copy of the Font Software, to use, study, copy, merge, embed, modify,
redistribute, and sell modified and unmodified copies of the Font
Software, subject to the following conditions:

1) Neither the Font Software nor any of its individual components,
in Original or Modified Versions, may be sold by itself.

2) Original or Modified Versions of the Font Software may be bundled,
redistributed and/or sold with any software, provided that each copy
contains the above copyright notice and this license. These can be
included either as stand-alone text files, human-readable headers or
in the appropriate machine-readable metadata fields within text or
binary files as long as those fields can be easily viewed by the user.

3) No Modified Version of the Font Software may use the Reserved Font
Name(s) unless explicit written permission is granted by the corresponding
Copyright Holder. This restriction only applies to the primary font name as
presented to the users.

4) The name(s) of the Copyright Holder(s) or the Author(s) of the Font
Software shall not be used to promote, endorse or advertise any
Modified Version, except to acknowledge the contribution(s) of the
Copyright Holder(s) and the Author(s) or with their explicit written
permission.

5) The Font Software, modified or unmodified, in part or in whole,
must be distributed entirely under this license, and must not be
distributed under any other license. The requirement for fonts to
remain under this license does not apply to any document created
using the Font Software.

TERMINATION
This license becomes null and void if any of the above conditions are
not met.

DISCLAIMER
THE FONT SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO ANY WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT
OF COPYRIGHT, PATENT, TRADEMARK, OR OTHER RIGHT. IN NO EVENT SHALL THE
COPYRIGHT HOLDER BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY,
INCLUDING ANY GENERAL, SPECIAL, INDIRECT, INCIDENTAL, OR CONSEQUENTIAL
DAMAGES, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
FROM, OUT OF THE USE OR INABILITY TO USE THE FONT SOFTWARE OR FROM
OTHER DEALINGS IN THE FONT SOFTWARE.


JetBrains Mono
Source: https://raw.githubusercontent.com/google/fonts/main/ofl/jetbrainsmono/OFL.txt

Copyright 2020 The JetBrains Mono Project Authors (https://github.com/JetBrains/JetBrainsMono)

This Font Software is licensed under the SIL Open Font License, Version 1.1.

This license is copied below, and is also available with a FAQ at: https://scripts.sil.org/OFL


-----------------------------------------------------------
SIL OPEN FONT LICENSE Version 1.1 - 26 February 2007
-----------------------------------------------------------

PREAMBLE
The goals of the Open Font License (OFL) are to stimulate worldwide
development of collaborative font projects, to support the font creation
efforts of academic and linguistic communities, and to provide a free and
open framework in which fonts may be shared and improved in partnership
with others.

The OFL allows the licensed fonts to be used, studied, modified and
redistributed freely as long as they are not sold by themselves. The
fonts, including any derivative works, can be bundled, embedded,
redistributed and/or sold with any software provided that any reserved
names are not used by derivative works. The fonts and derivatives,
however, cannot be released under any other type of license. The
requirement for fonts to remain under this license does not apply
to any document created using the fonts or their derivatives.

DEFINITIONS
"Font Software" refers to the set of files released by the Copyright
Holder(s) under this license and clearly marked as such. This may
include source files, build scripts and documentation.

"Reserved Font Name" refers to any names specified as such after the
copyright statement(s).

"Original Version" refers to the collection of Font Software components as
distributed by the Copyright Holder(s).

"Modified Version" refers to any derivative made by adding to, deleting,
or substituting -- in part or in whole -- any of the components of the
Original Version, by changing formats or by porting the Font Software to a
new environment.

"Author" refers to any designer, engineer, programmer, technical
writer or other person who contributed to the Font Software.

PERMISSION & CONDITIONS
Permission is hereby granted, free of charge, to any person obtaining
a copy of the Font Software, to use, study, copy, merge, embed, modify,
redistribute, and sell modified and unmodified copies of the Font
Software, subject to the following conditions:

1) Neither the Font Software nor any of its individual components,
in Original or Modified Versions, may be sold by itself.

2) Original or Modified Versions of the Font Software may be bundled,
redistributed and/or sold with any software, provided that each copy
contains the above copyright notice and this license. These can be
included either as stand-alone text files, human-readable headers or
in the appropriate machine-readable metadata fields within text or
binary files as long as those fields can be easily viewed by the user.

3) No Modified Version of the Font Software may use the Reserved Font
Name(s) unless explicit written permission is granted by the corresponding
Copyright Holder. This restriction only applies to the primary font name as
presented to the users.

4) The name(s) of the Copyright Holder(s) or the Author(s) of the Font
Software shall not be used to promote, endorse or advertise any
Modified Version, except to acknowledge the contribution(s) of the
Copyright Holder(s) and the Author(s) or with their explicit written
permission.

5) The Font Software, modified or unmodified, in part or in whole,
must be distributed entirely under this license, and must not be
distributed under any other license. The requirement for fonts to
remain under this license does not apply to any document created
using the Font Software.

TERMINATION
This license becomes null and void if any of the above conditions are
not met.

DISCLAIMER
THE FONT SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO ANY WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT
OF COPYRIGHT, PATENT, TRADEMARK, OR OTHER RIGHT. IN NO EVENT SHALL THE
COPYRIGHT HOLDER BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY,
INCLUDING ANY GENERAL, SPECIAL, INDIRECT, INCIDENTAL, OR CONSEQUENTIAL
DAMAGES, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
FROM, OUT OF THE USE OR INABILITY TO USE THE FONT SOFTWARE OR FROM
OTHER DEALINGS IN THE FONT SOFTWARE.


Noto Sans SC
Source: https://raw.githubusercontent.com/google/fonts/main/ofl/notosanssc/OFL.txt

Copyright 2014-2021 Adobe (http://www.adobe.com/), with Reserved Font Name 'Source'

This Font Software is licensed under the SIL Open Font License, Version 1.1.
This license is copied below, and is also available with a FAQ at:
https://scripts.sil.org/OFL


-----------------------------------------------------------
SIL OPEN FONT LICENSE Version 1.1 - 26 February 2007
-----------------------------------------------------------

PREAMBLE
The goals of the Open Font License (OFL) are to stimulate worldwide
development of collaborative font projects, to support the font creation
efforts of academic and linguistic communities, and to provide a free and
open framework in which fonts may be shared and improved in partnership
with others.

The OFL allows the licensed fonts to be used, studied, modified and
redistributed freely as long as they are not sold by themselves. The
fonts, including any derivative works, can be bundled, embedded, 
redistributed and/or sold with any software provided that any reserved
names are not used by derivative works. The fonts and derivatives,
however, cannot be released under any other type of license. The
requirement for fonts to remain under this license does not apply
to any document created using the fonts or their derivatives.

DEFINITIONS
"Font Software" refers to the set of files released by the Copyright
Holder(s) under this license and clearly marked as such. This may
include source files, build scripts and documentation.

"Reserved Font Name" refers to any names specified as such after the
copyright statement(s).

"Original Version" refers to the collection of Font Software components as
distributed by the Copyright Holder(s).

"Modified Version" refers to any derivative made by adding to, deleting,
or substituting -- in part or in whole -- any of the components of the
Original Version, by changing formats or by porting the Font Software to a
new environment.

"Author" refers to any designer, engineer, programmer, technical
writer or other person who contributed to the Font Software.

PERMISSION & CONDITIONS
Permission is hereby granted, free of charge, to any person obtaining
a copy of the Font Software, to use, study, copy, merge, embed, modify,
redistribute, and sell modified and unmodified copies of the Font
Software, subject to the following conditions:

1) Neither the Font Software nor any of its individual components,
in Original or Modified Versions, may be sold by itself.

2) Original or Modified Versions of the Font Software may be bundled,
redistributed and/or sold with any software, provided that each copy
contains the above copyright notice and this license. These can be
included either as stand-alone text files, human-readable headers or
in the appropriate machine-readable metadata fields within text or
binary files as long as those fields can be easily viewed by the user.

3) No Modified Version of the Font Software may use the Reserved Font
Name(s) unless explicit written permission is granted by the corresponding
Copyright Holder. This restriction only applies to the primary font name as
presented to the users.

4) The name(s) of the Copyright Holder(s) or the Author(s) of the Font
Software shall not be used to promote, endorse or advertise any
Modified Version, except to acknowledge the contribution(s) of the
Copyright Holder(s) and the Author(s) or with their explicit written
permission.

5) The Font Software, modified or unmodified, in part or in whole,
must be distributed entirely under this license, and must not be
distributed under any other license. The requirement for fonts to
remain under this license does not apply to any document created
using the Font Software.

TERMINATION
This license becomes null and void if any of the above conditions are
not met.

DISCLAIMER
THE FONT SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO ANY WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT
OF COPYRIGHT, PATENT, TRADEMARK, OR OTHER RIGHT. IN NO EVENT SHALL THE
COPYRIGHT HOLDER BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY,
INCLUDING ANY GENERAL, SPECIAL, INDIRECT, INCIDENTAL, OR CONSEQUENTIAL
DAMAGES, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
FROM, OUT OF THE USE OR INABILITY TO USE THE FONT SOFTWARE OR FROM
OTHER DEALINGS IN THE FONT SOFTWARE.


## 2026-11-16 轻量化优化

点阵插图改为静态 Canvas，一幅图只保留一个绘制元素。首屏以外的插图接近可见区域时才绘制；移除 ResizeObserver 批量重绘和逐圆点动画。画布尺寸设上限，插图缓存最多 8 项。正文改用系统字体，仅保留 Doto 品牌字体；取消抽屉底栏模糊及全页平滑滚动。论文数据、筛选、收藏与更新规则保持不变。

资源版本号为 lite-20261116-1。修改 app.js 或 style.css 后，请继续更新 index.html 两处版本号。不同系统的正文字形可能略有差别。

## 2026-11-16 点阵动效与 Nothing 风格调整

点阵仍画在每幅插图一个 Canvas 上，圆点数据存在数组里，不生成 DOM。动效只在运动期间重绘，静止后停止：

- 插图出现时每个圆点各自放大浮现，带交错延迟。
- 鼠标悬停或键盘聚焦卡片（论文库卡片、主题卡片、收藏卡片；精读大卡片不翻转）时，插图圆点从指针位置开始逐点黑白翻转，瓷砖底色同步反转；加入对比的卡片保持反色。
- 首页和「追踪说明」页的主视觉有慢速扫描光和鼠标放大镜，只重绘光束和指针附近的格子，离开屏幕时暂停。
- 全页背景是一层固定的稀疏点阵（约 200 个点），载入时逐点出现，鼠标附近的点会放大。
- 页头 INSE 标志改为真实圆点，载入时逐点弹出，悬停时波动。
- Doto 数字进入视口时做一次翻牌式跳动；内容区块进入视口时淡入上移一次。

开启系统「减少动态效果」后，以上动画全部关闭。

样式参考 Nothing 官网：浅灰底色、悬浮圆角导航条、常规字重标题、10px 圆角瓷砖、方角按钮。去掉了页脚超大 INSE 和精读卡上的大编号，各页的期号、篇数大字缩小为普通数字。所有改动追加在 style.css 末尾的「Nothing-style refinement」段落。论文数据、筛选、收藏、对比与导出逻辑未改。

## 2026-12-22 v5 第三代重做：摄影、玻璃与对焦

采用 `网站美术\v5-第三代重做` 的 Opus 设计。该版替代未发布的 v4 透镜尝试：移除跟随鼠标的圆盘，改用 `optics-laser` 全幅暗色照片、七项主题词带和全宽三栏玻璃导航；论文库新增可随 `data.json` 更新的 GR / CH 规格表页头；统计条、点阵年份柱与深色玻璃控件延续 Nothing OS 的视觉语言。页面标题改为中性描述，照片与封面角标小字删除；论文摘要、核查信息、证据符号、数据条件、局限与差异等研究正文没有改写。

`glyph.css` 只做 v5 覆盖，旧版基础样式仍保留在 `style.css` 便于回溯。`glyph.js` 与 `visual.js` 配合：View Transitions 将旧页从清晰渐进模糊到 11 CSS px，同时把新页从模糊对焦到清晰；不支持或强制 `?filter` 时对实际 `#mainContent` 做相同模糊，`?lite` 与减弱动态效果退化为透明度切换。翻页前两次不纳入看门狗，预热采用一次不可见、可被输入取消的过渡。新照片或自动线索仍分别来自本地 `photos/`、`data.json` 与 `candidates.json`，浏览时不调用模型。

### 发布后维护

1. 修改 `data.json` 中的题名、期次或界面标题后，运行 `python tools/subset-cjk.py --data data.json --strings tools/display-strings.txt --out fonts --source C:/Windows/Fonts/NotoSansSC-VF.ttf`（或让脚本使用已缓存的 Noto Sans SC 源字体）。脚本会输出两份约 44KB 的本地子集与 SHA-256 清单；缺字时发布会失败，应补入 `tools/display-strings.txt`。不要手工用系统字体替代线上字体。
2. 新增或更换照片时，把源图登记到 `tools/grade-photos.py` 的 `PHOTOS`，运行 `python tools/grade-photos.py <源图目录>`，生成 640 / 1280 / 1920 的 AVIF、WebP、亮度占位数据与 `photos.json` / `photos.js`。页面通过 `INSE_photoFor` 稳定映射；首页 `optics-laser` 是装饰性示意摄影，不应当作论文原图或实测数据。
3. 资源更新后同步修改 `index.html` 中 `style.css`、`glyph.css`、`visual.js`、`glyph.js`、`app.js` 的版本查询参数。新增选择器优先写入 `glyph.css`，不要破坏 `app.js` 中 `inse-favorites` 键、筛选 URL 参数、论文卡片条件与证据字段。
4. 字体来自 Geist / Geist Mono 的 SIL OFL 文件；中文标题子集由 Noto Sans SC 300 / 400 生成，其许可与来源说明在 `fonts/LICENSE-*.txt`。INSE 圆点字标使用本地 SVG。`devices/` 复用同一品牌字标和字体但独自维护，不在主站视觉覆盖层的作用范围内。

资源版本号现为 nothing-20261116-3。
