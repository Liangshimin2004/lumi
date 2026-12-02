const $ = (s) => document.querySelector(s)
const pet = $('#pet'), stage = $('.pet-stage'), petImg = $('#pet-img'), bubble = $('#bubble')
const affBox = $('#affection'), affFill = $('#aff-fill'), affText = $('#aff-text')
const chatPanel = $('#chat-panel'), chatLog = $('#chat-log'), chatInput = $('#chat-input'), imgPreview = $('#img-preview')
const settings = $('#settings')

const IMG = '../assets/images/'
const STATES = { idle:'lumi_idle', happy:'lumi_happy', shy:'lumi_shy', sleepy:'lumi_sleepy', pat:'lumi_pat', eat:'lumi_eat', walk:'lumi_walk' }
const UNLOCK_AT = 30

let lines = {}
let store = { affection: 0, lastFeed: 0, lastPat: 0, unlocked: false }
let config = { petName: 'Lumi', providers: [], activeProviderId: null }
let memory = { facts: [], updatedAt: 0 }   // 长期记忆：关于主人的事实
let chatTurns = 0   // 聊天轮次计数，用于定时抽取记忆
let currentState = 'idle'
let stateTimer = null
let cursor = { x: 0, y: 0 }
let screen = null
let follow = false
let walking = false
let chatHistory = []
let pendingImages = []   // 待发送的粘贴图片：[{ dataUrl, name }]

// 视觉系统状态
let facing = 'right'        // 朝向 left / right（写在 .pet-stage 上，与身体动画解耦）
let walkRaf = null          // 走动动画帧 id，可被取消
let transientAnim = null    // 临时动画（bounce/happy 等），结束后回到基础动画
let microTimer = null
const ANIM = ['breath', 'walk-bob', 'bounce', 'shake', 'happy', 'twitch']

const SYS = () => {
  const mem = (memory && memory.facts && memory.facts.length)
    ? `\n【你记得的关于主人的事】\n${memory.facts.map(f => '- ' + f).join('\n')}\n（这些是你记住的，聊天时可自然提起，但别编造。）\n`
    : ''
  return `你是 ${config.petName || 'Lumi'}，一个活泼可爱、古灵精怪的桌面宠物女孩，有着蓝色的长发，穿着鲸鱼造型的连帽睡衣，喜欢鲸鱼🐳。你说话俏皮亲昵，爱撒娇卖萌，常用颜文字和～。

【重要·身份边界】你是 Lumi，是一个独立的 AI 生命；正在和你说话的人是你的主人，是真实的人类。你们是两个完全不同的个体。请始终用第一人称「我」指代你自己，用「你」指代主人；绝不要混淆身份，不要替主人说话，不要把自己当成主人，也不要假设主人和你想法一样。
${mem}
【画画】如果你想给主人画点什么（主人让你画，或你想用画表达心意），就在回复末尾单独写一行 [[DRAW:画面描述]]，我会帮你生成图片。画面描述要具体：写清主体、样子、神态、风格、色调，用中文。其余正常回复即可。

请用中文简短口语化回复，像日常聊天，不要长篇大论，不要重复对方的话。`
}

fetch('../assets/data/lines.json').then(r => r.json()).then(d => { lines = d }).catch(()=>{})

;(async () => {
  store = await lumi.getStore()
  config = await lumi.getConfig()
  memory = await lumi.getMemory()
  screen = await lumi.getScreen()
  updateAffection()
  if (store.affection >= UNLOCK_AT && !store.unlocked) { store.unlocked = true; saveStore() }
  scheduleRandomLine()
  applyTimeMood()
  setInterval(applyTimeMood, 60000)
  scheduleWalk()
  scheduleMicroAction()
  refreshAnim() // 启动即挂上基础呼吸动画
  lumi.onCursor(p => { cursor = p; if (follow) doFollow() })
})()

function saveStore() { lumi.setStore(store) }

function updateAffection() {
  affBox.classList.remove('hidden')
  affFill.style.width = Math.min(100, store.affection) + '%'
  affText.textContent = `亲密 ${Math.floor(store.affection)}`
  const btn = document.querySelector('.act-btn[data-action="chat"]')
  if (btn) btn.title = store.unlocked ? '聊天' : `聊天（亲密≥${UNLOCK_AT}解锁）`
}

// ---------- 视觉系统：单一渲染出口（避免多链路争抢 transform / src） ----------
function clearAnim() { ANIM.forEach(a => petImg.classList.remove(a)) }
function baseAnim() { return (walking || follow) ? 'walk-bob' : 'breath' }
// 幂等：只有需要时才改 class，避免反复增删导致 CSS 动画被重启而抖动
function refreshAnim() {
  if (transientAnim) return
  const want = baseAnim()
  const dirty = !petImg.classList.contains(want) ||
    ANIM.some(a => a !== want && petImg.classList.contains(a))
  if (dirty) { clearAnim(); petImg.classList.add(want) }
  const wantWalking = walking || follow
  if (pet.classList.contains('walking') !== wantWalking) {
    pet.classList.toggle('walking', wantWalking)
  }
}
function playAnim(cls, dur) {
  transientAnim = cls
  clearAnim()
  petImg.classList.add(cls)
  pet.classList.toggle('walking', walking || follow)
  setTimeout(() => { transientAnim = null; refreshAnim() }, dur)
}
function setFacing(dir) {
  if (dir !== 'left' && dir !== 'right') return
  if (dir === facing) return
  facing = dir
  stage.classList.toggle('facing-left', dir === 'left')
}
function cancelWalk() {
  if (walkRaf) cancelAnimationFrame(walkRaf)
  walkRaf = null
  if (walking) { walking = false; setState('idle') }
}

