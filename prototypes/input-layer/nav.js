/* 让本地 HTML 原型在嵌入预览器/查看器里也能通过脚本跳转。 */
(function () {
  'use strict'
  document.addEventListener('click', function (event) {
    var anchor = event.target && event.target.closest ? event.target.closest('a[href]') : null
    if (!anchor) return
    var href = anchor.getAttribute('href') || ''
    if (!/\.html?($|[?#])/i.test(href)) return
    event.preventDefault()
    var target = anchor.href || href
    try {
      window.location.assign(target)
    } catch (error) {
      try { window.location.href = target } catch (ignored) {}
    }
  })
})()
