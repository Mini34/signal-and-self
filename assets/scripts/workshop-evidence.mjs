const dialog = document.querySelector('[data-room-evidence-dialog]')
const galleries = [...document.querySelectorAll('[data-room-evidence]')]

if (dialog && typeof dialog.showModal === 'function') {
  const image = dialog.querySelector('[data-room-evidence-image]')
  const title = dialog.querySelector('[data-room-evidence-title]')
  const caption = dialog.querySelector('[data-room-evidence-caption]')
  const original = dialog.querySelector('[data-room-evidence-original]')
  const modalCounter = dialog.querySelector('[data-room-evidence-modal-counter]')
  const modalPrev = dialog.querySelector('[data-room-evidence-modal-prev]')
  const modalNext = dialog.querySelector('[data-room-evidence-modal-next]')
  const frame = dialog.querySelector('[data-room-evidence-frame]')
  const zoom = dialog.querySelector('[data-room-evidence-zoom]')
  let active = null
  let opener = null

  function setZoomed(zoomed) {
    if (!frame || !zoom) return
    frame.classList.toggle('is-zoomed', zoomed)
    if (zoomed) frame.tabIndex = 0
    else frame.removeAttribute('tabindex')
    frame.scrollTo(0, 0)
    zoom.textContent = zoomed ? 'Fit image' : 'Zoom in'
  }

  function show(gallery, index) {
    gallery.index = (index + gallery.items.length) % gallery.items.length
    gallery.items.forEach((item, i) => { item.hidden = i !== gallery.index })
    gallery.picks?.forEach((button, i) => button.setAttribute('aria-pressed', String(i === gallery.index)))
    if (gallery.counter) gallery.counter.textContent = `${gallery.index + 1} / ${gallery.items.length}`
    if (active !== gallery || !dialog.open) return
    const item = gallery.items[gallery.index]
    const link = item.querySelector('[data-room-evidence-open]')
    const source = link.querySelector('img')
    setZoomed(false)
    image.src = link.href
    image.alt = source.alt
    title.textContent = item.querySelector('figcaption strong')?.textContent.trim() || 'Evidence'
    caption.textContent = item.querySelector('figcaption span')?.textContent.trim() || ''
    original.href = link.href
    modalCounter.textContent = `${gallery.index + 1} / ${gallery.items.length}`
    modalPrev.hidden = modalNext.hidden = gallery.items.length < 2
  }

  galleries.forEach(element => {
    const items = [...element.querySelectorAll('[data-room-evidence-item]')]
    if (!items.length || items.some(item => !item.querySelector('[data-room-evidence-open] img'))) return
    const picker = element.querySelector('[data-room-evidence-picker]')
    const picks = [...element.querySelectorAll('[data-room-evidence-pick]')]
    if (picks.length && (picks.length !== items.length || picks.some((button, index) => Number(button.dataset.roomEvidencePick) !== index))) return
    const gallery = { items, index: 0, counter: element.querySelector('[data-room-evidence-counter]'), picks }
    element.classList.add('room-evidence-ready')
    const controls = element.querySelector('[data-room-evidence-controls]')
    if (controls && items.length > 1) controls.hidden = false
    if (picker && picks.length) picker.hidden = false
    picks.forEach(button => button.addEventListener('click', () => show(gallery, Number(button.dataset.roomEvidencePick))))
    element.querySelector('[data-room-evidence-prev]')?.addEventListener('click', () => show(gallery, gallery.index - 1))
    element.querySelector('[data-room-evidence-next]')?.addEventListener('click', () => show(gallery, gallery.index + 1))
    items.forEach((item, index) => item.querySelector('[data-room-evidence-open]').addEventListener('click', event => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
      event.preventDefault()
      active = gallery
      opener = event.currentTarget
      dialog.showModal()
      show(gallery, index)
      dialog.querySelector('[data-room-evidence-close]')?.focus()
    }))
    show(gallery, 0)
  })

  modalPrev.addEventListener('click', () => active && show(active, active.index - 1))
  modalNext.addEventListener('click', () => active && show(active, active.index + 1))
  dialog.querySelector('[data-room-evidence-close]').addEventListener('click', () => dialog.close())
  zoom?.addEventListener('click', () => setZoomed(!frame.classList.contains('is-zoomed')))
  dialog.addEventListener('keydown', event => {
    if (!active || event.altKey || event.ctrlKey || event.metaKey) return
    if (frame?.classList.contains('is-zoomed') && frame.contains(event.target)) return
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault()
      show(active, active.index + (event.key === 'ArrowLeft' ? -1 : 1))
    }
  })
  dialog.addEventListener('close', () => {
    // Return focus to the currently visible card after modal navigation.
    const target = active?.items[active.index]?.querySelector('[data-room-evidence-open]') || opener
    active = null
    target?.focus({ preventScroll: true })
  })
}