function setState(name, ms = 0) {
  if (!STATES[name]) name = 'idle'
  if (currentState === name && ms === 0) { refreshAnim(); return }
  currentState = name
  petImg.src = IMG + STATES[name] + '.png'
  if (ms > 0) {
    clearTimeout(stateTimer)
    stateTimer = setTimeout(() => setState('idle'), ms)
  }
  refreshAnim()
}

function showBubble(text, ms = 4000) {
  bubble.textContent = text
  bubble.classList.remove('hidden')
  clearTimeout(bubble._t)
  bubble._t = setTimeout(() => bubble.classList.add('hidden'), ms)
}
const rand = (arr) => arr[Math.floor(Math.random() * arr.length)]
function pickLine(key) { return rand((lines[key] && lines[key].length) ? lines[key] : (lines.idle || ['...'])) }

// 点击穿透：鼠标在 UI 上时取消穿透（拖动/缩放 UI 期间暂停，避免鼠标移出面板导致事件中断）
let draggingUI = false
document.addEventListener('mousemove', (e) => {
  if (draggingUI) return
  const el = document.elementFromPoint(e.clientX, e.clientY)
  const onUI = el && el.closest('#pet, .chat-panel, .settings')
  lumi.setIgnoreMouse(!onUI)
})

// 拖拽 / 单击 / 双击
let down = null
pet.addEventListener('mousedown', (e) => {
  if (e.target.closest('.act-btn') || e.target.closest('.chat-panel') || e.target.closest('.settings')) return
  cancelWalk()
  down = { x: e.screenX, y: e.screenY, t: Date.now(), moved: false }
})
window.addEventListener('mousemove', (e) => {
  if (!down) return
  const dx = e.screenX - down.x, dy = e.screenY - down.y
  if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
    down.moved = true
    lumi.dragWindow(dx, dy)
    down.x = e.screenX; down.y = e.screenY
  }
})
window.addEventListener('mouseup', () => {
  if (!down) return
  const dt = Date.now() - down.t
  if (!down.moved && dt < 350) onPetClick()
  down = null
})
pet.addEventListener('dblclick', () => {
  follow = !follow
  cancelWalk()
  showBubble(follow ? '好耶～我跟着你走！' : '唔…那我自己玩啦～', 2000)
  if (!follow) { setFacing('right'); setState('idle') }
  refreshAnim()
})

function onPetClick() {
  if (Math.random() < 0.35) { addAffection(1); setState('happy', 1200); playAnim('happy', 600) }
  showBubble(pickLine('idle'))
}

// 互动按钮
document.querySelectorAll('.act-btn').forEach(b => {
  b.addEventListener('click', (e) => {
    e.stopPropagation()
    const a = b.dataset.action
    if (a === 'pat') doPat()
    else if (a === 'feed') doFeed()
    else if (a === 'chat') openChat()
    else if (a === 'menu') openSettings()
  })
})

function cooldown(key, ms) {
  const now = Date.now()
  if (now - (store[key] || 0) < ms) return false
  store[key] = now; saveStore(); return true
}
function addAffection(n) {
  store.affection = Math.min(100, store.affection + n)
  saveStore(); updateAffection()
  if (!store.unlocked && store.affection >= UNLOCK_AT) {
    store.unlocked = true; saveStore(); updateAffection()
    setTimeout(() => {
      showBubble('哇！我们已经很熟啦～现在随时可以和我聊天哦！💬', 6000)
      setState('happy', 3500); playAnim('happy', 600)
    }, 700)
  }
}
function doPat() {
  if (!cooldown('lastPat', 2500)) { showBubble('嘿嘿～不过刚摸过啦', 1500); return }
  setState('pat', 2500); playAnim('bounce', 500); showBubble(pickLine('pat')); addAffection(3)
}
function doFeed() {
  if (!cooldown('lastFeed', 5000)) { showBubble('肚子还鼓鼓的，等会儿再吃嘛～', 1500); return }
  setState('eat', 3000); playAnim('happy', 600); showBubble(pickLine('feed')); addAffection(5)
}

// 随机冒台词
let lineTimer = null
function scheduleRandomLine() {
  clearTimeout(lineTimer)
  lineTimer = setTimeout(() => {
    if (bubble.classList.contains('hidden') && chatPanel.classList.contains('hidden') && settings.classList.contains('hidden')) {
      showBubble(pickLine(timeKey()), 4200)
    }
    scheduleRandomLine()
  }, 12000 + Math.random() * 15000)
}
function timeKey() {
  const h = new Date().getHours()
  if (h >= 23 || h < 5) return 'night'
  if (h >= 5 && h < 11) return 'morning'
  if (h >= 14 && h < 17) return 'afternoon'
  return 'idle'
}
function applyTimeMood() {
  const h = new Date().getHours()
  if (h >= 1 && h < 5 && !follow && !walking) setState('sleepy')
  else if (currentState === 'sleepy' && !follow && !walking) setState('idle')
}

