/**
 * A full page load, for a navigation the client router cannot finish on its
 * own: the root layout sets `<html lang>`, and it is not re-rendered when
 * only the `[lang]` segment changes (SF 11 task 3). Its own module so a spec
 * can stand in for the browser.
 */
export function loadPage(href: string): void {
  window.location.assign(href)
}
