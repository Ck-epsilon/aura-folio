const menus = Array.from(document.querySelectorAll('[role="menu"]'))
const findText = (text) => {
  for (const menu of menus) {
    for (const el of Array.from(menu.querySelectorAll('button, [role="menuitem"], a'))) {
      if ((el.textContent || '').trim().indexOf(text) >= 0) return el
    }
  }
  return null
}
const more = findText('更多')
if (more) more.click()
await new Promise((resolve) => setTimeout(resolve, 400))
const items = []
for (const menu of Array.from(document.querySelectorAll('[role="menu"]'))) {
  for (const el of Array.from(menu.querySelectorAll('button, [role="menuitem"], a'))) {
    const text = (el.textContent || '').trim().slice(0, 30)
    if (text) items.push(text)
  }
}
return { moreClicked: !!more, items: items.slice(0, 40) }
