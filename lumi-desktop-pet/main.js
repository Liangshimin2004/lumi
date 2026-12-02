const { app, BrowserWindow, ipcMain, screen, net, dialog, shell, clipboard } = require('electron')
const path = require('path')
const fs = require('fs')
const mammoth = require('mammoth')
const { Document, Packer, Paragraph, TextRun, HeadingLevel } = require('docx')

let win = null
let cursorInterval = null

const STORE_FILE = () => path.join(app.getPath('userData'), 'store.json')
const CONFIG_FILE = () => path.join(app.getPath('userData'), 'config.json')

function readJson(file, fallback) {
  try {
    if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf-8'))
  } catch (e) { /* ignore */ }
  return fallback
}
function writeJson(file, data) {
  try { fs.writeFileSync(file, JSON.stringify(data, null, 2), 'utf-8') } catch (e) { /* ignore */ }
}

// ---------- 多模型配置：用途标签 + 自动路由 ----------
function guessModelType(model) {
  return /(^|[^a-z])(v|vl|vision)([^a-z]|$)/i.test(model || '') ? 'vision' : 'text'
}
function rolesFromType(type) {
  if (type === 'draw') return ['draw']
  if (type === 'vision') return ['vision', 'chat']
  if (type === 'doc') return ['doc', 'chat']
  return ['chat']
}
function providerRoles(p) {
  if (Array.isArray(p.roles) && p.roles.length) return p.roles
  return rolesFromType(p.type)
}
function normalizeProvider(p) {
  if (!Array.isArray(p.roles) || !p.roles.length) p.roles = rolesFromType(p.type)
  p.type = p.roles[0]
  return p
}
function normalizeConfig(cfg) {
  cfg = cfg || {}
  if (!Array.isArray(cfg.providers)) {
    const providers = []
    if (cfg.apiKey || cfg.baseUrl || cfg.model) {
      providers.push({
        id: 'p_' + Date.now(),
        name: (cfg.model && cfg.model.slice(0, 20)) || '我的模型',
        baseUrl: cfg.baseUrl || '',
        apiKey: cfg.apiKey || '',
        model: cfg.model || '',
        type: guessModelType(cfg.model)
      })
    }
    cfg.providers = providers
    if (providers.length) cfg.activeProviderId = providers[0].id
    delete cfg.baseUrl; delete cfg.apiKey; delete cfg.model
  }
  cfg.providers = cfg.providers.filter(Boolean).map(normalizeProvider)
  if (!cfg.activeProviderId && cfg.providers.length) cfg.activeProviderId = cfg.providers[0].id
  if (typeof cfg.autoRoute !== 'boolean') cfg.autoRoute = true
  if (typeof cfg.petName !== 'string') cfg.petName = 'Lumi'
  return cfg
}
function getConfig() {
  return normalizeConfig(readJson(CONFIG_FILE(), { petName: 'Lumi', providers: [], activeProviderId: null }))
}
// 按任务类型选模型：chat / vision / draw / doc
function getProviderFor(role) {
  const cfg = getConfig()
  const ps = cfg.providers || []
  if (!ps.length) return null
  const has = (p, r) => providerRoles(p).includes(r)
  const active = ps.find(p => p.id === cfg.activeProviderId)
  if (!cfg.autoRoute) return active || ps[0]
  if (role === 'chat') {
    // 优先用户手动选中的聊天模型；若它没有聊天能力，再自动挑一个
    if (active && has(active, 'chat')) return active
    return ps.find(p => has(p, 'chat')) || ps.find(p => has(p, 'vision')) || ps[0]
  }
  if (role === 'vision') return ps.find(p => has(p, 'vision')) || ps.find(p => has(p, 'chat')) || null
  if (role === 'draw') return ps.find(p => has(p, 'draw')) || null
  if (role === 'doc') return ps.find(p => has(p, 'doc')) || ps.find(p => has(p, 'chat')) || null
  return active || ps[0]
}