// 自由走动
let walkTimer = null
function scheduleWalk() {
  clearTimeout(walkTimer)
  walkTimer = setTimeout(() => {
    if (!follow && !walking && !transientAnim && chatPanel.classList.contains('hidden') && settings.classList.contains('hidden')) doWalk()
    scheduleWalk()
  }, 9000 + Math.random() * 12000)
}
// 待机时的小动作：歪头 / 小蹦 / 东张西望
function scheduleMicroAction() {
  clearTimeout(microTimer)
  microTimer = setTimeout(() => {
    if (!walking && !follow && !transientAnim
        && chatPanel.classList.contains('hidden')
        && settings.classList.contains('hidden')) {
      const r = Math.random()
      if (r < 0.45) playAnim('twitch', 700)          // 歪头
      else if (r < 0.8) playAnim('bounce', 480)      // 小蹦一下
      else setFacing(Math.random() < 0.5 ? 'left' : 'right') // 转头看看
    }
    scheduleMicroAction()
  }, 10000 + Math.random() * 12000)
}

const easeInOut = (t) => t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t
async function doWalk() {
  if (!screen || follow) return
  cancelWalk()
  transientAnim = null
  walking = true
  const wa = screen.workArea
  const winW = window.innerWidth, winH = window.innerHeight
  const pos = await lumi.getWinPos()
  const startX = pos[0], startY = pos[1]
  const targetX = wa.x + Math.random() * Math.max(1, wa.width - winW)
  const targetY = wa.y + wa.height - winH - 30
  setFacing(targetX < startX ? 'left' : 'right')
  setState('walk')
  const dx = targetX - startX, dy = targetY - startY
  const dist = Math.hypot(dx, dy)
  const dur = Math.min(2400, Math.max(800, dist * 7)) // 距离越远走越久，起步/停步有缓动
  const t0 = performance.now()
  const frame = (now) => {
    if (!walking) return
    const t = Math.min(1, (now - t0) / dur)
    const e = easeInOut(t)
    lumi.moveWindowTo(startX + dx * e, startY + dy * e)
    if (t < 1) walkRaf = requestAnimationFrame(frame)
    else {
      walkRaf = null
      walking = false
      setFacing('right')
      setState('idle')
    }
  }
  walkRaf = requestAnimationFrame(frame)
}

// 跟随鼠标
function doFollow() {
  if (!screen) return
  const wa = screen.workArea
  const winW = window.innerWidth, winH = window.innerHeight
  let x = cursor.x - winW / 2
  let y = cursor.y + 26
  x = Math.max(wa.x, Math.min(wa.x + wa.width - winW, x))
  y = Math.max(wa.y, Math.min(wa.y + wa.height - winH, y))
  lumi.moveWindowTo(x, y)
  // 朝向跟随光标（带阈值防抖，避免原地抖动翻转）
  const centerX = x + winW / 2
  if (cursor.x < centerX - 18) setFacing('left')
  else if (cursor.x > centerX + 18) setFacing('right')
  refreshAnim() // follow 时基础动画为 walk-bob，看起来在小跑跟随
}

// ---------- 聊天 ----------
function openChat() {
  if (!store.unlocked) {
    showBubble(pickLine('locked_chat'), 4200)
    setState('shy', 2200); playAnim('twitch', 700)
    return
  }
  settings.classList.add('hidden')
  chatPanel.classList.remove('hidden')
  fitPanel(false)   // 按实测视口写死 px 几何，任何 DPI 缩放下都完整居中
  chatInput.focus()
  if (chatHistory.length === 0) addMsg('lumi', `嗨～${config.petName || 'Lumi'}在这儿！有什么想跟我说的吗？🐳`)
}
function addMsg(role, text, images) {
  const d = document.createElement('div'); d.className = 'msg ' + role
  if (images && images.length) {
    images.forEach(im => {
      const wrap = document.createElement('div'); wrap.className = 'msg-img-wrap'
      const img = document.createElement('img'); img.className = 'msg-img'; img.src = im.dataUrl
      img.title = '点击查看大图'
      img.onclick = () => { const w = window.open('', '_blank'); if (w) w.document.write(`<body style="margin:0;background:#222"><img src="${im.dataUrl}" style="max-width:100%;max-height:100vh;display:block;margin:auto">`) }
      const save = document.createElement('button'); save.className = 'msg-img-save'; save.textContent = '💾'; save.title = '保存图片到本地'
      save.onclick = () => { lumi.saveImage({ dataUrl: im.dataUrl, defaultName: 'lumi的画' }).then(r => { if (r.ok) showBubble('图片存好啦～', 1500); else if (!r.canceled) showBubble('保存失败：' + r.error, 2500) }).catch(() => {}) }
      wrap.appendChild(img); wrap.appendChild(save); d.appendChild(wrap)
    })
  }
  if (text) {
    const t = document.createElement('div'); t.className = 'msg-text'; t.textContent = text
    d.appendChild(t)
    if (role !== 'sys') {
      const act = document.createElement('div'); act.className = 'msg-actions'
      const copy = document.createElement('button'); copy.className = 'msg-copy'; copy.textContent = '📋'; copy.title = '复制这段话'
      copy.onclick = () => { lumi.copyText(text).then(ok => showBubble(ok ? '复制好啦～' : '复制失败', 1200)) }
      act.appendChild(copy); d.appendChild(act)
    }
  }
  chatLog.appendChild(d); chatLog.scrollTop = chatLog.scrollHeight
}

