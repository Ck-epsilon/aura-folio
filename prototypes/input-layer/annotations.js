/* 原型标注面板：所有批注只保存在本机 localStorage，不发送到任何服务。 */
(function () {
  'use strict'

  var STORAGE_KEY = 'auraf-input-layer-prototype-annotations-v1'

  var DATA = {
    composer: {
      title: '输入区、整理与预填',
      groups: [
        {
          label: 'A · 输入区工具栏与整理',
          items: [
            {
              id: 'A1',
              question: '输入区工具栏里「整理」和「对齐」的位置、顺序、图标需要怎样定？',
              options: '原型：放在输入框左下工具行，整理在前、对齐在后，只有文字无图标。',
            },
            {
              id: 'A2',
              question: '「整理」的界面载体保留现在的居中模态弹窗，还是改成侧栏/内联面板？',
              options: '原型：保留模态弹窗；顶部只有一次整理，不再显示 reframe / sharpen 两步。',
            },
            {
              id: 'A3',
              question: '整理结果的主操作是否只用「填入输入框」？接受后是整段替换原草稿，还是追加/插入光标处？',
              options: '原型：可编辑结果 +「填入输入框」；不自动发送，也不提供发送按钮。',
            },
            {
              id: 'A4',
              question: '整理是否只带当前草稿文字、不带会话历史？草稿里的当前图片是否参与整理？',
              options: '原型：不带历史；底部提示是否带当前图片由你标注。',
            },
          ],
        },
        {
          label: 'A · 预填第二行',
          items: [
            {
              id: 'A5',
              question: '预填第二行显示一条还是多条建议？接受、忽略、换一条这些操作放在哪、长什么样？',
              options: '原型：一条建议 + 接受 / 忽略；左侧标注「模型推测」。',
            },
            {
              id: 'A6',
              question: '预填在什么条件下出现、消失？输入框已有文字、会话正在运行、没有上一轮问答时怎么办？',
              options: '原型：empty 输入框才显示；开始输入即隐藏；运行中不显示。',
            },
            {
              id: 'A7',
              question: '点击接受预填后，是替换空草稿还是追加？是否聚焦输入框并保留可编辑？是否需要「换一条」？',
              options: '原型：替换空草稿、聚焦输入框；不自动发送。',
            },
            {
              id: 'A8',
              question: '预填开关放在 AuraFolio 设置 section 里（默认关闭）是否就是文档说的「Folio 设置，不放进 DSH 设置」？',
              options: '原型：设置页样张中有独立的「预填」开关卡片。',
            },
            {
              id: 'A9',
              question: '预填使用当前默认模型的一次额外调用，是否可接受？是否需要独立的模型/推理设置、费用或隐私提示？',
              options: '原型：仅显示「一次额外模型调用 · 使用当前默认模型」小字。',
            },
          ],
        },
      ],
    },

    alignment: {
      title: '对齐 · 工作区级右侧抽屉',
      groups: [
        {
          label: 'B · 入口、阶段与问题',
          items: [
            {
              id: 'B1',
              question: '点击「对齐」是否总是打开右侧抽屉，并自动以当前输入框草稿为可选起点？没有草稿、没有打开会话时从哪里开始？',
              options: '原型：抽屉顶部显示起点草稿 chip；无草稿也可开始；填入目标见 B9。',
            },
            {
              id: 'B2',
              question: '抽屉形态：右侧固定约 470px、不占用会话右侧页签；是否要可拖宽、可全屏？窄屏时如何呈现？',
              options: '原型：覆盖在会话右侧，窄屏落到主内容下方。',
            },
            {
              id: 'B3',
              question: '顶部五阶段状态条是否显示？名称/顺序是否符合预期？用户如何回退（模型自动、顶部入口、还是每轮消息动作）？',
              options: '原型：五个阶段只做状态，不可点击；底部有「重新开始」和「停止对齐」。',
            },
            {
              id: 'B4',
              question: '问题卡片的作答形态：单选、多选、自由文本各支持哪些？「其他 / 不知道 / 先调查」出口是否需要？推荐如何标注？',
              options: '原型：单选 + 推荐徽章 + 其他输入 + 不知道/先调查。',
            },
            {
              id: 'B5',
              question: '模型检索到的依据展示到什么程度？链接、标题、发布者/日期、已核实/未核实，默认展开还是折叠？',
              options: '原型：列 2 条来源 + 状态；其余折叠在「查看全部依据」。',
            },
          ],
        },
        {
          label: 'B · 术语、反向对齐与成稿',
          items: [
            {
              id: 'B6',
              question: '术语提炼完成即写入工作区笔记，还是等用户确认后写？用户能否在这里改术语？10 条上限怎么反馈？',
              options: '原型：术语提炼后显示「已写入工作区笔记 3 / 10」并可展开；来源带状态。',
            },
            {
              id: 'B7',
              question: '反向对齐是否需要一份确认清单（目标、私有事实、约束、非目标、授权、验收、偏好、显式假设）？如何区分已确认、显式假设、待定？',
              options: '原型：八项清单，其中两项待定；每项有状态。',
            },
            {
              id: 'B8',
              question: '关闭抽屉、刷新页面、切换会话时，未完成的对齐进度怎么处理？是提示丢弃，还是本次打开期间保留？',
              options: '原型：关闭确认「将丢失本次未完成的领域图、问答与确认状态；已写入笔记的术语保留」。',
            },
            {
              id: 'B9',
              question: '成稿的「填入输入框」填入哪里？当前会话 / 目标会话 / 新建会话？输入框已有草稿时是替换还是追加？没有打开会话时如何呈现？',
              options: '原型：目标为当前打开的会话输入框；替换草稿前二次确认；草稿保留在原处可由你改。',
            },
            {
              id: 'B10',
              question: '对齐是否也提供独立的模型与推理强度设置？还是始终跟随共享默认模型？',
              options: '原型：未显示独立设置，跟随共享默认模型；需你确认。',
            },
          ],
        },
      ],
    },

    notes: {
      title: '工作区笔记与术语节点',
      groups: [
        {
          label: 'C · 入口与编辑布局',
          items: [
            {
              id: 'C1',
              question: '笔记入口放在哪里：工作区名旁、左栏 panellist「笔记」，还是两者都有？',
              options: '原型：工作区标题右侧有「笔记」，左栏底部也有「笔记」入口。',
            },
            {
              id: 'C2',
              question: '打开笔记用主面板整页（原型）还是右侧抽屉/浮层？会不会打断正在进行的会话？',
              options: '原型：独立主视图；切回会话仍保留笔记。',
            },
            {
              id: 'C3',
              question: '每个工作区可以有多张笔记，还是只有一张？需要列表、新建、重命名、删除吗？',
              options: '原型：左列笔记列表 +「新建笔记」。',
            },
            {
              id: 'C4',
              question: '三栏布局（笔记列表 / 树形大纲 / 导图画布 / 节点详情）是否符合预期？窄屏如何折叠？',
              options: '原型：桌面四列（笔记列表、大纲、画布、详情）；窄屏依次堆叠。',
            },
          ],
        },
        {
          label: 'C · 术语节点、来源与编辑动作',
          items: [
            {
              id: 'C5',
              question: '术语节点视图：顶部「全部节点 / 术语表」切换 + 字段（规范名称、别名、工作定义、适用范围、来源与状态、为何需要它）是否齐全？',
              options: '原型：术语表页签展示字段表格；节点详情展示同字段。',
            },
            {
              id: 'C6',
              question: '首版必须可用的编辑动作有哪些：新建、重命名、拖动改父子、折叠、跨分支关系、删除、右键菜单？',
              options: '原型：画布节点、右键菜单、拖拽把手、折叠按钮；请标注优先级。',
            },
            {
              id: 'C7',
              question: '外部依据的字段：链接、标题、发布者、访问时间、支持的具体说法；无可靠来源时显示「模型知识，未核实」，是否够用？',
              options: '原型：节点详情给出完整来源块和一个未核实示例。',
            },
            {
              id: 'C8',
              question: '存储位置怎么定：原生笔记模型放工作区目录内还是 DSH home 数据目录？XMind 首版只做导出还是导入+导出？',
              options: '原型不表现存储；需要你标注：工作区文件 / DSH home；导出 / 导入+导出。',
            },
            {
              id: 'C9',
              question: '视图状态（折叠、当前节点、画布位置）与笔记内容分开保存，是否符合预期？哪些需要跨重启保留？',
              options: '原型：折叠只在本次演示中生效；请标注是否需要持久化。',
            },
          ],
        },
      ],
    },
  }

  // The index page carries the same annotation questions in one place, so
  // someone whose viewer blocks local page navigation can still fill/copy all
  // annotations. The localStorage key and question ids are shared with the
  // individual pages.
  DATA.all = {
    title: '全部标注（输入区 / 对齐 / 笔记）',
    groups: [
      ...DATA.composer.groups,
      ...DATA.alignment.groups,
      ...DATA.notes.groups,
    ],
  }

  function readStored() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY)
      var parsed = raw ? JSON.parse(raw) : {}
      return parsed && typeof parsed === 'object' ? parsed : {}
    } catch (error) {
      return {}
    }
  }

  function writeStored(data) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(data)) } catch (error) { /* file:// 或隐私模式下忽略 */ }
  }

  function currentPage() {
    var root = document.querySelector('[data-prototype-page]')
    return root ? root.getAttribute('data-prototype-page') : ''
  }

  function buildMarkdown(page, data, stored) {
    var pageData = data[page]
    if (!pageData) return ''
    var lines = ['# Folio 输入层原型标注 — ' + pageData.title, '']
    pageData.groups.forEach(function (group) {
      lines.push('## ' + group.label, '')
      group.items.forEach(function (item) {
        var value = String(stored[item.id] || '').trim()
        lines.push('### ' + item.id + ' · ' + item.question)
        lines.push('选项/原型：' + item.options)
        lines.push('我的标注：' + (value || '（未填写）'))
        lines.push('')
      })
    })
    return lines.join('\n')
  }

  function copyViaExec(text) {
    try {
      var area = document.createElement('textarea')
      area.value = text
      area.setAttribute('readonly', '')
      area.style.position = 'fixed'
      area.style.left = '-9999px'
      area.style.top = '0'
      document.body.appendChild(area)
      area.focus()
      area.select()
      var ok = document.execCommand('copy')
      area.remove()
      return ok
    } catch (error) {
      return false
    }
  }

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text)
        .then(function () { return true })
        .catch(function () { return copyViaExec(text) })
    }
    return Promise.resolve(copyViaExec(text))
  }

  function showFallback(text) {
    var wrap = document.createElement('div')
    wrap.className = 'copy-fallback'
    wrap.setAttribute('role', 'dialog')
    wrap.setAttribute('aria-modal', 'true')
    wrap.setAttribute('aria-label', '复制标注')
    var box = document.createElement('div')
    box.className = 'box'
    var title = document.createElement('strong')
    title.textContent = '浏览器不允许直接写剪贴板，请全选下面的文字复制：'
    var area = document.createElement('textarea')
    area.value = text
    area.setAttribute('readonly', '')
    var actions = document.createElement('div')
    actions.style.display = 'flex'
    actions.style.gap = '8px'
    actions.style.justifyContent = 'flex-end'
    var close = document.createElement('button')
    close.type = 'button'
    close.className = 'proto-btn'
    close.textContent = '关闭'
    close.onclick = function () { wrap.remove() }
    var select = document.createElement('button')
    select.type = 'button'
    select.className = 'proto-btn'
    select.textContent = '全选'
    select.onclick = function () { area.focus(); area.select() }
    var copyAgain = document.createElement('button')
    copyAgain.type = 'button'
    copyAgain.className = 'proto-btn'
    copyAgain.textContent = '再试一次复制'
    copyAgain.onclick = function () {
      area.focus()
      area.select()
      var ok = copyViaExec(text)
      copyAgain.textContent = ok ? '已复制 ✓' : '仍被浏览器阻止，请按 Ctrl+C'
      if (ok) setTimeout(function () { copyAgain.textContent = '再试一次复制' }, 1800)
    }
    actions.appendChild(copyAgain)
    actions.appendChild(select)
    actions.appendChild(close)
    box.appendChild(title)
    box.appendChild(area)
    box.appendChild(actions)
    wrap.appendChild(box)
    wrap.addEventListener('click', function (event) { if (event.target === wrap) wrap.remove() })
    document.body.appendChild(wrap)
    area.focus()
    area.select()
  }

  function init() {
    var page = currentPage()
    var pageData = DATA[page]
    var panel = document.getElementById('annotationPanel')
    if (!pageData || !panel) return

    var stored = readStored()
    var inner = document.createElement('div')
    inner.className = 'annotation-inner'

    var head = document.createElement('div')
    head.className = 'annotation-head'
    var headCopy = document.createElement('div')
    var title = document.createElement('h2')
    title.textContent = '标注清单 · ' + pageData.title
    var desc = document.createElement('p')
    desc.textContent = '点击界面上的编号标记会跳到对应问题；直接在下方填写你的决定、修改意见或选项。批注只保存在本机浏览器，不会发送给 Folio。填完点击「复制全部标注」把结果发回给开发会话。'
    headCopy.appendChild(title)
    headCopy.appendChild(desc)
    var actions = document.createElement('div')
    actions.className = 'annotation-actions'
    var copyBtn = document.createElement('button')
    copyBtn.type = 'button'
    copyBtn.className = 'proto-btn'
    copyBtn.setAttribute('data-annot-action', 'copy')
    copyBtn.textContent = '复制全部标注'
    var toggleBtn = document.createElement('button')
    toggleBtn.type = 'button'
    toggleBtn.className = 'proto-btn'
    toggleBtn.setAttribute('data-annot-action', 'toggle-markers')
    toggleBtn.textContent = '隐藏界面标记'
    actions.appendChild(copyBtn)
    actions.appendChild(toggleBtn)
    head.appendChild(headCopy)
    head.appendChild(actions)
    inner.appendChild(head)

    pageData.groups.forEach(function (group) {
      var section = document.createElement('div')
      section.className = 'annotation-group'
      var groupTitle = document.createElement('h3')
      groupTitle.textContent = group.label
      section.appendChild(groupTitle)
      var list = document.createElement('div')
      list.className = 'annotation-list'
      group.items.forEach(function (item) {
        var row = document.createElement('div')
        row.className = 'annotation-item'
        row.id = 'ann-' + item.id
        row.setAttribute('data-ann-row', item.id)
        var id = document.createElement('div')
        id.className = 'ann-id'
        id.textContent = item.id
        var body = document.createElement('div')
        var q = document.createElement('p')
        q.className = 'q'
        q.textContent = item.question
        var options = document.createElement('p')
        options.className = 'options'
        options.textContent = item.options
        var area = document.createElement('textarea')
        area.setAttribute('data-annot-input', item.id)
        area.setAttribute('aria-label', item.id + ' 标注')
        area.placeholder = '在此填写 ' + item.id + ' 的决定/修改…'
        area.value = String(stored[item.id] || '')
        area.addEventListener('input', function () {
          stored[item.id] = area.value
          writeStored(stored)
        })
        body.appendChild(q)
        body.appendChild(options)
        body.appendChild(area)
        row.appendChild(id)
        row.appendChild(body)
        list.appendChild(row)
      })
      section.appendChild(list)
      inner.appendChild(section)
    })
    panel.appendChild(inner)

    document.querySelectorAll('.ann-marker').forEach(function (marker) {
      marker.addEventListener('click', function (event) {
        event.preventDefault()
        event.stopPropagation()
        var id = marker.getAttribute('data-ann')
        var row = document.getElementById('ann-' + id)
        if (!row) return
        row.scrollIntoView({ behavior: 'smooth', block: 'center' })
        var input = row.querySelector('textarea')
        if (input) setTimeout(function () { input.focus({ preventScroll: true }) }, 320)
      })
    })

    function copyAllAnnotations() {
      var text = buildMarkdown(page, DATA, stored)
      copyText(text).then(function (ok) {
        if (ok) {
          document.querySelectorAll('[data-annot-action="copy"]').forEach(function (button) {
            button.textContent = '已复制 ✓'
            setTimeout(function () { button.textContent = '复制全部标注' }, 1800)
          })
        } else {
          showFallback(text)
        }
      })
    }

    function toggleAnnotationMarkers() {
      var hidden = document.body.classList.toggle('annotation-hidden')
      document.querySelectorAll('[data-annot-action="toggle-markers"]').forEach(function (button) {
        button.textContent = hidden ? '显示界面标记' : '隐藏界面标记'
      })
    }

    // Both the page-top bar and the annotation panel render buttons with these
    // action attributes. Bind every one of them: the top-bar buttons exist
    // before this script runs and used to have no listener at all.
    document.querySelectorAll('[data-annot-action="copy"]').forEach(function (button) {
      button.addEventListener('click', copyAllAnnotations)
    })
    document.querySelectorAll('[data-annot-action="toggle-markers"]').forEach(function (button) {
      button.addEventListener('click', toggleAnnotationMarkers)
    })
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init)
  else init()
})()