// ---------- 翻译相关 ----------
const LANGS = {
  zh: { name: '中文', prompt: '简体中文' },
  en: { name: '英文', prompt: 'English' },
  ja: { name: '日文', prompt: '日本語' },
  ko: { name: '韩文', prompt: '한국어' }
}
function splitChunks(text, maxChars) {
  const paras = text.split(/\n{2,}/).map(s => s.trim()).filter(Boolean)
  const chunks = []
  let cur = ''
  for (const p of paras) {
    const pieces = p.length > maxChars ? (p.match(/.{1,800}/g) || [p]) : [p]
    for (const piece of pieces) {
      if (cur && (cur + '\n\n' + piece).length > maxChars) { chunks.push(cur); cur = piece }
      else cur = cur ? cur + '\n\n' + piece : piece
    }
  }
  if (cur) chunks.push(cur)
  return chunks.length ? chunks : [text]
}
function buildTranslatePrompt(src, target) {
  return `你是专业翻译。请把下面这段文字翻译成${target}。
要求：
1. 只输出译文，不要解释，不要加引号，不要加"译文："等任何前缀或后缀。
2. 保留原文的段落结构，段落之间用空行分隔。
3. 术语准确，语句通顺自然，符合${target}的表达习惯。

原文：
${src}`
}
function buildReviewPrompt(translated) {
  return `下面是一篇分段落翻译好的译文。请你通读全文，检查：
1. 前后段落是否衔接流畅，有没有断裂或突兀；
2. 术语、人名、地名、专有名词是否前后一致；
3. 有没有明显的翻译腔或不通顺的句子。
如果发现问题，请直接输出修正后的完整译文（保持原有段落结构，段落间空行分隔）；如果译文已经很好，请原样输出。
只输出译文正文，不要解释，不要加任何前缀。

译文：
${translated}`
}
// 用 pdfjs 提取 PDF 文本（比 pdf-parse 内置的旧版 pdf.js 兼容性更好）
async function extractPdfText(buf) {
  const pdfjs = require('pdfjs-dist/legacy/build/pdf.js')
  const pdfRoot = path.dirname(require.resolve('pdfjs-dist/package.json'))
  const doc = await pdfjs.getDocument({
    data: new Uint8Array(buf),
    useSystemFonts: true,
    isEvalSupported: false,
    cMapUrl: path.join(pdfRoot, 'cmaps') + path.sep,
    cMapPacked: true,
    standardFontDataUrl: path.join(pdfRoot, 'standard_fonts') + path.sep
  }).promise
  const pages = []
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i)
    const tc = await page.getTextContent()
    pages.push(tc.items.map(it => it.str + (it.hasEOL ? '\n' : '')).join(''))
  }
  await doc.destroy()
  return pages.join('\n\n')
}

async function buildDocx(text) {
  const lines = text.split('\n')
  const children = lines.map(line => new Paragraph({ children: [new TextRun(line || '')] }))
  const doc = new Document({ sections: [{ children }] })
  return await Packer.toBuffer(doc)
}