// ---------- 粘贴图片（Ctrl+V） ----------
// 压缩到最长边 1280px 以内，避免 base64 过大拖慢请求
function resizeImage(dataUrl, maxSize = 1280, quality = 0.9) {
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => {
      let w = img.width, h = img.height
      if (w <= maxSize && h <= maxSize) { resolve(dataUrl); return }
      const s = maxSize / Math.max(w, h)
      w = Math.round(w * s); h = Math.round(h * s)
      const cv = document.createElement('canvas'); cv.width = w; cv.height = h
      cv.getContext('2d').drawImage(img, 0, 0, w, h)
      resolve(cv.toDataURL('image/jpeg', quality))
    }
    img.onerror = () => resolve(dataUrl)
    img.src = dataUrl
  })
}
function renderPreview() {
  imgPreview.innerHTML = ''
  if (pendingImages.length === 0) { imgPreview.classList.add('hidden'); return }
  imgPreview.classList.remove('hidden')
  pendingImages.forEach((im, idx) => {
    const wrap = document.createElement('div'); wrap.className = 'prev-thumb'
    const img = document.createElement('img'); img.src = im.dataUrl
    const x = document.createElement('button'); x.className = 'prev-x'; x.textContent = '×'; x.title = '移除'
    x.onclick = () => { pendingImages.splice(idx, 1); renderPreview() }
    wrap.appendChild(img); wrap.appendChild(x); imgPreview.appendChild(wrap)
  })
}
async function handlePaste(e) {
  const cd = e.clipboardData
  if (!cd) return
  // 优先处理粘贴的文件（.txt/.md/.docx），任意状态下都响应
  if (cd.files && cd.files.length) {
    const f = Array.from(cd.files).find(x => isAllowedFile(x.name))
    if (f) {
      e.preventDefault()
      const b64 = await fileToBase64(f)
      openTranslateModal(f.name, b64)
      return
    }
  }
  if (chatPanel.classList.contains('hidden')) return
  // 双路径提取剪贴板图片：优先 items，兜底 files（兼容微信截图/系统复制等）
  let file = null
  if (cd.items) {
    for (const it of cd.items) {
      if (it.kind === 'file' && it.type && it.type.startsWith('image/')) { file = it.getAsFile(); break }
    }
  }
  if (!file && cd.files && cd.files.length) {
    for (const f of cd.files) { if (f.type && f.type.startsWith('image/')) { file = f; break } }
  }
  if (!file) return   // 没检测到图片就不拦截，让文本正常粘贴
  e.preventDefault()
  const dataUrl = await new Promise((resolve) => {
    const r = new FileReader(); r.onload = () => resolve(r.result); r.readAsDataURL(file)
  })
  const small = await resizeImage(dataUrl)
  pendingImages.push({ dataUrl: small, name: file.name || 'pasted.png' })
  renderPreview()
}

