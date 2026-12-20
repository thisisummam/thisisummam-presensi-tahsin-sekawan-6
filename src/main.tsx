import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import './styles.css'

const clickAudio = new Audio(`${import.meta.env.BASE_URL}click.mp3`)
clickAudio.preload = 'auto'

const BUTTON_SELECTOR =
  'button, [role="button"], input[type="button"], input[type="submit"], input[type="reset"]'

document.addEventListener(
  'click',
  (event) => {
    const target = event.target
    if (!(target instanceof Element)) return

    const button = target.closest(BUTTON_SELECTOR)
    if (!button) return

    if (
      (button as HTMLButtonElement | HTMLInputElement).disabled ||
      button.getAttribute('aria-disabled') === 'true'
    ) {
      return
    }

    const sound = clickAudio.cloneNode(true) as HTMLAudioElement
    sound.play().catch(() => {})
  },
  true,
)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)