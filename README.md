# IT日本語

面向中文母语 IT 工程师的日语自学网站：商务敬语（🟦）、同事间的です・ます（🟩）、朋友间的タメ口（🟧）。
课程大纲见 [docs/curriculum.md](docs/curriculum.md)。

## 使用

- 直接双击 `index.html` 用浏览器打开即可（推荐 Edge / Chrome，日语朗读效果更好）。
- 也可以在本地起一个服务器预览：

```powershell
powershell -ExecutionPolicy Bypass -File tools/serve.ps1 -Port 8080
```

学习进度、收藏的单词、错题本都保存在浏览器的 localStorage 中。换电脑或清除浏览器数据前，可以在页脚的「备份 / 恢复」（`#/backup`）导出一个 `.json` 备份文件，之后在新的浏览器里导入即可恢复。

## 目录结构

```
index.html            页面入口
css/style.css         样式（浅色 / 深色主题）
js/curriculum.js      课程目录：6 个单元 · 33 课的标题、语体和学习目标
js/lessons/Lxx.js     每一课的具体内容
js/reference.js       速查资料：敬语变换表、邮件・聊天模板、片假名书写规则
js/glossary.js        IT 分类词汇表（10 个分类，约 460 词）
js/app.js             路由、课程页、朗读、练习、错题本、单词本（课程单词・分类词汇表）、闪卡、速查（三语体・敬语・模板・片假名）
docs/curriculum.md    课程大纲
```

## 新增一课

1. 新建 `js/lessons/L05.js`，格式参照 `L01.js`。
2. 在 `index.html` 里 `js/reference.js` 之前加一行 `<script src="js/lessons/L05.js"></script>`。

日语文本用 `{漢字|かんじ}` 标注读音：显示时变成注音，朗读时按假名读，保证读音准确。

每课的数据字段：

| 字段 | 内容 |
|---|---|
| `scene` | 场景导入（支持 `**加粗**` 和换行） |
| `dialogues` | 会话：`{ reg, title, scene, me, cast, lines: [{ s, ja, zh, note }] }` |
| `registers` | 语体对照：`{ zh, biz, polite, casual, note }` |
| `vocab` | 词汇：`{ word, reading, origin, zh, ex: { ja, zh } }` |
| `grammar` | 句型：`{ pattern, zh, explain, table: { head, rows }, examples: [{ reg, ja, zh }] }` |
| `tips` | 现场小贴士：`{ title, body }` |
| `exercises` | 练习：`choice`（选择）、`listen`（听力，带 `say`）、`order`（排序，带 `parts`） |

`reg` 的取值：`biz`（商务）、`polite`（同事）、`casual`（朋友）。

## 补充 IT 词汇表

在 `js/glossary.js` 对应分类的 `words` 里加一行即可：

```
デプロイ | deploy | 部署
脆弱性 | ぜいじゃくせい | 漏洞
```

第二栏写假名时当作读音，写英文时当作原词。和课程单词同名的词会自动链接到那一课，收藏和闪卡记录共用。