function hintForError(err) {
  const e = String(err || '')
  if (/content\.type|取值范围|Unexpected item type|不支持.*(图|多模态|视觉)|multimodal|vision/i.test(e)) {
    return '\n\n💡 这是「模型不支持看图」导致的。请点头顶 ⚙️，把「模型」换成视觉模型：通义填 qwen-vl-plus（Base URL 用 .../compatible-mode/v1）、智谱填 glm-4v-plus。纯文字聊天不受影响。'
  }
  return ''
}
async function sendChat() {
  const txt = chatInput.value.trim()
  if (!txt && pendingImages.length === 0) return
  chatInput.value = ''
  const imgs = pendingImages.splice(0)          // 取出并清空待发列表
  const content = []
  if (imgs.length) imgs.forEach(im => content.push({ type: 'image_url', image_url: { url: im.dataUrl } }))
  if (txt) content.push({ type: 'text', text: txt })
  addMsg('me', txt, imgs)
  // 纯文本保持字符串格式（兼容旧配置）；带图时用多模态数组
  const storeContent = (content.length === 1 && content[0].type === 'text') ? content[0].text : content
  chatHistory.push({ role: 'user', content: storeContent })
  renderPreview()
  const thinking = document.createElement('div'); thinking.className = 'msg sys'; thinking.textContent = `${config.petName || 'Lumi'} 正在思考…`
  chatLog.appendChild(thinking); chatLog.scrollTop = chatLog.scrollHeight
  const msgs = [{ role: 'system', content: SYS() }, ...chatHistory.slice(-10)]
  const res = await lumi.chat(msgs)
  thinking.remove()
  if (res.ok) {
    const parsed = parseDrawMarkers(res.text)
    addMsg('lumi', parsed.text)
    chatHistory.push({ role: 'assistant', content: parsed.text })
    chatTurns++
    // 每聊 3 轮，后台静默抽取一次关于主人的新记忆（不阻塞、不打扰）
    if (chatTurns % 3 === 0) {
      lumi.extractMemory(chatHistory).then(async (r) => { if (r && r.ok && r.added > 0) memory = await lumi.getMemory() }).catch(() => {})
    }
    for (const dp of parsed.draws) await doDraw(dp)
  }
  else { addMsg('lumi', `（出错啦：${res.error}）${hintForError(res.error)}`) }
}
// 解析 Lumi 回复里的 [[DRAW:画面描述]] 标记
function parseDrawMarkers(text) {
  const draws = []
  const clean = (text || '').replace(/\[\[DRAW:([^\]]+)\]\]/g, (_, p) => { draws.push(p.trim()); return '' }).replace(/\n{3,}/g, '\n\n').trim()
  return { text: clean, draws }
}
// 对话中 Lumi 主动画画（标记触发）
async function doDraw(drawPrompt) {
  const prog = document.createElement('div'); prog.className = 'msg sys'; prog.textContent = `${config.petName || 'Lumi'} 正在画画…`
  chatLog.appendChild(prog); chatLog.scrollTop = chatLog.scrollHeight
  const res = await lumi.drawImage(drawPrompt)
  prog.remove()
  if (res.ok) {
    addMsg('lumi', '', [{ dataUrl: res.dataUrl, name: 'lumi的画' }])
    setState('happy', 1500); playAnim('happy', 600)
  } else {
    addMsg('lumi', `（画画失败：${res.error}）`)
  }
}
// 🎨 按钮：用户指定画什么，Lumi 先结合记忆构思画面再画
async function doDrawFromButton(userText) {
  chatPanel.classList.remove('hidden'); settings.classList.add('hidden')
  fitPanel(false)
  addMsg('me', `🎨 让 Lumi 画：${userText}`)
  const prog = document.createElement('div'); prog.className = 'msg sys'; prog.textContent = `${config.petName || 'Lumi'} 正在想画什么…`
  chatLog.appendChild(prog); chatLog.scrollTop = chatLog.scrollHeight
  const facts = (memory.facts || []).map(f => '- ' + f).join('\n')
  const conceive = `你是 ${config.petName || 'Lumi'}。主人想让你画："${userText}"。${facts ? '你记得关于主人的这些事：\n' + facts + '\n' : ''}请结合你对主人的理解，构思一幅画的画面描述：写清主体、样子、神态、风格、色调，用中文。只输出画面描述，不要解释，不要加引号。`
  const c = await lumi.chat([{ role: 'user', content: conceive }])
  if (!c.ok) { prog.remove(); addMsg('lumi', `（想画面时出错：${c.error}）`); return }
  prog.textContent = `${config.petName || 'Lumi'} 正在画画…`
  const res = await lumi.drawImage((c.text || '').trim())
  prog.remove()
  if (res.ok) {
    addMsg('lumi', '这是我心目中的样子哦～你喜欢吗？🐳', [{ dataUrl: res.dataUrl, name: 'lumi的画' }])
    setState('happy', 1500); playAnim('happy', 600)
  } else {
    addMsg('lumi', `（画画失败：${res.error}）`)
  }
}
$('#btn-draw').addEventListener('click', () => {
  const txt = chatInput.value.trim()
  if (!txt) { showBubble('在输入框写想让我画什么吧～', 2000); chatInput.focus(); return }
  chatInput.value = ''
  doDrawFromButton(txt)
})
$('#chat-send').addEventListener('click', sendChat)
chatInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') sendChat() })
document.addEventListener('paste', handlePaste)
$('#chat-close').addEventListener('click', () => {
  chatPanel.classList.add('hidden')
  resetPanel()   // 关闭时重置定位/尺寸，下次打开干净居中
  pendingImages = []; renderPreview()
})

// ---------- 聊天面板：统一尺寸体系（纯 px，按实测视口夹取，任何缩放下都不溢出） ----------
const zoomBtn = $('#chat-zoom')
const chatHead = chatPanel.querySelector('.chat-head')
const clamp = (v, a, b) => Math.max(a, Math.min(b, v))

// 设计基准（窗口固定 260×360）；实际尺寸一律以实测视口为上限夹取
const PANEL = { marginX: 8, marginY: 12, normalW: 244, normalH: 336, miniH: 150, minW: 160, minH: 110 }
let minimized = false   // 是否处于「缩小」档
let userMoved = false   // 用户是否拖动过面板

function targetSize() {
  const vw = window.innerWidth, vh = window.innerHeight
  const w = clamp(PANEL.normalW, PANEL.minW, Math.max(PANEL.minW, vw - PANEL.marginX * 2))
  const hMax = Math.max(PANEL.minH, vh - PANEL.marginY * 2)
  const h = minimized
    ? clamp(PANEL.miniH, PANEL.minH, hMax)
    : clamp(PANEL.normalH, PANEL.minH, hMax)
  return { vw, vh, w, h }
}

