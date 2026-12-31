import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/huninn'
import './index.css'
import App from './App.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
