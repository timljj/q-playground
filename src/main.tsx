import { StrictMode } from 'react' // StrictMode adds extra development-time checks
import { createRoot } from 'react-dom/client' // React 18+ entry point for rendering into the page
import './index.css' // pulls in Tailwind
import App from './App'

// Mount the app into the <div id="root"> from index.html.
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