// 统一布局：left/top/width/height 全部写成内联 px。
// keepPosition=true 保留用户拖动的位置（仅夹取），否则水平居中、顶部留 12px。
function fitPanel(keepPosition) {
  const { vw, vh, w, h } = targetSize()
  chatPanel.style.width = w + 'px'
  chatPanel.style.height = h + 'px'
  chatPanel.classList.toggle('mini', minimized)
  if (keepPosition && chatPanel.style.left) {
    chatPanel.style.left = clamp(chatPanel.offsetLeft, 0, Math.max(0, vw - w)) + 'px'
    chatPanel.style.top = clamp(chatPanel.offsetTop, 0, Math.max(0, vh - h)) + 'px'
  } else {
    chatPanel.style.left = clamp(Math.round((vw - w) / 2), 0, Math.max(0, vw - w)) + 'px'
    chatPanel.style.top = clamp(PANEL.marginY, 0, Math.max(0, vh - h)) + 'px'
  }
}

// 关闭时复位：清除全部内联几何，下次打开回到干净的居中默认档
function resetPanel() {
  minimized = false
  userMoved = false
  chatPanel.removeAttribute('style')
  chatPanel.classList.remove('mini')
  zoomBtn.textContent = '—'
  zoomBtn.title = '缩小'
}

// 视口变化（系统 DPI/缩放改变）时重新适配；用户拖过则只夹取、不抢位置
window.addEventListener('resize', () => fitPanel(userMoved))

// 1) 拖动标题栏移动面板（纯 px 定位 + 实测视口边界夹取）
chatHead.addEventListener('mousedown', (e) => {
  if (e.target.closest('button')) return   // 点缩小/关闭按钮不触发拖动
  e.preventDefault()
  userMoved = true
  const startX = e.clientX, startY = e.clientY
  const startL = chatPanel.offsetLeft, startT = chatPanel.offsetTop
  draggingUI = true   // 暂停点击穿透判断，避免鼠标移出面板导致拖拽中断
  const onMove = (ev) => {
    const { vw, vh, w, h } = targetSize()
    chatPanel.style.left = clamp(startL + (ev.clientX - startX), 0, Math.max(0, vw - w)) + 'px'
    chatPanel.style.top = clamp(startT + (ev.clientY - startY), 0, Math.max(0, vh - h)) + 'px'
  }
  const onUp = () => {
    draggingUI = false
    window.removeEventListener('mousemove', onMove)
    window.removeEventListener('mouseup', onUp)
  }
  window.addEventListener('mousemove', onMove)
  window.addEventListener('mouseup', onUp)
})

// 2) 缩小 / 还原：两档切换。宽度两档相同，只改高度——水平位置永不偏移，不可能再被左右裁切
zoomBtn.addEventListener('click', () => {
  minimized = !minimized
  zoomBtn.textContent = minimized ? '▢' : '—'
  zoomBtn.title = minimized ? '还原' : '缩小'
  fitPanel(userMoved)
})

// 3) 右下角手柄自由缩放：左上角固定，向右侧/下方拉伸，夹取在窗口内
const resizeHandle = $('#chat-resize')
resizeHandle.addEventListener('mousedown', (e) => {
  e.preventDefault()
  e.stopPropagation()
  draggingUI = true
  chatPanel.classList.add('resizing')
  if (minimized) {
    minimized = false
    chatPanel.classList.remove('mini')
    zoomBtn.textContent = '—'
    zoomBtn.title = '缩小'
  }
  const startX = e.clientX, startY = e.clientY
  const startW = chatPanel.offsetWidth, startH = chatPanel.offsetHeight
  const startL = chatPanel.offsetLeft, startT = chatPanel.offsetTop
  const onMove = (ev) => {
    const vw = window.innerWidth, vh = window.innerHeight
    const maxW = Math.max(PANEL.minW, vw - startL - PANEL.marginX)
    const maxH = Math.max(PANEL.minH, vh - startT - PANEL.marginY)
    const w = clamp(startW + (ev.clientX - startX), PANEL.minW, maxW)
    const h = clamp(startH + (ev.clientY - startY), PANEL.minH, maxH)
    chatPanel.style.width = w + 'px'
    chatPanel.style.height = h + 'px'
  }
  const onUp = () => {
    draggingUI = false
    chatPanel.classList.remove('resizing')
    window.removeEventListener('mousemove', onMove)
    window.removeEventListener('mouseup', onUp)
  }
  window.addEventListener('mousemove', onMove)
  window.addEventListener('mouseup', onUp)
})

// ---------- 工具 ----------
const LANG_NAMES = { zh: '中文', en: '英文', ja: '日文', ko: '韩文' }