// 把 Markdown 正文转成 Word（支持 # 标题、- 列表、> 引用，去掉行内标记）
function stripInlineMd(s) {
  return String(s || '')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[(.*?)\]\(.*?\)/g, '$1')
}
async function buildDocxFromMarkdown(md) {
  const children = []
  const heads = [HeadingLevel.HEADING_1, HeadingLevel.HEADING_2, HeadingLevel.HEADING_3, HeadingLevel.HEADING_4]
  for (const raw of String(md || '').split('\n')) {
    const t = raw.trim()
    if (!t) { children.push(new Paragraph({ children: [new TextRun('')] })); continue }
    const h = t.match(/^(#{1,4})\s+(.*)$/)
    if (h) {
      children.push(new Paragraph({ heading: heads[h[1].length - 1], children: [new TextRun(stripInlineMd(h[2]))] }))
      continue
    }
    if (/^[-*+]\s+/.test(t)) {
      children.push(new Paragraph({ bullet: { level: 0 }, children: [new TextRun(stripInlineMd(t.replace(/^[-*+]\s+/, '')))] }))
      continue
    }
    if (/^>\s?/.test(t)) {
      children.push(new Paragraph({ indent: { left: 360 }, children: [new TextRun({ text: stripInlineMd(t.replace(/^>\s?/, '')), italics: true })] }))
      continue
    }
    children.push(new Paragraph({ children: [new TextRun(stripInlineMd(t))] }))
  }
  const doc = new Document({ sections: [{ children }] })
  return await Packer.toBuffer(doc)
}

function createWindow() {
  const display = screen.getPrimaryDisplay()
  const { width, height } = display.workAreaSize
  const W = 260, H = 360

  win = new BrowserWindow({
    width: W, height: H,
    x: Math.floor((width - W) / 2),
    y: height - H - 40,
    frame: false,
    transparent: true,
    resizable: false,
    movable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    hasShadow: false,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  })
  win.setAlwaysOnTop(true, 'screen-saver')
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
  win.loadFile('src/index.html')
  win.once('ready-to-show', () => {
    win.show()
    // 默认点击穿透（透明区域不挡桌面操作）
    win.setIgnoreMouseEvents(true, { forward: true })
    // 定时把全局鼠标位置推给渲染进程，用于"跟随鼠标"
    cursorInterval = setInterval(() => {
      const p = screen.getCursorScreenPoint()
      if (win && !win.isDestroyed()) win.webContents.send('cursor', p)
    }, 60)
  })
}

// ---------- IPC ----------
ipcMain.on('set-ignore-mouse-events', (e, ignore) => {
  if (win && !win.isDestroyed()) win.setIgnoreMouseEvents(ignore, { forward: true })
})

ipcMain.on('drag-window', (e, dx, dy) => {
  if (!win || win.isDestroyed()) return
  const [x, y] = win.getPosition()
  win.setPosition(x + dx, y + dy)
})

ipcMain.on('move-window-to', (e, x, y) => {
  if (win && !win.isDestroyed()) win.setPosition(Math.round(x), Math.round(y))
})
ipcMain.on('move-window-by', (e, dx, dy) => {
  if (!win || win.isDestroyed()) return
  const [x, y] = win.getPosition()
  win.setPosition(x + Math.round(dx), y + Math.round(dy))
})
ipcMain.handle('get-screen', () => {
  const d = screen.getPrimaryDisplay()
  return { workArea: d.workArea, size: d.size }
})
ipcMain.handle('get-window-pos', () => (win && !win.isDestroyed()) ? win.getPosition() : [0, 0])
// 固定侧栏时扩展窗口；自动夹取到当前屏幕可用区域，避免跑出屏幕
ipcMain.handle('win:set-size', (e, payload) => {
  if (!win || win.isDestroyed()) return { ok: false }
  try {
    const b = win.getBounds()
    const area = screen.getPrimaryDisplay().workArea
    const width = Math.max(220, Math.min(Math.round(Number(payload && payload.width) || b.width), area.width - 8))
    const height = Math.max(160, Math.min(Math.round(Number(payload && payload.height) || b.height), area.height - 8))
    const x = Math.min(Math.max(b.x, area.x), area.x + area.width - width)
    const y = Math.min(Math.max(b.y, area.y), area.y + area.height - height)
    // 窗口本身禁止用户拉伸；这里临时放开，保证 Windows 上 setBounds 能改尺寸
    const wasResizable = win.isResizable()
    if (!wasResizable) win.setResizable(true)
    win.setBounds({ x, y, width, height })
    if (!wasResizable) win.setResizable(false)
    return { ok: true, width, height }
  } catch (err) {
    return { ok: false, error: String(err && err.message ? err.message : err) }
  }
})
ipcMain.on('app-quit', () => app.quit())

ipcMain.handle('store:get', () => readJson(STORE_FILE(), { affection: 0, lastFeed: 0, lastPat: 0, unlocked: false }))
ipcMain.handle('store:set', (e, data) => { writeJson(STORE_FILE(), data); return true })

ipcMain.handle('config:get', () => normalizeConfig(readJson(CONFIG_FILE(), {
  petName: 'Lumi', providers: [], activeProviderId: null
})))
ipcMain.handle('config:set', (e, cfg) => { writeJson(CONFIG_FILE(), normalizeConfig(cfg)); return true })

// AI 对话：OpenAI 兼容接口（用 electron 的 net 模块，兼容旧版 Node，且自动走系统代理）
function detectChatRole(messages) {
  for (const m of messages || []) {
    if (Array.isArray(m.content) && m.content.some(c => c && c.type === 'image_url')) return 'vision'
  }
  return 'chat'
}
function aiChat(messages, opts = {}) {
  return new Promise((resolve) => {
    const role = opts.role || detectChatRole(messages)
    const provider = opts.provider || getProviderFor(role)
    if (!provider) {
      const hint = role === 'vision'
        ? '还没有配置看图模型，点头顶 ⚙️ 给一个模型勾上「看图」吧'
        : '还没有配置模型，点头顶 ⚙️ 添加一个吧'
      return resolve({ ok: false, error: hint })
    }
    if (!provider.apiKey) return resolve({ ok: false, error: `模型「${provider.name}」还没填 API Key` })
    const base = (provider.baseUrl || '').replace(/\/$/, '')
    if (!base) return resolve({ ok: false, error: `模型「${provider.name}」还没填 Base URL` })
    const url = `${base}/chat/completions`
    const body = JSON.stringify({
      model: provider.model,
      messages,
      temperature: opts.temperature != null ? opts.temperature : 0.9,
      max_tokens: opts.maxTokens || 300
    })
    const req = net.request({ method: 'POST', url })
    req.setHeader('Content-Type', 'application/json')
    req.setHeader('Authorization', `Bearer ${provider.apiKey}`)
    let raw = ''
    req.on('response', (res) => {
      res.on('data', (chunk) => { raw += chunk.toString() })
      res.on('end', () => {
        try {
          const data = JSON.parse(raw)
          if (res.statusCode >= 400) {
            return resolve({ ok: false, error: (data.error && data.error.message) || ('HTTP ' + res.statusCode) })
          }
          const text = (data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content) || ''
          resolve({ ok: true, text, provider: provider.name, providerId: provider.id, role })
        } catch (e) {
          resolve({ ok: false, error: '响应解析失败: ' + raw.slice(0, 100) })
        }
      })
    })
    req.on('error', (err) => resolve({ ok: false, error: String(err && err.message ? err.message : err) }))
    req.write(body)
    req.end()
  })
}
ipcMain.handle('ai:chat', (e, messages, opts) => aiChat(messages, { role: opts && opts.role }))

// ---------- 画画：调图像生成接口，返回 base64 dataUrl ----------
function downloadToBase64(url) {
  return new Promise((resolve, reject) => {
    const req = net.request({ method: 'GET', url })
    const chunks = []
    let mime = 'image/png'
    req.on('response', (res) => {
      if (res.statusCode >= 400) return reject(new Error('HTTP ' + res.statusCode))
      const ct = res.headers['content-type']
      mime = (Array.isArray(ct) ? ct[0] : ct || 'image/png').toString().split(';')[0].trim() || 'image/png'
      res.on('data', (c) => chunks.push(c))
      res.on('end', () => resolve({ ok: true, dataUrl: `data:${mime};base64,` + Buffer.concat(chunks).toString('base64') }))
    })
    req.on('error', reject)
    req.end()
  })
}
function aiDraw(prompt, opts = {}) {
  return new Promise((resolve) => {
    const provider = opts.provider || getProviderFor('draw')
    if (!provider) return resolve({ ok: false, error: '还没有配置画图模型，点头顶 ⚙️ 添加一个模型并勾上「画图」用途吧（如智谱 glm-image）' })
    if (!provider.apiKey) return resolve({ ok: false, error: `模型「${provider.name}」还没填 API Key` })
    const base = (provider.baseUrl || '').replace(/\/$/, '')
    if (!base) return resolve({ ok: false, error: `模型「${provider.name}」还没填 Base URL` })
    const url = `${base}/images/generations`
    const body = JSON.stringify({ model: provider.model, prompt: (prompt || '').slice(0, 1000), size: opts.size || '1024x1024' })
    const req = net.request({ method: 'POST', url })
    req.setHeader('Content-Type', 'application/json')
    req.setHeader('Authorization', `Bearer ${provider.apiKey}`)
    let raw = ''
    req.on('response', (res) => {
      res.on('data', (c) => { raw += c.toString() })
      res.on('end', () => {
        try {
          const data = JSON.parse(raw)
          if (res.statusCode >= 400) return resolve({ ok: false, error: (data.error && data.error.message) || ('HTTP ' + res.statusCode) })
          const item = data.data && data.data[0]
          if (!item) return resolve({ ok: false, error: '画图接口没返回图片: ' + raw.slice(0, 120) })
          if (item.b64_json) return resolve({ ok: true, dataUrl: 'data:image/png;base64,' + item.b64_json })
          if (item.url) {
            downloadToBase64(item.url).then(r => resolve(r)).catch(e => resolve({ ok: false, error: '下载图片失败: ' + e.message }))
            return
          }
          resolve({ ok: false, error: '画图返回格式异常: ' + raw.slice(0, 120) })
        } catch (e) {
          resolve({ ok: false, error: '响应解析失败: ' + raw.slice(0, 100) })
        }
      })
    })
    req.on('error', (err) => resolve({ ok: false, error: String(err && err.message ? err.message : err) }))
    req.write(body); req.end()
  })
}
ipcMain.handle('ai:draw', (e, prompt) => aiDraw(prompt))

// ---------- 长期记忆：自动抽取关于主人的信息 ----------
const MEMORY_FILE = () => path.join(app.getPath('userData'), 'memory.json')
function readMemory() { return readJson(MEMORY_FILE(), { facts: [], updatedAt: 0 }) }
function writeMemory(m) { writeJson(MEMORY_FILE(), m) }
function buildMemoryExtractPrompt(history, mem) {
  const lines = history.map(h => `${h.role === 'user' ? '主人' : 'Lumi'}：${typeof h.content === 'string' ? h.content : '[图片]'}`).join('\n')
  const exist = (mem.facts && mem.facts.length) ? mem.facts.map(f => '- ' + f).join('\n') : '（暂无）'
  return `你是 Lumi 的记忆整理模块。下面是 Lumi 和主人的最近对话，以及 Lumi 已有的记忆。
请找出对话里关于【主人】本人的新信息，尤其是：
- 主人明确嘱咐、要求、约定、禁忌（例如"以后都叫我…""别在晚上提…""每周三提醒我…"）；
- 主人的姓名/称呼、身份、工作、住址、家人朋友等；
- 主人的偏好、习惯、好恶、重要事件和计划。
要求：
1. 只输出新增的、已有记忆里没有的信息，每条一行，以"- "开头；尽量保留主人的原话关键信息。
2. 没有新信息就只输出"无"，不要解释。
3. 不要输出关于 Lumi 自己的信息，不要编造，不要把猜测当事实。
4. 一条记忆只讲一件事，尽量具体（含时间/频率/称呼等细节）。

已有记忆：
${exist}

最近对话：
${lines}`
}
async function extractMemory(history) {
  if (!history || !history.length) return { ok: true, added: 0 }
  const mem = readMemory()
  const res = await aiChat(
    [{ role: 'user', content: buildMemoryExtractPrompt(history.slice(-12), mem) }],
    { role: 'chat', maxTokens: 1000, temperature: 0.2 }
  )
  if (!res.ok) return { ok: false, error: res.error }
  const text = (res.text || '').trim()
  if (!text || /^无[。.]?$/.test(text)) return { ok: true, added: 0 }
  const newFacts = text.split('\n').map(l => l.replace(/^[-•*\d.、\s]+/, '').trim()).filter(l => l && !/^无[。.]?$/.test(l))
  if (!newFacts.length) return { ok: true, added: 0 }
  if (!Array.isArray(mem.facts)) mem.facts = []
  const existing = new Set(mem.facts.map(f => f.replace(/\s/g, '')))
  let added = 0
  for (const f of newFacts) {
    if (!existing.has(f.replace(/\s/g, ''))) { mem.facts.push(f); added++ }
  }
  if (mem.facts.length > 200) mem.facts = mem.facts.slice(-200)
  mem.updatedAt = Date.now()
  writeMemory(mem)
  return { ok: true, added }
}
ipcMain.handle('memory:get', () => readMemory())
ipcMain.handle('memory:set', (e, m) => { writeMemory(m || { facts: [], updatedAt: 0 }); return true })
ipcMain.handle('memory:extract', (e, history) => extractMemory(history))
ipcMain.handle('memory:clear', () => { writeMemory({ facts: [], updatedAt: 0 }); return true })

// ---------- shell：打开文件 / 定位到文件夹 ----------
ipcMain.handle('shell:open-path', async (e, p) => { try { return await shell.openPath(p) } catch (err) { return String(err && err.message ? err.message : err) } })
ipcMain.handle('shell:show-item', (e, p) => { try { shell.showItemInFolder(p); return true } catch (_) { return false } })

// ---------- 保存图片到本地（画的画 / 译文图等） ----------
ipcMain.handle('save-image', async (e, payload) => {
  try {
    const { dataUrl, defaultName } = payload || {}
    const m = (dataUrl || '').match(/^data:image\/(\w+);base64,(.*)$/)
    if (!m) return { ok: false, error: '图片数据格式不对' }
    const ext = m[1] === 'jpeg' ? 'jpg' : m[1]
    const buf = Buffer.from(m[2], 'base64')
    const res = await dialog.showSaveDialog(win, {
      title: '保存图片', defaultPath: (defaultName || 'lumi的画') + '.' + ext,
      filters: [{ name: '图片', extensions: [ext] }]
    })
    if (res.canceled || !res.filePath) return { ok: false, canceled: true }
    fs.writeFileSync(res.filePath, buf)
    return { ok: true, savedPath: res.filePath }
  } catch (err) { return { ok: false, error: String(err && err.message ? err.message : err) } }
})

// ---------- 剪贴板：复制文本 ----------
ipcMain.handle('clipboard:write-text', (e, t) => { try { clipboard.writeText(t || ''); return true } catch (_) { return false } })

// ---------- 文件翻译：读文件 → 分段翻译 → 通读核查 → 生成 Word → 保存 ----------
ipcMain.handle('file:translate', async (e, payload) => {
  const sender = e.sender
  const send = (msg) => { try { sender.send('translate:progress', msg) } catch (_) {} }
  try {
    const { name, base64, targetLang } = payload || {}
    const lang = LANGS[targetLang] || LANGS.zh
    const provider = getProviderFor('doc')
    if (!provider) return { ok: false, error: '还没有配置可用于翻译的文本/文档模型' }
    if (!provider.apiKey) return { ok: false, error: `模型「${provider.name}」还没填 API Key` }

    const buf = Buffer.from(base64 || '', 'base64')
    const ext = ((name || '').split('.').pop() || '').toLowerCase()
    let text = ''
    if (ext === 'docx') {
      send('正在读取 Word 文档…')
      const r = await mammoth.extractRawText({ buffer: buf })
      text = r.value || ''
    } else if (ext === 'pdf') {
      send('正在读取 PDF 文档…')
      text = await extractPdfText(buf)
    } else {
      send('正在读取文件…')
      text = buf.toString('utf-8')
    }
    text = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim()
    if (!text) {
      return { ok: false, error: ext === 'pdf'
        ? '这个 PDF 里没有可提取的文字（可能是扫描件/纯图片版），暂不支持'
        : '文件里没有可翻译的文字' }
    }
    if (text.length > 60000) return { ok: false, error: '文件太长啦（超过 6 万字），先截取一部分再试吧' }

    const chunks = splitChunks(text, 1500)
    send(`共 ${chunks.length} 段，用「${provider.name}」开始翻译…`)

    const translated = []
    for (let i = 0; i < chunks.length; i++) {
      send(`翻译中 ${i + 1}/${chunks.length}…`)
      const res = await aiChat(
        [{ role: 'user', content: buildTranslatePrompt(chunks[i], lang.prompt) }],
        { provider, maxTokens: 2000, temperature: 0.3 }
      )
      if (!res.ok) return { ok: false, error: `第 ${i + 1} 段翻译失败：${res.error}` }
      translated.push((res.text || '').trim())
    }
    let full = translated.join('\n\n')

    // 二次核实：分段数 > 1 时，让模型通读全文核查衔接与流畅度
    if (chunks.length > 1) {
      send('正在通读全文，核查衔接是否流畅…')
      const rv = await aiChat(
        [{ role: 'user', content: buildReviewPrompt(full) }],
        { provider, maxTokens: 4000, temperature: 0.3 }
      )
      if (rv.ok && rv.text && rv.text.trim().length > full.length * 0.5) {
        full = rv.text.trim()
        send('已润色全文，确保衔接流畅～')
      }
    }

    send('正在生成 Word 文档…')
    const docBuffer = await buildDocx(full)
    const defaultName = ((name || '翻译结果').replace(/\.[^.]+$/, '')) + `_${lang.name}.docx`
    const res = await dialog.showSaveDialog(win, {
      title: '保存翻译结果',
      defaultPath: defaultName,
      filters: [{ name: 'Word 文档', extensions: ['docx'] }]
    })
    if (res.canceled || !res.filePath) return { ok: false, error: '已取消保存', canceled: true }
    fs.writeFileSync(res.filePath, docBuffer)
    send('翻译完成啦！')
    return { ok: true, savedPath: res.filePath, chars: full.length, chunks: chunks.length, provider: provider.name, full }
  } catch (err) {
    return { ok: false, error: '翻译出错：' + (err && err.message ? err.message : String(err)) }
  }
})

// ---------- 生成文档：按主人要求写 Markdown → Word / Markdown 文件 ----------
function buildDocPrompt(requirement) {
  return `你是 Lumi，主人的朋友。请根据下面的要求写一份完整、可直接使用的文档。
要求：
1. 直接输出文档正文，使用 Markdown 格式：用 # 作标题、## 作小节标题、- 作列表。
2. 不要解释、不要客套，不要在开头说"好的/没问题"，不要加"以下是文档"之类的话。
3. 内容具体、有条理，符合中文表达习惯。
4. 如果主人指定了格式、字数或语气，按主人要求来。

主人的要求：
${requirement}`
}
ipcMain.handle('doc:generate', async (e, payload) => {
  const sender = e.sender
  const send = (msg) => { try { sender.send('doc:progress', msg) } catch (_) {} }
  try {
    const { requirement, format } = payload || {}
    const reqText = String(requirement || '').trim()
    if (!reqText) return { ok: false, error: '还没告诉我文档要写什么' }
    const provider = getProviderFor('doc')
    if (!provider) return { ok: false, error: '还没有配置文档模型，点头顶 ⚙️ 给一个模型勾上「文档」用途吧' }
    if (!provider.apiKey) return { ok: false, error: `模型「${provider.name}」还没填 API Key` }
    send(`正在用「${provider.name}」写文档…`)
    const res = await aiChat(
      [{ role: 'user', content: buildDocPrompt(reqText) }],
      { provider, role: 'doc', maxTokens: 4000, temperature: 0.6 }
    )
    if (!res.ok) return { ok: false, error: res.error }
    const content = (res.text || '').trim()
    if (!content) return { ok: false, error: '模型没有返回内容' }
    const fmt = format === 'md' ? 'md' : 'docx'
    send(fmt === 'docx' ? '正在生成 Word 文档…' : '正在生成 Markdown 文件…')
    const buf = fmt === 'docx' ? await buildDocxFromMarkdown(content) : Buffer.from(content, 'utf-8')
    const titleFromContent = (content.match(/^#\s+(.+)$/m) || [])[1]
    const baseName = (titleFromContent || 'Lumi文档').replace(/[\\/:*?"<>|]/g, '').slice(0, 40) || 'Lumi文档'
    const save = await dialog.showSaveDialog(win, {
      title: '保存文档',
      defaultPath: baseName + '.' + fmt,
      filters: fmt === 'docx'
        ? [{ name: 'Word 文档', extensions: ['docx'] }]
        : [{ name: 'Markdown', extensions: ['md'] }]
    })
    if (save.canceled || !save.filePath) return { ok: false, error: '已取消保存', canceled: true }
    fs.writeFileSync(save.filePath, buf)
    send('文档写好啦！')
    return { ok: true, savedPath: save.filePath, format: fmt, chars: content.length, provider: provider.name, content }
  } catch (err) {
    return { ok: false, error: '生成文档出错：' + (err && err.message ? err.message : String(err)) }
  }
})

app.whenReady().then(createWindow)
app.on('window-all-closed', () => {
  if (cursorInterval) clearInterval(cursorInterval)
  if (process.platform !== 'darwin') app.quit()
})
