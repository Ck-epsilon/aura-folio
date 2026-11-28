const account = Array.from(document.querySelectorAll('[aria-label], button')).find((el) => (el.getAttribute('aria-label') || '').indexOf('账号菜单') >= 0) || null
if (account) account.click()
await new Promise((resolve) => setTimeout(resolve, 350))
const items = Array.from(document.querySelectorAll('[role="menuitem"], [role="menu"] button, [data-radix-menu-content] button, button')).map((b) => (b.textContent || '').trim().slice(0, 24)).filter(Boolean)
return { clicked: !!account, menuTexts: items.slice(0, 40), menus: document.querySelectorAll('[role="menu"], [data-radix-popper-content-wrapper]').length }