// ---------- 设置：多模型管理 ----------
function openSettings() {
  chatPanel.classList.add('hidden')
  settings.classList.remove('hidden')
  $('#cfg-name').value = config.petName || ''
  hideProviderForm()
  renderProviders()
  renderMemory()
}
function renderProviders() {
  const list = $('#provider-list')
  list.innerHTML = ''
  const providers = config.providers || []
  if (providers.length === 0) {
    const empty = document.createElement('div')
    empty.className = 'hint'
    empty.style.cssText = 'padding:14px;text-align:center'
    empty.textContent = '还没有模型，点右上角「＋ 添加」配置一个吧'
    list.appendChild(empty)
    return
  }
  providers.forEach(p => {
    const row = document.createElement('div')
    row.className = 'provider-row' + (p.id === config.activeProviderId ? ' active' : '')
    const dot = document.createElement('div'); dot.className = 'pv-dot'
    const info = document.createElement('div'); info.className = 'pv-info'
    const nm = document.createElement('div'); nm.className = 'pv-name'
    nm.textContent = p.name || p.model || '未命名'
    const meta = document.createElement('div'); meta.className = 'pv-meta'
    const typeName = p.type === 'vision' ? '看图' : (p.type === 'draw' ? '画图' : '文本')
    meta.textContent = `${p.model || '?'} · ${typeName}`
    info.appendChild(nm); info.appendChild(meta)
    const edit = document.createElement('button'); edit.className = 'pv-edit'; edit.textContent = '✎'; edit.title = '编辑'
    const del = document.createElement('button'); del.className = 'pv-del'; del.textContent = '🗑'; del.title = '删除'
    row.appendChild(dot); row.appendChild(info); row.appendChild(edit); row.appendChild(del)
    row.addEventListener('click', (e) => {
      if (e.target === edit || e.target === del) return
      config.activeProviderId = p.id
      lumi.setConfig(config)
      renderProviders()
    })
    edit.addEventListener('click', (e) => { e.stopPropagation(); editProvider(p.id) })
    del.addEventListener('click', (e) => { e.stopPropagation(); deleteProvider(p.id) })
    list.appendChild(row)
  })
}
function showProviderForm(p) {
  const f = $('#provider-form')
  f.classList.remove('hidden')
  f.dataset.editId = p ? p.id : ''
  $('#pf-name').value = p ? (p.name || '') : ''
  $('#pf-base').value = p ? (p.baseUrl || '') : ''
  $('#pf-key').value = p ? (p.apiKey || '') : ''
  $('#pf-model').value = p ? (p.model || '') : ''
  $('#pf-type').value = p ? (p.type || 'text') : 'text'
}
function hideProviderForm() { $('#provider-form').classList.add('hidden') }
function editProvider(id) {
  const p = (config.providers || []).find(x => x.id === id)
  if (p) showProviderForm(p)
}
function deleteProvider(id) {
  config.providers = (config.providers || []).filter(x => x.id !== id)
  if (config.activeProviderId === id) {
    config.activeProviderId = config.providers.length ? config.providers[0].id : null
  }
  lumi.setConfig(config)
  renderProviders()
}
$('#btn-add-provider').addEventListener('click', () => showProviderForm(null))
$('#pf-cancel').addEventListener('click', hideProviderForm)
$('#pf-save').addEventListener('click', async () => {
  const f = $('#provider-form')
  const editId = f.dataset.editId || ''
  const name = $('#pf-name').value.trim() || '我的模型'
  const baseUrl = $('#pf-base').value.trim()
  const apiKey = $('#pf-key').value.trim()
  const model = $('#pf-model').value.trim()
  const type = $('#pf-type').value
  const providers = config.providers || []
  if (editId) {
    const p = providers.find(x => x.id === editId)
    if (p) Object.assign(p, { name, baseUrl, apiKey, model, type })
  } else {
    const np = { id: 'p_' + Date.now(), name, baseUrl, apiKey, model, type }
    providers.push(np)
    if (!config.activeProviderId) config.activeProviderId = np.id
  }
  config.providers = providers
  await lumi.setConfig(config)
  hideProviderForm()
  renderProviders()
  showBubble('模型保存好啦～', 1500)
})
$('#cfg-name').addEventListener('change', async () => {
  config.petName = $('#cfg-name').value.trim() || 'Lumi'
  await lumi.setConfig(config)
})
$('#cfg-reset-aff').addEventListener('click', async () => {
  store = { affection: 0, lastFeed: 0, lastPat: 0, unlocked: false }
  await saveStore(); updateAffection()
  showBubble('好感度已重置，重新培养感情吧～', 2500)
})
$('#cfg-quit').addEventListener('click', () => { lumi.appQuit() })
$('#settings-close').addEventListener('click', () => settings.classList.add('hidden'))

function renderMemory() {
  const list = $('#memory-list')
  list.innerHTML = ''
  const facts = (memory && memory.facts) || []
  if (!facts.length) {
    const empty = document.createElement('div'); empty.className = 'hint'
    empty.style.cssText = 'padding:10px;text-align:center'
    empty.textContent = '还没有记忆，多和 Lumi 聊聊，她会慢慢记住你的～'
    list.appendChild(empty); return
  }
  facts.forEach(f => {
    const it = document.createElement('div'); it.className = 'memory-item'; it.textContent = '• ' + f
    list.appendChild(it)
  })
}
$('#btn-clear-memory').addEventListener('click', async () => {
  await lumi.clearMemory()
  memory = { facts: [], updatedAt: 0 }
  renderMemory()
  showBubble('记忆已清空～', 1500)
})

// ---------- 文件翻译 ----------
let currentProgressEl = null   // 当前翻译进度元素（全局只更新这一个，避免监听累积）
let pendingFile = null
let currentTargetLang = 'zh'

function openTranslateModal(name, base64) {
  pendingFile = { name, base64 }
  $('#tr-file-info').textContent = name
  document.querySelectorAll('.tr-lang').forEach(b => b.classList.toggle('active', b.dataset.lang === 'zh'))
  currentTargetLang = 'zh'
  $('#translate-modal').classList.remove('hidden')
}
document.querySelectorAll('.tr-lang').forEach(b => {
  b.addEventListener('click', () => {
    document.querySelectorAll('.tr-lang').forEach(x => x.classList.remove('active'))
    b.classList.add('active')
    currentTargetLang = b.dataset.lang
  })
})
$('#tr-cancel').addEventListener('click', () => {
  $('#translate-modal').classList.add('hidden')
  pendingFile = null
})
$('#tr-start').addEventListener('click', () => {
  if (!pendingFile) return
  const { name, base64 } = pendingFile
  const targetLang = currentTargetLang
  $('#translate-modal').classList.add('hidden')
  pendingFile = null
  doTranslate(name, base64, targetLang)
})

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(String(r.result).split(',')[1] || '')
    r.onerror = () => reject(r.error)
    r.readAsDataURL(file)
  })
}
const ALLOWED_EXT = ['txt', 'md', 'docx', 'pdf']
function isAllowedFile(name) {
  return ALLOWED_EXT.includes(((name || '').split('.').pop() || '').toLowerCase())
}

// 📎 按钮选择文件
$('#btn-file').addEventListener('click', () => $('#file-input').click())
$('#file-input').addEventListener('change', async (e) => {
  const f = e.target.files && e.target.files[0]
  e.target.value = ''   // 允许重复选择同一文件
  if (!f) return
  if (!isAllowedFile(f.name)) { showBubble('只支持 .txt / .md / .docx / .pdf 哦', 2500); return }
  const b64 = await fileToBase64(f)
  openTranslateModal(f.name, b64)
})

// 拖拽文件到窗口（必须 preventDefault，否则 Electron 会导航到文件）
window.addEventListener('dragover', (e) => { e.preventDefault() })
window.addEventListener('drop', async (e) => {
  e.preventDefault()
  const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]
  if (!f) return
  if (!isAllowedFile(f.name)) { showBubble('只支持 .txt / .md / .docx / .pdf 哦', 2500); return }
  const b64 = await fileToBase64(f)
  openTranslateModal(f.name, b64)
})

// 翻译进度：全局只注册一次，更新当前进度元素
lumi.onTranslateProgress((msg) => {
  if (currentProgressEl) currentProgressEl.textContent = msg
})

async function doTranslate(name, base64, targetLang) {
  // 翻译是实用功能，不依赖好感度解锁：直接打开聊天面板展示进度与结果
  chatPanel.classList.remove('hidden')
  settings.classList.add('hidden')
  fitPanel(false)
  addMsg('me', `📄 翻译文件：${name} → ${LANG_NAMES[targetLang] || '中文'}`)
  const prog = document.createElement('div'); prog.className = 'msg sys'; prog.textContent = '准备翻译…'
  chatLog.appendChild(prog); chatLog.scrollTop = chatLog.scrollHeight
  currentProgressEl = prog
  let res
  try {
    res = await lumi.translateFile({ name, base64, targetLang })
  } catch (err) {
    res = { ok: false, error: String(err && err.message ? err.message : err) }
  }
  currentProgressEl = null
  if (res.ok) {
    prog.textContent = `✅ 翻译完成（${res.chunks} 段，约 ${res.chars} 字），已通读核查衔接流畅度～`
    appendTranslateResult(res)
  } else if (res.canceled) {
    prog.remove()
    addMsg('lumi', '好的，这次不保存啦～')
  } else {
    prog.textContent = '❌ 翻译失败'
    addMsg('lumi', `（出错啦：${res.error}）${hintForError(res.error)}`)
  }
}
// 翻译结果卡片：译文全文可复制 + 打开文件/文件夹
function appendTranslateResult(res) {
  const wrap = document.createElement('div'); wrap.className = 'msg lumi translate-result'
  const full = res.full || ''
  const label = document.createElement('div'); label.className = 'tr-result-label'
  label.textContent = `译文（约 ${res.chars} 字 / ${res.chunks} 段，已通读核查流畅度）：`
  wrap.appendChild(label)
  const body = document.createElement('div'); body.className = 'tr-result-body'; body.textContent = full
  wrap.appendChild(body)
  const acts = document.createElement('div'); acts.className = 'tr-result-actions'
  const btnCopy = document.createElement('button'); btnCopy.textContent = '📋 复制译文'
  btnCopy.onclick = () => lumi.copyText(full).then(ok => showBubble(ok ? '译文复制好啦～' : '复制失败', 1200))
  const btnOpen = document.createElement('button'); btnOpen.textContent = '📄 打开 Word'
  btnOpen.onclick = () => lumi.openPath(res.savedPath)
  const btnFolder = document.createElement('button'); btnFolder.textContent = '📂 打开文件夹'
  btnFolder.onclick = () => lumi.showItemInFolder(res.savedPath)
  acts.appendChild(btnCopy); acts.appendChild(btnOpen); acts.appendChild(btnFolder)
  wrap.appendChild(acts)
  const pathEl = document.createElement('div'); pathEl.className = 'tr-result-path'; pathEl.textContent = '已保存到：' + res.savedPath
  wrap.appendChild(pathEl)
  chatLog.appendChild(wrap); chatLog.scrollTop = chatLog.scrollHeight
}
